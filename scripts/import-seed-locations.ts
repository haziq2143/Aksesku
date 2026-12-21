import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PlaceSource, PlaceStatus, PrismaClient } from "@prisma/client";

/**
 * Impor lokasi TERVERIFIKASI dari docs/seed-locations.csv (H7).
 *
 * Prinsip:
 * - Tidak pernah mengarang data: setiap baris wajib punya sumber (source_url),
 *   verifikator (verified_by), dan tanggal verifikasi (verified_at).
 * - Tidak pernah membuat atau mengubah PlaceScore / submission. Lokasi hasil impor
 *   tampil dengan "Data belum tersedia" sampai ada checklist kontributor yang disetujui.
 * - Mode default adalah DRY-RUN (validasi saja). Penulisan ke database hanya dengan --apply.
 * - Tidak pernah menimpa data milik pengguna (Place.source = FIELD), termasuk
 *   bila baris CSV juga mengklaim source field; konflik apa pun membatalkan impor utuh.
 * - Kolom source_url, verified_by, dan verified_at divalidasi sebagai arsip provenance
 *   di CSV. Schema Place belum memiliki kolom penyimpanannya, jadi metadata tersebut
 *   tidak ditulis ke database (batasan yang didokumentasikan di docs/DEPLOY.md).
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

    const duplicateKey = `${name.toLowerCase()}::${categorySlug}`;
    if (seenKeys.has(duplicateKey)) {
      errors.push(
        `Baris ${rowNumber}: duplikat name + category_slug di dalam CSV (${name}).`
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
    });
  });

  return { rows, errors };
}

export type ImportSummary = {
  created: number;
  updated: number;
  unchanged: number;
};

export async function applySeedRows(
  prisma: PrismaClient,
  rows: VerifiedSeedRow[]
): Promise<ImportSummary> {
  if (rows.length === 0) {
    throw new SeedImportError("Tidak ada baris valid untuk diimpor.");
  }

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

  return prisma.$transaction(async (tx) => {
    let created = 0;
    let updated = 0;
    let unchanged = 0;

    for (const row of rows) {
      const categoryId = categoryIdBySlug.get(row.categorySlug)!;
      const matches = await tx.place.findMany({
        where: { name: row.name, categoryId },
        orderBy: { createdAt: "asc" },
        take: 2,
        select: {
          id: true,
          source: true,
          address: true,
          latitude: true,
          longitude: true,
        },
      });

      if (matches.length > 1) {
        throw new SeedImportError(
          `Baris ${row.rowNumber}: lebih dari satu lokasi "${row.name}" ditemukan pada kategori ${row.categorySlug}. Selesaikan duplikasi manual; impor dibatalkan.`
        );
      }

      const existing = matches[0];

      if (!existing) {
        await tx.place.create({
          data: {
            name: row.name,
            categoryId,
            address: row.address,
            latitude: row.latitude,
            longitude: row.longitude,
            source: row.source as PlaceSource,
            status: PlaceStatus.APPROVED,
          },
        });
        created++;
        continue;
      }

      if (existing.source !== (row.source as PlaceSource)) {
        throw new SeedImportError(
          `Baris ${row.rowNumber}: lokasi "${row.name}" sudah ada dengan sumber ${existing.source} (CSV: ${row.source}). Selesaikan konflik manual; impor dibatalkan.`
        );
      }

      const identical =
        existing.address === row.address &&
        existing.latitude === row.latitude &&
        existing.longitude === row.longitude;

      if (existing.source === PlaceSource.FIELD) {
        if (identical) {
          unchanged++;
          continue;
        }
        throw new SeedImportError(
          `Baris ${row.rowNumber}: lokasi "${row.name}" adalah data FIELD milik pengguna dan tidak boleh ditimpa importer. Selesaikan konflik manual; impor dibatalkan.`
        );
      }

      if (identical) {
        unchanged++;
        continue;
      }

      await tx.place.update({
        where: { id: existing.id },
        data: {
          address: row.address,
          latitude: row.latitude,
          longitude: row.longitude,
        },
      });
      updated++;
    }

    return { created, updated, unchanged };
  });
}

type CliOptions = {
  file: string;
  apply: boolean;
  help: boolean;
};

export function parseCliArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    file: "docs/seed-locations.csv",
    apply: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--apply") {
      options.apply = true;
    } else if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--file") {
      const next = argv[i + 1];
      if (!next) {
        throw new SeedImportError("Argumen --file membutuhkan path CSV.");
      }
      options.file = next;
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
      "  --apply        Tulis ke database (default hanya validasi/dry-run)",
      "  --help         Tampilkan bantuan ini",
      "",
      `Kolom wajib: ${SEED_CSV_COLUMNS.join(",")}`,
      "Sumber: seed | osm | field. source_url harus dapat ditelusuri.",
      "Data milik pengguna (FIELD) tidak pernah ditimpa; provenance hanya diarsipkan di CSV.",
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

  if (rows.length < 15) {
    console.warn(
      `Peringatan: target H7 adalah 15–20 lokasi terverifikasi; CSV berisi ${rows.length} baris valid.`
    );
  }

  if (!options.apply) {
    console.log(
      `Dry-run valid: ${rows.length} baris siap diimpor dari ${options.file}. Jalankan dengan --apply untuk menulis ke database.`
    );
    rows.forEach((row) =>
      console.log(
        `  baris ${row.rowNumber}: ${row.name} [${row.categorySlug}] sumber=${row.source} diverifikasi=${row.verifiedAt}`
      )
    );
    return;
  }

  const prisma = new PrismaClient();
  try {
    const summary = await applySeedRows(prisma, rows);
    console.log(
      `Impor selesai: ${summary.created} dibuat, ${summary.updated} diperbarui, ${summary.unchanged} tidak berubah. PlaceScore tidak diisi (konsensus tetap kosong sampai ada checklist APPROVED). Provenance (source_url, verified_by, verified_at) tetap diarsipkan di CSV karena belum ada kolom DB untuknya.`
    );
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
