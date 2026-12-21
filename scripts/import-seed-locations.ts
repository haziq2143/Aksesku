import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  PlaceSource,
  PlaceStatus,
  PrismaClient,
  type Prisma,
} from "@prisma/client";

/**
 * Impor lokasi TERVERIFIKASI dari CSV provenance (H7 + impor OSM per wilayah).
 *
 * Prinsip:
 * - Tidak pernah mengarang data: setiap baris wajib punya sumber (source_url),
 *   verifikator (verified_by), dan tanggal verifikasi (verified_at).
 * - Tidak pernah membuat atau mengubah PlaceScore / submission. Lokasi hasil impor
 *   tampil dengan "Data belum tersedia" sampai ada checklist kontributor yang disetujui.
 * - Mode default adalah DRY-RUN (validasi saja). Penulisan ke database hanya dengan --apply.
 * - Tidak pernah menimpa data milik pengguna (Place.source = FIELD), termasuk
 *   bila baris CSV juga mengklaim source field; konflik apa pun membatalkan impor utuh.
 * - Baris OSM diidentifikasi oleh elemen OSM dari source_url (node/way/relation),
 *   sehingga impor ulang idempoten dan nama sama di wilayah berbeda tetap aman.
 *   Baris lama tanpa identitas OSM dicocokkan sekali lewat nama+kategori+koordinat
 *   lalu di-backfill (tidak diduplikasi).
 */

export const SEED_CSV_COLUMNS = [
  "name",
  "category_slug",
  "address",
  "latitude",
  "longitude",
  "source",
  "source_url",
  "verified_by",
  "verified_at",
] as const;

export type SeedCsvColumn = (typeof SEED_CSV_COLUMNS)[number];
export type SeedSource = "SEED" | "OSM" | "FIELD";

export type OsmElementType = "node" | "way" | "relation";

export type OsmElementIdentity = {
  osmType: OsmElementType;
  osmId: string;
};

export type VerifiedSeedRow = {
  rowNumber: number;
  name: string;
  categorySlug: string;
  address: string | null;
  latitude: number;
  longitude: number;
  source: SeedSource;
  sourceUrl: string;
  verifiedBy: string;
  verifiedAt: string;
  osmType: OsmElementType | null;
  osmId: string | null;
};

export class SeedImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SeedImportError";
  }
}

const PLACEHOLDER_PATTERN =
  /\b(contoh|dummy|fake|fiktif|test|tes|lorem|todo|placeholder)\b/i;
const PLACEHOLDER_URL_HOST =
  /(^|\.)(example\.(com|org|net)|localhost|invalid|test)$/i;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const isPlaceholderText = (value: string): boolean =>
  PLACEHOLDER_PATTERN.test(value);

/** Turunkan identitas elemen OSM dari URL kanonik OpenStreetMap. */
export function parseOsmSourceUrl(
  value: string
): OsmElementIdentity | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return null;
  }
  if (
    url.hostname !== "www.openstreetmap.org" &&
    url.hostname !== "openstreetmap.org"
  ) {
    return null;
  }
  const match = url.pathname.match(/^\/(node|way|relation)\/([1-9]\d{0,19})\/?$/);
  if (!match) return null;
  return {
    osmType: match[1] as OsmElementType,
    osmId: match[2],
  };
}

/**
 * Parser CSV minimal yang mendukung kutip ganda, koma di dalam kutip, dan baris baru.
 */
export function parseCsv(content: string): string[][] {
  const text = content.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") {
        i++;
      }
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (inQuotes) {
    throw new SeedImportError("CSV memiliki tanda kutip yang tidak ditutup.");
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
}

function parseVerifiedDate(value: string): Date | null {
  if (!DATE_PATTERN.test(value)) {
    return null;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toISOString().slice(0, 10) === value ? date : null;
}

export function validateSeedCsv(
  csvText: string,
  now: Date = new Date()
): { rows: VerifiedSeedRow[]; errors: string[] } {
  const errors: string[] = [];
  let table: string[][];

  try {
    table = parseCsv(csvText);
  } catch (error) {
    return {
      rows: [],
      errors: [error instanceof Error ? error.message : "CSV tidak dapat dibaca."],
    };
  }

  const nonEmptyRows = table.filter((row) =>
    row.some((cell) => cell.trim() !== "")
  );

  if (nonEmptyRows.length === 0) {
    return { rows: [], errors: ["CSV kosong. Header kolom saja tidak cukup."] };
  }

  const header = nonEmptyRows[0].map((cell) => cell.trim());
  const headerMatches =
    header.length === SEED_CSV_COLUMNS.length &&
    SEED_CSV_COLUMNS.every((column, index) => header[index] === column);

  if (!headerMatches) {
    return {
      rows: [],
      errors: [
        `Header CSV harus persis: ${SEED_CSV_COLUMNS.join(",")}`,
      ],
    };
  }

  const dataRows = nonEmptyRows.slice(1);
  if (dataRows.length === 0) {
    return {
      rows: [],
      errors: [
        "CSV hanya berisi header. Tambahkan baris lokasi yang sudah diverifikasi tim.",
      ],
    };
  }

  const rows: VerifiedSeedRow[] = [];
  const seenKeys = new Set<string>();
  const todayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );

  dataRows.forEach((cells, index) => {
    const rowNumber = index + 2;
    const rowErrors: string[] = [];

    if (cells.length !== SEED_CSV_COLUMNS.length) {
      errors.push(
        `Baris ${rowNumber}: jumlah kolom ${cells.length}, seharusnya ${SEED_CSV_COLUMNS.length}.`
      );
      return;
    }

    const record = {} as Record<SeedCsvColumn, string>;
    SEED_CSV_COLUMNS.forEach((column, columnIndex) => {
      record[column] = cells[columnIndex].trim();
    });

    const name = record.name;
    if (name.length < 2 || name.length > 120) {
      rowErrors.push("name harus 2–120 karakter.");
    } else if (isPlaceholderText(name)) {
      rowErrors.push("name terdeteksi sebagai data contoh/placeholder.");
    }

    const categorySlug = record.category_slug;
    if (categorySlug.length === 0 || categorySlug.length > 60) {
      rowErrors.push("category_slug wajib diisi (maksimal 60 karakter).");
    } else if (!SLUG_PATTERN.test(categorySlug)) {
      rowErrors.push("category_slug hanya boleh huruf kecil, angka, dan tanda hubung.");
    }

    const address = record.address === "" ? null : record.address;
    if (address && address.length > 240) {
      rowErrors.push("address maksimal 240 karakter.");
    } else if (address && isPlaceholderText(address)) {
      rowErrors.push("address terdeteksi sebagai data contoh/placeholder.");
    }

    const latitude = Number(record.latitude);
    if (
      record.latitude === "" ||
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90
    ) {
      rowErrors.push("latitude harus angka valid antara -90 dan 90.");
    }

    const longitude = Number(record.longitude);
    if (
      record.longitude === "" ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      rowErrors.push("longitude harus angka valid antara -180 dan 180.");
    }

    const sourceValue = record.source.toUpperCase();
    if (
      sourceValue !== "SEED" &&
      sourceValue !== "OSM" &&
      sourceValue !== "FIELD"
    ) {
      rowErrors.push("source harus salah satu dari: seed, osm, field.");
    }

    const sourceUrl = record.source_url;
    let identity: OsmElementIdentity | null = null;
    if (sourceUrl.length === 0 || sourceUrl.length > 500) {
      rowErrors.push("source_url wajib diisi (maksimal 500 karakter).");
    } else {
      try {
        const url = new URL(sourceUrl);
        if (url.protocol !== "https:" && url.protocol !== "http:") {
          rowErrors.push("source_url harus memakai http atau https.");
        } else if (PLACEHOLDER_URL_HOST.test(url.hostname)) {
          rowErrors.push("source_url tidak boleh memakai domain contoh/lokal.");
        }
      } catch {
        rowErrors.push("source_url bukan URL yang valid.");
      }
      if (sourceValue === "OSM") {
        identity = parseOsmSourceUrl(sourceUrl);
        if (!identity) {
          rowErrors.push(
            "source_url OSM harus menunjuk elemen OpenStreetMap (https://www.openstreetmap.org/<node|way|relation>/<id>)."
          );
        }
      }
    }

    const verifiedBy = record.verified_by;
    if (verifiedBy.length < 2 || verifiedBy.length > 100) {
      rowErrors.push("verified_by wajib diisi (2–100 karakter).");
    } else if (isPlaceholderText(verifiedBy)) {
      rowErrors.push("verified_by tidak boleh berisi placeholder.");
    }

    const verifiedDate = parseVerifiedDate(record.verified_at);
    if (!verifiedDate) {
      rowErrors.push("verified_at harus tanggal valid dengan format YYYY-MM-DD.");
    } else if (verifiedDate.getTime() > todayUtc) {
      rowErrors.push("verified_at tidak boleh di masa depan.");
    }

    if (rowErrors.length > 0) {
      rowErrors.forEach((message) => errors.push(`Baris ${rowNumber}: ${message}`));
      return;
    }

    // Baris OSM unik per elemen OSM; baris non-OSM unik per nama+kategori.
    const duplicateKey =
      sourceValue === "OSM" && identity
        ? `osm:${identity.osmType}/${identity.osmId}`
        : `name:${name.toLowerCase()}::${categorySlug}`;
    if (seenKeys.has(duplicateKey)) {
      errors.push(
        `Baris ${rowNumber}: duplikat ${
          sourceValue === "OSM" && identity
            ? `elemen OSM ${identity.osmType}/${identity.osmId}`
            : "name + category_slug"
        } di dalam CSV (${name}).`
      );
      return;
    }
    seenKeys.add(duplicateKey);

    rows.push({
      rowNumber,
      name,
      categorySlug,
      address,
      latitude,
      longitude,
      source: sourceValue as SeedSource,
      sourceUrl,
      verifiedBy,
      verifiedAt: record.verified_at,
      osmType: identity?.osmType ?? null,
      osmId: identity?.osmId ?? null,
    });
  });

  return { rows, errors };
}

export type ImportSummary = {
  created: number;
  updated: number;
  unchanged: number;
  backfilled: number;
};

export type ApplyProgress = {
  processed: number;
  total: number;
  created: number;
  updated: number;
  unchanged: number;
  backfilled: number;
};

export type ApplySeedOptions = {
  /** Slug wilayah/provinsi untuk kolom Place.provinceSlug (opsional). */
  provinceSlug?: string | null;
  /** Ukuran chunk query/bulk create (default 1000). */
  chunkSize?: number;
  onProgress?: (progress: ApplyProgress) => void;
};

type ExistingPlaceRecord = {
  id: string;
  name: string;
  categoryId: string;
  address: string | null;
  latitude: number;
  longitude: number;
  source: PlaceSource;
  osmType: string | null;
  osmId: string | null;
  osmSnapshotAt: Date | null;
  provinceSlug: string | null;
  sourceUrl: string | null;
  verifiedBy: string | null;
  verifiedAt: Date | null;
};

const EXISTING_PLACE_SELECT = {
  id: true,
  name: true,
  categoryId: true,
  address: true,
  latitude: true,
  longitude: true,
  source: true,
  osmType: true,
  osmId: true,
  osmSnapshotAt: true,
  provinceSlug: true,
  sourceUrl: true,
  verifiedBy: true,
  verifiedAt: true,
} satisfies Prisma.PlaceSelect;

type DesiredPlace = {
  name: string;
  categoryId: string;
  address: string | null;
  latitude: number;
  longitude: number;
  source: PlaceSource;
  osmType: string | null;
  osmId: string | null;
  osmSnapshotAt: Date | null;
  provinceSlug: string | null | undefined;
  sourceUrl: string;
  verifiedBy: string;
  verifiedAt: Date;
};

type PendingUpdate = {
  id: string;
  data: Prisma.PlaceUpdateInput;
  kind: "update" | "backfill";
};

function verifiedDateToDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function sameDate(a: Date | null, b: Date | null): boolean {
  if (a === null || b === null) return a === b;
  return a.getTime() === b.getTime();
}

function buildUpdateData(
  existing: ExistingPlaceRecord,
  desired: DesiredPlace
): Prisma.PlaceUpdateInput | null {
  const data: Prisma.PlaceUpdateInput = {};
  if (existing.name !== desired.name) data.name = desired.name;
  if (existing.address !== desired.address) data.address = desired.address;
  if (existing.latitude !== desired.latitude) data.latitude = desired.latitude;
  if (existing.longitude !== desired.longitude) data.longitude = desired.longitude;
  if (existing.sourceUrl !== desired.sourceUrl) data.sourceUrl = desired.sourceUrl;
  if (existing.verifiedBy !== desired.verifiedBy) data.verifiedBy = desired.verifiedBy;
  if (!sameDate(existing.verifiedAt, desired.verifiedAt)) {
    data.verifiedAt = desired.verifiedAt;
  }
  if (!sameDate(existing.osmSnapshotAt, desired.osmSnapshotAt)) {
    data.osmSnapshotAt = desired.osmSnapshotAt;
  }
  if (existing.osmType !== desired.osmType) data.osmType = desired.osmType;
  if (existing.osmId !== desired.osmId) data.osmId = desired.osmId;
  if (
    desired.provinceSlug !== undefined &&
    existing.provinceSlug !== desired.provinceSlug
  ) {
    data.provinceSlug = desired.provinceSlug;
  }
  if (existing.categoryId !== desired.categoryId) {
    data.category = { connect: { id: desired.categoryId } };
  }
  return Object.keys(data).length > 0 ? data : null;
}

function isIdenticalForFieldConflict(
  existing: ExistingPlaceRecord,
  row: VerifiedSeedRow
): boolean {
  return (
    existing.name === row.name &&
    existing.address === row.address &&
    existing.latitude === row.latitude &&
    existing.longitude === row.longitude
  );
}

export async function applySeedRows(
  prisma: PrismaClient,
  rows: VerifiedSeedRow[],
  options: ApplySeedOptions = {}
): Promise<ImportSummary> {
  if (rows.length === 0) {
    throw new SeedImportError("Tidak ada baris valid untuk diimpor.");
  }

  const chunkSize = Math.max(1, Math.floor(options.chunkSize ?? 1000));
  const slugs = [...new Set(rows.map((row) => row.categorySlug))];
  const categories = await prisma.placeCategory.findMany({
    where: { slug: { in: slugs }, isActive: true },
    select: { id: true, slug: true },
  });
  const categoryIdBySlug = new Map(
    categories.map((category) => [category.slug, category.id])
  );
  const missingSlugs = slugs.filter((slug) => !categoryIdBySlug.has(slug));
  if (missingSlugs.length > 0) {
    throw new SeedImportError(
      `Kategori tidak ditemukan/tidak aktif di database: ${missingSlugs.join(", ")}. Jalankan npm run db:seed terlebih dahulu.`
    );
  }

  // Muat Place yang sudah punya identitas OSM (per tipe, chunked).
  const existingByOsmKey = new Map<string, ExistingPlaceRecord>();
  const osmIdsByType = new Map<OsmElementType, Set<string>>();
  for (const row of rows) {
    if (row.source !== "OSM" || !row.osmType || !row.osmId) continue;
    const set = osmIdsByType.get(row.osmType) ?? new Set<string>();
    set.add(row.osmId);
    osmIdsByType.set(row.osmType, set);
  }
  for (const [osmType, idsSet] of osmIdsByType) {
    const ids = [...idsSet];
    for (let i = 0; i < ids.length; i += chunkSize) {
      const found = (await prisma.place.findMany({
        where: { osmType, osmId: { in: ids.slice(i, i + chunkSize) } },
        select: EXISTING_PLACE_SELECT,
      })) as ExistingPlaceRecord[];
      for (const place of found) {
        if (place.osmType && place.osmId) {
          existingByOsmKey.set(`${place.osmType}/${place.osmId}`, place);
        }
      }
    }
  }

  // Place OSM lama (sebelum migrasi identitas) tanpa osmType/osmId: di-backfill
  // hanya bila nama+kategori+koordinat cocok, supaya tidak membuat duplikat.
  const hasOsmRows = osmIdsByType.size > 0;
  const legacyOsmByKey = new Map<string, ExistingPlaceRecord[]>();
  if (hasOsmRows) {
    const legacyPlaces = (await prisma.place.findMany({
      where: { source: PlaceSource.OSM, osmType: null },
      select: EXISTING_PLACE_SELECT,
    })) as ExistingPlaceRecord[];
    for (const place of legacyPlaces) {
      const key = `${place.name}::${place.categoryId}`;
      const list = legacyOsmByKey.get(key) ?? [];
      list.push(place);
      legacyOsmByKey.set(key, list);
    }
  }
  const claimedLegacyIds = new Set<string>();

  let created = 0;
  let updatedCount = 0;
  let unchanged = 0;
  let backfilled = 0;
  let processed = 0;

  const toCreate: Prisma.PlaceCreateManyInput[] = [];
  const pendingUpdates: PendingUpdate[] = [];

  const reportProgress = () => {
    options.onProgress?.({
      processed,
      total: rows.length,
      created,
      updated: updatedCount,
      unchanged,
      backfilled,
    });
  };

  for (const row of rows) {
    const categoryId = categoryIdBySlug.get(row.categorySlug)!;
    const verifiedAt = verifiedDateToDate(row.verifiedAt);
    const isOsm = row.source === "OSM" && row.osmType !== null && row.osmId !== null;
    const osmKey = isOsm ? `${row.osmType}/${row.osmId}` : null;

    const desired: DesiredPlace = {
      name: row.name,
      categoryId,
      address: row.address,
      latitude: row.latitude,
      longitude: row.longitude,
      source: row.source as PlaceSource,
      osmType: isOsm ? row.osmType : null,
      osmId: isOsm ? row.osmId : null,
      osmSnapshotAt: isOsm ? verifiedAt : null,
      provinceSlug:
        options.provinceSlug === undefined ? undefined : options.provinceSlug,
      sourceUrl: row.sourceUrl,
      verifiedBy: row.verifiedBy,
      verifiedAt,
    };

    const existingByIdentity = osmKey
      ? existingByOsmKey.get(osmKey) ?? null
      : null;

    if (existingByIdentity) {
      if (existingByIdentity.source !== desired.source) {
        throw new SeedImportError(
          `Baris ${row.rowNumber}: lokasi "${row.name}" sudah ada dengan sumber ${existingByIdentity.source} (CSV: ${row.source}). Selesaikan konflik manual; impor dibatalkan.`
        );
      }
      const update = buildUpdateData(existingByIdentity, desired);
      if (update) {
        pendingUpdates.push({ id: existingByIdentity.id, data: update, kind: "update" });
        updatedCount++;
      } else {
        unchanged++;
      }
      processed++;
      if (processed % chunkSize === 0) reportProgress();
      continue;
    }

    if (isOsm) {
      const legacyKey = `${row.name}::${categoryId}`;
      const legacyCandidates = (legacyOsmByKey.get(legacyKey) ?? []).filter(
        (candidate) =>
          !claimedLegacyIds.has(candidate.id) &&
          candidate.source === PlaceSource.OSM &&
          Math.abs(candidate.latitude - row.latitude) <= 1e-5 &&
          Math.abs(candidate.longitude - row.longitude) <= 1e-5
      );
      if (legacyCandidates.length === 1) {
        const legacy = legacyCandidates[0];
        claimedLegacyIds.add(legacy.id);
        const update = buildUpdateData(legacy, desired) ?? {
          osmType: desired.osmType,
          osmId: desired.osmId,
        };
        pendingUpdates.push({ id: legacy.id, data: update, kind: "backfill" });
        backfilled++;
        processed++;
        if (processed % chunkSize === 0) reportProgress();
        continue;
      }
    } else {
      const matches = (await prisma.place.findMany({
        where: { name: row.name, categoryId },
        orderBy: { createdAt: "asc" },
        take: 2,
        select: EXISTING_PLACE_SELECT,
      })) as ExistingPlaceRecord[];

      if (matches.length > 1) {
        throw new SeedImportError(
          `Baris ${row.rowNumber}: lebih dari satu lokasi "${row.name}" ditemukan pada kategori ${row.categorySlug}. Selesaikan duplikasi manual; impor dibatalkan.`
        );
      }
      const existing = matches[0];
      if (existing) {
        if (existing.source !== desired.source) {
          throw new SeedImportError(
            `Baris ${row.rowNumber}: lokasi "${row.name}" sudah ada dengan sumber ${existing.source} (CSV: ${row.source}). Selesaikan konflik manual; impor dibatalkan.`
          );
        }
        if (existing.source === PlaceSource.FIELD) {
          if (isIdenticalForFieldConflict(existing, row)) {
            unchanged++;
          } else {
            throw new SeedImportError(
              `Baris ${row.rowNumber}: lokasi "${row.name}" adalah data FIELD milik pengguna dan tidak boleh ditimpa importer. Selesaikan konflik manual; impor dibatalkan.`
            );
          }
        } else {
          const update = buildUpdateData(existing, desired);
          if (update) {
            pendingUpdates.push({ id: existing.id, data: update, kind: "update" });
            updatedCount++;
          } else {
            unchanged++;
          }
        }
        processed++;
        if (processed % chunkSize === 0) reportProgress();
        continue;
      }
    }

    toCreate.push({
      name: row.name,
      categoryId,
      address: row.address,
      latitude: row.latitude,
      longitude: row.longitude,
      source: row.source as PlaceSource,
      status: PlaceStatus.APPROVED,
      osmType: desired.osmType,
      osmId: desired.osmId,
      osmSnapshotAt: desired.osmSnapshotAt,
      provinceSlug: desired.provinceSlug ?? null,
      sourceUrl: row.sourceUrl,
      verifiedBy: row.verifiedBy,
      verifiedAt: desired.verifiedAt,
    });
    created++;
    processed++;
    if (processed % chunkSize === 0) reportProgress();
  }

  // Terapkan update/backfill dalam batch kecil.
  const UPDATE_CONCURRENCY = 25;
  for (let i = 0; i < pendingUpdates.length; i += UPDATE_CONCURRENCY) {
    await Promise.all(
      pendingUpdates
        .slice(i, i + UPDATE_CONCURRENCY)
        .map((pending) =>
          prisma.place.update({
            where: { id: pending.id },
            data: pending.data,
          })
        )
    );
  }

  // Buat Place baru per chunk dengan createMany (idempoten lewat unique OSM key).
  for (let i = 0; i < toCreate.length; i += chunkSize) {
    const chunk = toCreate.slice(i, i + chunkSize);
    const result = await prisma.place.createMany({
      data: chunk,
      skipDuplicates: true,
    });
    const skipped = chunk.length - result.count;
    if (skipped > 0) {
      // Duplikat konkuren/identitas yang sudah ada dianggap tidak berubah.
      created -= skipped;
      unchanged += skipped;
    }
  }

  reportProgress();
  return {
    created,
    updated: updatedCount,
    unchanged,
    backfilled,
  };
}

export type OsmBatchMeta = {
  regionSlug: string;
  regionName: string;
  relationId: number | null;
  snapshotAt: Date | null;
  fetchedAt: Date | null;
  totalElements: number;
  eligibleCandidates: number;
  csvRows: number;
  sourceFile: string;
};

export function parseOsmManifestMeta(
  raw: unknown,
  sourceFile: string
): OsmBatchMeta {
  if (!raw || typeof raw !== "object") {
    throw new SeedImportError("Manifest OSM harus berupa objek JSON.");
  }
  const manifest = raw as Record<string, unknown>;
  const region = manifest.region as Record<string, unknown> | undefined;
  const snapshot = manifest.snapshot as Record<string, unknown> | undefined;
  const totals = manifest.totals as Record<string, unknown> | undefined;
  if (
    !region ||
    typeof region.slug !== "string" ||
    typeof region.name !== "string"
  ) {
    throw new SeedImportError("Manifest OSM tidak memiliki region.slug/name.");
  }
  const parseDate = (value: unknown): Date | null => {
    if (typeof value !== "string" || value.length === 0) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  };
  const numberOrZero = (value: unknown): number =>
    typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : 0;

  return {
    regionSlug: region.slug,
    regionName: region.name,
    relationId:
      typeof region.relationId === "number" && Number.isFinite(region.relationId)
        ? Math.trunc(region.relationId)
        : null,
    snapshotAt:
      parseDate(snapshot?.latestTimestampOsmBase) ??
      parseDate(snapshot?.timestampOsmBase),
    fetchedAt: parseDate(manifest.generatedAt),
    totalElements: numberOrZero(totals?.fetchedElements),
    eligibleCandidates: numberOrZero(totals?.eligibleCandidates),
    csvRows: numberOrZero(totals?.selectedRows),
    sourceFile,
  };
}

export async function recordOsmImportBatch(
  prisma: PrismaClient,
  meta: OsmBatchMeta,
  summary: ImportSummary
): Promise<void> {
  const existing = await prisma.osmImportBatch.findFirst({
    where: {
      regionSlug: meta.regionSlug,
      snapshotAt: meta.snapshotAt,
    },
    select: { id: true },
  });
  const data = {
    regionSlug: meta.regionSlug,
    regionName: meta.regionName,
    relationId: meta.relationId,
    snapshotAt: meta.snapshotAt,
    fetchedAt: meta.fetchedAt,
    appliedAt: new Date(),
    totalElements: meta.totalElements,
    eligibleCandidates: meta.eligibleCandidates,
    csvRows: meta.csvRows,
    createdCount: summary.created,
    updatedCount: summary.updated,
    unchangedCount: summary.unchanged,
    backfilledCount: summary.backfilled,
    sourceFile: meta.sourceFile,
  };
  if (existing) {
    await prisma.osmImportBatch.update({
      where: { id: existing.id },
      data,
    });
  } else {
    await prisma.osmImportBatch.create({ data });
  }
}

type CliOptions = {
  file: string;
  apply: boolean;
  meta: string | null;
  help: boolean;
};

export function parseCliArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    file: "docs/seed-locations.csv",
    apply: false,
    meta: null,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--apply") {
      options.apply = true;
    } else if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--file" || arg === "--meta") {
      const next = argv[i + 1];
      if (!next) {
        throw new SeedImportError(
          `Argumen ${arg} membutuhkan path ${arg === "--file" ? "CSV" : "manifest JSON"}.`
        );
      }
      if (arg === "--file") {
        options.file = next;
      } else {
        options.meta = next;
      }
      i++;
    } else {
      throw new SeedImportError(`Argumen tidak dikenal: ${arg}`);
    }
  }

  return options;
}

function printHelp() {
  console.log(
    [
      "Pemakaian: npm run db:import-seed -- [opsi]",
      "",
      "Opsi:",
      "  --file <path>  Path CSV (default: docs/seed-locations.csv)",
      "  --meta <path>  Manifest JSON wilayah untuk mencatat OsmImportBatch",
      "  --apply        Tulis ke database (default hanya validasi/dry-run)",
      "  --help         Tampilkan bantuan ini",
      "",
      `Kolom wajib: ${SEED_CSV_COLUMNS.join(",")}`,
      "Sumber: seed | osm | field. source_url harus dapat ditelusuri.",
      "OSM diidentifikasi dari source_url elemen (node/way/relation) dan idempoten.",
      "Data milik pengguna (FIELD) tidak pernah ditimpa.",
    ].join("\n")
  );
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }

  try {
    process.loadEnvFile?.();
  } catch {
    // Environment variables mungkin sudah disuntikkan platform/CI
  }

  const filePath = path.resolve(process.cwd(), options.file);
  let csvText: string;
  try {
    csvText = await readFile(filePath, "utf8");
  } catch {
    throw new SeedImportError(`File CSV tidak dapat dibaca: ${filePath}`);
  }

  const { rows, errors } = validateSeedCsv(csvText);
  if (errors.length > 0) {
    console.error(`Ditemukan ${errors.length} kesalahan validasi:`);
    errors.forEach((message) => console.error(`- ${message}`));
    process.exitCode = 1;
    return;
  }

  let batchMeta: OsmBatchMeta | null = null;
  if (options.meta) {
    let parsedManifest: unknown;
    try {
      parsedManifest = JSON.parse(
        await readFile(path.resolve(process.cwd(), options.meta), "utf8")
      );
    } catch {
      throw new SeedImportError(
        `Manifest JSON tidak dapat dibaca/diurai: ${options.meta}`
      );
    }
    batchMeta = parseOsmManifestMeta(parsedManifest, options.file);
  }

  const categoryCounts = new Map<string, number>();
  for (const row of rows) {
    categoryCounts.set(
      row.categorySlug,
      (categoryCounts.get(row.categorySlug) ?? 0) + 1
    );
  }

  if (!options.apply) {
    console.log(
      `Dry-run valid: ${rows.length} baris siap diimpor dari ${options.file}. Jalankan dengan --apply untuk menulis ke database.`
    );
    console.log(
      `  kategori: ${[...categoryCounts.entries()]
        .map(([slug, count]) => `${slug}=${count}`)
        .join(", ")}`
    );
    rows.slice(0, 5).forEach((row) =>
      console.log(
        `  baris ${row.rowNumber}: ${row.name} [${row.categorySlug}] sumber=${row.source}${row.osmType ? ` osm=${row.osmType}/${row.osmId}` : ""} diverifikasi=${row.verifiedAt}`
      )
    );
    if (rows.length > 5) {
      console.log(`  … dan ${rows.length - 5} baris lainnya.`);
    }
    return;
  }

  const prisma = new PrismaClient();
  try {
    let lastLogged = 0;
    const summary = await applySeedRows(prisma, rows, {
      provinceSlug: batchMeta?.regionSlug ?? null,
      onProgress: (progress) => {
        if (progress.processed - lastLogged >= 5000 || progress.processed === progress.total) {
          lastLogged = progress.processed;
          console.log(
            `  progres ${progress.processed}/${progress.total}: dibuat=${progress.created}, diperbarui=${progress.updated}, backfill=${progress.backfilled}, tetap=${progress.unchanged}`
          );
        }
      },
    });
    if (batchMeta) {
      await recordOsmImportBatch(prisma, batchMeta, summary);
    }
    console.log(
      `Impor selesai: ${summary.created} dibuat, ${summary.updated} diperbarui, ${summary.backfilled} di-backfill identitas OSM, ${summary.unchanged} tidak berubah. PlaceScore/Submission tidak disentuh.`
    );
    if (batchMeta) {
      console.log(
        `Batch tercatat: ${batchMeta.regionSlug} snapshot ${batchMeta.snapshotAt?.toISOString() ?? "tidak tersedia"}.`
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

const isDirectRun = (() => {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  const current = path.resolve(fileURLToPath(import.meta.url));
  const invoked = path.resolve(entry);
  return process.platform === "win32"
    ? current.toLowerCase() === invoked.toLowerCase()
    : current === invoked;
})();

if (isDirectRun) {
  main().catch((error) => {
    console.error(
      error instanceof Error ? error.message : "Impor gagal karena kesalahan tak terduga."
    );
    process.exitCode = 1;
  });
}
