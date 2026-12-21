import { describe, expect, it, vi } from "vitest";
import {
  PlaceSource,
  PlaceStatus,
  type PrismaClient,
} from "@prisma/client";
import {
  SEED_CSV_COLUMNS,
  SeedImportError,
  applySeedRows,
  parseOsmManifestMeta,
  parseOsmSourceUrl,
  recordOsmImportBatch,
  validateSeedCsv,
} from "../scripts/import-seed-locations";

const HEADER = SEED_CSV_COLUMNS.join(",");
const NOW = new Date("2026-12-20T00:00:00.000Z");
const VERIFIED_DATE = "2026-12-01";
const VERIFIED_AT = new Date(`${VERIFIED_DATE}T00:00:00.000Z`);

type FakePlace = {
  id: string;
  name: string;
  categoryId: string;
  address: string | null;
  latitude: number;
  longitude: number;
  source: PlaceSource;
  status: PlaceStatus;
  osmType: string | null;
  osmId: string | null;
  osmSnapshotAt: Date | null;
  provinceSlug: string | null;
  sourceUrl: string | null;
  verifiedBy: string | null;
  verifiedAt: Date | null;
  createdAt: Date;
};

function row(overrides?: {
  name?: string;
  source?: string;
  sourceUrl?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
}) {
  const name = overrides?.name ?? "Puskesmas Sukamaju";
  return `${name},rumah-sakit,"${overrides?.address ?? "Jl. Melati No. 1"}",${
    overrides?.latitude ?? -6.3274
  },${overrides?.longitude ?? 108.3249},${overrides?.source ?? "osm"},${
    overrides?.sourceUrl ?? "https://www.openstreetmap.org/node/1234567890"
  },Tim AksesKu,${VERIFIED_DATE}`;
}

function buildRows(overrides?: Parameters<typeof row>[0]) {
  const { rows, errors } = validateSeedCsv(
    `${HEADER}\n${row(overrides)}\n`,
    NOW
  );
  expect(errors).toEqual([]);
  return rows;
}

function identicalOsmPlace(overrides: Partial<FakePlace> = {}): FakePlace {
  return {
    id: "place-existing",
    name: "Puskesmas Sukamaju",
    categoryId: "cat-rs",
    address: "Jl. Melati No. 1",
    latitude: -6.3274,
    longitude: 108.3249,
    source: PlaceSource.OSM,
    status: PlaceStatus.APPROVED,
    osmType: "node",
    osmId: "1234567890",
    osmSnapshotAt: VERIFIED_AT,
    provinceSlug: null,
    sourceUrl: "https://www.openstreetmap.org/node/1234567890",
    verifiedBy: "Tim AksesKu",
    verifiedAt: VERIFIED_AT,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

function createInMemoryPrisma(
  seedPlaces: FakePlace[] = [],
  options?: { missingCategory?: boolean }
) {
  const places: FakePlace[] = seedPlaces.map((place) => ({ ...place }));
  const category = { id: "cat-rs", slug: "rumah-sakit" };
  let counter = places.length;

  const createManyCalls: Array<{ data: Record<string, unknown>[] }> = [];
  const updateCalls: Array<{ where: { id: string }; data: Record<string, unknown> }> =
    [];

  const place = {
    findMany: vi.fn(
      async (args?: {
        where?: Record<string, unknown>;
        take?: number;
      }) => {
        const where = (args?.where ?? {}) as {
          osmType?: string | null;
          osmId?: { in?: string[] };
          source?: PlaceSource;
          name?: string;
          categoryId?: string;
        };
        let result = [...places];
        if (typeof where.osmType === "string" && where.osmId?.in) {
          const ids = where.osmId.in;
          result = result.filter(
            (p) => p.osmType === where.osmType && p.osmId !== null && ids.includes(p.osmId)
          );
        } else if (where.osmType === null && where.source) {
          result = result.filter(
            (p) => p.source === where.source && p.osmType === null
          );
        } else if (where.name !== undefined && where.categoryId !== undefined) {
          result = result.filter(
            (p) => p.name === where.name && p.categoryId === where.categoryId
          );
        }
        result.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
        if (typeof args?.take === "number") {
          result = result.slice(0, args.take);
        }
        return result;
      }
    ),
    createMany: vi.fn(
      async (args: { data: Record<string, unknown>[]; skipDuplicates?: boolean }) => {
        createManyCalls.push({ data: args.data });
        let count = 0;
        for (const data of args.data) {
          const osmType = (data.osmType as string | null) ?? null;
          const osmId = (data.osmId as string | null) ?? null;
          if (
            args.skipDuplicates &&
            osmType !== null &&
            osmId !== null &&
            places.some((p) => p.osmType === osmType && p.osmId === osmId)
          ) {
            continue;
          }
          places.push({
            id: `place-${++counter}`,
            name: data.name as string,
            categoryId: data.categoryId as string,
            address: (data.address as string | null) ?? null,
            latitude: data.latitude as number,
            longitude: data.longitude as number,
            source: data.source as PlaceSource,
            status: (data.status as PlaceStatus) ?? PlaceStatus.PENDING,
            osmType,
            osmId,
            osmSnapshotAt: (data.osmSnapshotAt as Date | null) ?? null,
            provinceSlug: (data.provinceSlug as string | null) ?? null,
            sourceUrl: (data.sourceUrl as string | null) ?? null,
            verifiedBy: (data.verifiedBy as string | null) ?? null,
            verifiedAt: (data.verifiedAt as Date | null) ?? null,
            createdAt: new Date(),
          });
          count++;
        }
        return { count };
      }
    ),
    update: vi.fn(
      async (args: {
        where: { id: string };
        data: Record<string, unknown>;
      }) => {
        updateCalls.push(args);
        const index = places.findIndex((p) => p.id === args.where.id);
        if (index === -1) throw new Error("Place tidak ditemukan");
        const next = { ...places[index] } as FakePlace & Record<string, unknown>;
        for (const [key, value] of Object.entries(args.data)) {
          if (key === "category") {
            next.categoryId = (
              value as { connect: { id: string } }
            ).connect.id;
          } else {
            next[key] = value;
          }
        }
        places[index] = next;
        return next;
      }
    ),
  };

  const db = {
    placeCategory: {
      findMany: vi
        .fn()
        .mockResolvedValue(options?.missingCategory ? [] : [category]),
    },
    place,
  } as unknown as PrismaClient;

  return { db, places, place, createManyCalls, updateCalls };
}

describe("parseOsmSourceUrl", () => {
  it("menerima URL elemen OSM node/way/relation dan menolak yang lain", () => {
    expect(
      parseOsmSourceUrl("https://www.openstreetmap.org/node/1234567890")
    ).toEqual({ osmType: "node", osmId: "1234567890" });
    expect(
      parseOsmSourceUrl("https://openstreetmap.org/way/507486834/")
    ).toEqual({ osmType: "way", osmId: "507486834" });
    expect(
      parseOsmSourceUrl("https://www.openstreetmap.org/relation/6362934")
    ).toEqual({ osmType: "relation", osmId: "6362934" });

    expect(parseOsmSourceUrl("https://example.org/node/1")).toBeNull();
    expect(
      parseOsmSourceUrl("https://www.openstreetmap.org/node/0")
    ).toBeNull();
    expect(
      parseOsmSourceUrl("https://www.openstreetmap.org/way/abc")
    ).toBeNull();
    expect(
      parseOsmSourceUrl("https://www.openstreetmap.org/user/abc")
    ).toBeNull();
    expect(parseOsmSourceUrl("bukan-url")).toBeNull();
  });
});

describe("applySeedRows", () => {
  it("membuat Place APPROVED + identitas OSM + provenance tanpa PlaceScore/submission", async () => {
    const rows = buildRows();
    const { db, places, place, updateCalls } = createInMemoryPrisma();

    const summary = await applySeedRows(db, rows, {
      provinceSlug: "dki-jakarta",
    });

    expect(summary).toEqual({
      created: 1,
      updated: 0,
      unchanged: 0,
      backfilled: 0,
    });
    expect(places).toHaveLength(1);
    expect(places[0]).toMatchObject({
      name: "Puskesmas Sukamaju",
      categoryId: "cat-rs",
      address: "Jl. Melati No. 1",
      latitude: -6.3274,
      longitude: 108.3249,
      source: PlaceSource.OSM,
      status: PlaceStatus.APPROVED,
      osmType: "node",
      osmId: "1234567890",
      osmSnapshotAt: VERIFIED_AT,
      provinceSlug: "dki-jakarta",
      sourceUrl: "https://www.openstreetmap.org/node/1234567890",
      verifiedBy: "Tim AksesKu",
      verifiedAt: VERIFIED_AT,
    });
    expect(place.createMany).toHaveBeenCalledTimes(1);
    expect(updateCalls).toHaveLength(0);
    // Fake tidak menyediakan placeScore/submission: jika kode menyentuhnya akan error.
  });

  it("idempoten: Place OSM identik yang sudah ada tidak diubah", async () => {
    const rows = buildRows();
    const { db, places, place, updateCalls } = createInMemoryPrisma([
      identicalOsmPlace(),
    ]);

    const summary = await applySeedRows(db, rows);

    expect(summary).toEqual({
      created: 0,
      updated: 0,
      unchanged: 1,
      backfilled: 0,
    });
    expect(place.createMany).not.toHaveBeenCalled();
    expect(updateCalls).toHaveLength(0);
    expect(places).toHaveLength(1);
  });

  it("memperbarui Place OSM berdasarkan identitas saat alamat/koordinat berubah", async () => {
    const rows = buildRows();
    const { db, places, updateCalls } = createInMemoryPrisma([
      identicalOsmPlace({
        address: "Alamat lama",
        latitude: -6.3,
        longitude: 108.5,
      }),
    ]);

    const summary = await applySeedRows(db, rows);

    expect(summary).toEqual({
      created: 0,
      updated: 1,
      unchanged: 0,
      backfilled: 0,
    });
    expect(updateCalls).toHaveLength(1);
    expect(updateCalls[0].where).toEqual({ id: "place-existing" });
    expect(updateCalls[0].data).toMatchObject({
      address: "Jl. Melati No. 1",
      latitude: -6.3274,
      longitude: 108.3249,
    });
    expect(places[0]).toMatchObject({
      address: "Jl. Melati No. 1",
      latitude: -6.3274,
      longitude: 108.3249,
    });
  });

  it("mem-backfill identitas OSM baris lama tanpa duplikasi, lalu idempoten", async () => {
    const rows = buildRows();
    const legacy = identicalOsmPlace({
      osmType: null,
      osmId: null,
      osmSnapshotAt: null,
      provinceSlug: null,
      sourceUrl: null,
      verifiedBy: null,
      verifiedAt: null,
    });
    const { db, places, updateCalls } = createInMemoryPrisma([legacy]);

    const first = await applySeedRows(db, rows, {
      provinceSlug: "jakarta-barat",
    });

    expect(first).toEqual({
      created: 0,
      updated: 0,
      unchanged: 0,
      backfilled: 1,
    });
    expect(places).toHaveLength(1);
    expect(places[0]).toMatchObject({
      osmType: "node",
      osmId: "1234567890",
      osmSnapshotAt: VERIFIED_AT,
      provinceSlug: "jakarta-barat",
      sourceUrl: "https://www.openstreetmap.org/node/1234567890",
      verifiedBy: "Tim AksesKu",
      verifiedAt: VERIFIED_AT,
    });
    expect(updateCalls).toHaveLength(1);

    const second = await applySeedRows(db, rows, {
      provinceSlug: "jakarta-barat",
    });
    expect(second).toEqual({
      created: 0,
      updated: 0,
      unchanged: 1,
      backfilled: 0,
    });
    expect(places).toHaveLength(1);
    expect(updateCalls).toHaveLength(1);
  });

  it("mengizinkan nama+kategori sama untuk elemen OSM berbeda (mis. banyak Masjid Al-Ikhlas)", async () => {
    const csv = `${HEADER}\n${row({
      name: "Masjid Al-Ikhlas",
      sourceUrl: "https://www.openstreetmap.org/node/111",
      latitude: -6.2,
      longitude: 106.8,
    })}\n${row({
      name: "Masjid Al-Ikhlas",
      sourceUrl: "https://www.openstreetmap.org/node/222",
      latitude: -7.1,
      longitude: 110.4,
    })}\n`;
    const { rows, errors } = validateSeedCsv(csv, NOW);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(2);

    const { db, places } = createInMemoryPrisma();
    const summary = await applySeedRows(db, rows);

    expect(summary).toEqual({
      created: 2,
      updated: 0,
      unchanged: 0,
      backfilled: 0,
    });
    expect(places.map((p) => p.osmId).sort()).toEqual(["111", "222"]);
  });

  it("menolak menimpa data FIELD pengguna dengan nama+kategori sama", async () => {
    const rows = buildRows({
      source: "field",
      sourceUrl: "https://aksesku.id/laporan/1",
    });
    const fieldPlace = identicalOsmPlace({
      id: "place-field",
      source: PlaceSource.FIELD,
      osmType: null,
      osmId: null,
      osmSnapshotAt: null,
      address: "Alamat buatan kontributor",
      sourceUrl: null,
      verifiedBy: null,
      verifiedAt: null,
    });
    const { db, place, updateCalls } = createInMemoryPrisma([fieldPlace]);

    await expect(applySeedRows(db, rows)).rejects.toThrow(SeedImportError);
    await expect(applySeedRows(db, rows)).rejects.toThrow(
      /FIELD milik pengguna/
    );
    expect(place.createMany).not.toHaveBeenCalled();
    expect(updateCalls).toHaveLength(0);
  });

  it("menolak konflik sumber bila identitas OSM yang sama sudah ada sebagai FIELD", async () => {
    const rows = buildRows();
    const fieldPlace = identicalOsmPlace({ source: PlaceSource.FIELD });
    const { db, place, updateCalls } = createInMemoryPrisma([fieldPlace]);

    await expect(applySeedRows(db, rows)).rejects.toThrow(
      /sudah ada dengan sumber FIELD/
    );
    expect(place.createMany).not.toHaveBeenCalled();
    expect(updateCalls).toHaveLength(0);
  });

  it("membatalkan impor non-OSM bila ada lebih dari satu Place kandidat nama+kategori sama", async () => {
    const rows = buildRows({
      source: "seed",
      sourceUrl: "https://aksesku.id/seed/1",
    });
    const seedPlace = identicalOsmPlace({
      id: "place-seed-1",
      source: PlaceSource.SEED,
      osmType: null,
      osmId: null,
      osmSnapshotAt: null,
      sourceUrl: null,
      verifiedBy: null,
      verifiedAt: null,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    });
    const { db, place, updateCalls } = createInMemoryPrisma([
      seedPlace,
      {
        ...seedPlace,
        id: "place-seed-2",
        createdAt: new Date("2026-01-02T00:00:00.000Z"),
      },
    ]);

    await expect(applySeedRows(db, rows)).rejects.toThrow(
      /lebih dari satu lokasi/
    );
    expect(place.createMany).not.toHaveBeenCalled();
    expect(updateCalls).toHaveLength(0);
  });

  it("menolak kategori yang tidak aktif/tidak ditemukan dan baris kosong", async () => {
    const rows = buildRows();
    const missing = createInMemoryPrisma([], { missingCategory: true });
    await expect(applySeedRows(missing.db, rows)).rejects.toThrow(
      /Kategori tidak ditemukan/
    );
    await expect(applySeedRows(missing.db, [])).rejects.toThrow(
      /Tidak ada baris valid/
    );
  });

  it("melaporkan progres per chunk dan menulis createMany per chunk", async () => {
    const csv = `${HEADER}\n${[1, 2, 3]
      .map((n) =>
        row({
          name: `Puskesmas ${n}`,
          sourceUrl: `https://www.openstreetmap.org/node/${1000 + n}`,
          latitude: -6.3 - n * 0.001,
        })
      )
      .join("\n")}\n`;
    const { rows, errors } = validateSeedCsv(csv, NOW);
    expect(errors).toEqual([]);
    const { db, createManyCalls } = createInMemoryPrisma();
    const progress: number[] = [];

    const summary = await applySeedRows(db, rows, {
      chunkSize: 2,
      onProgress: (event) => progress.push(event.processed),
    });

    expect(summary).toEqual({
      created: 3,
      updated: 0,
      unchanged: 0,
      backfilled: 0,
    });
    expect(createManyCalls.map((call) => call.data.length)).toEqual([2, 1]);
    expect(progress.at(-1)).toBe(3);
  });
});

describe("parseOsmManifestMeta", () => {
  it("mengurai manifest wilayah dan menolak manifest tanpa region", () => {
    const meta = parseOsmManifestMeta(
      {
        generatedAt: "2026-12-21T09:00:00.000Z",
        region: {
          slug: "dki-jakarta",
          name: "DKI Jakarta",
          relationId: 6362934,
        },
        snapshot: { latestTimestampOsmBase: "2026-12-21T08:46:21Z" },
        totals: {
          fetchedElements: 21790,
          eligibleCandidates: 20155,
          selectedRows: 20155,
        },
      },
      "dki-jakarta.csv"
    );
    expect(meta).toEqual({
      regionSlug: "dki-jakarta",
      regionName: "DKI Jakarta",
      relationId: 6362934,
      snapshotAt: new Date("2026-12-21T08:46:21Z"),
      fetchedAt: new Date("2026-12-21T09:00:00.000Z"),
      totalElements: 21790,
      eligibleCandidates: 20155,
      csvRows: 20155,
      sourceFile: "dki-jakarta.csv",
    });
    expect(() => parseOsmManifestMeta({}, "x.csv")).toThrow(SeedImportError);
  });
});

describe("recordOsmImportBatch", () => {
  it("mencatat batch lalu meng-upsert baris yang sama untuk region+snapshot", async () => {
    const batches: Array<Record<string, unknown>> = [];
    const osmImportBatch = {
      findFirst: vi.fn(async ({ where }: { where: { regionSlug: string; snapshotAt: Date | null } }) => {
        return (
          batches.find(
            (batch) =>
              batch.regionSlug === where.regionSlug &&
              (batch.snapshotAt as Date | null)?.getTime() ===
                where.snapshotAt?.getTime()
          ) ?? null
        );
      }),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const created = { id: `batch-${batches.length + 1}`, ...data };
        batches.push(created);
        return created;
      }),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown>;
        }) => {
          const index = batches.findIndex((batch) => batch.id === where.id);
          batches[index] = { ...batches[index], ...data };
          return batches[index];
        }
      ),
    };
    const db = { osmImportBatch } as unknown as PrismaClient;
    const meta = {
      regionSlug: "dki-jakarta",
      regionName: "DKI Jakarta",
      relationId: 6362934,
      snapshotAt: new Date("2026-12-21T08:46:21Z"),
      fetchedAt: new Date("2026-12-21T09:00:00Z"),
      totalElements: 21790,
      eligibleCandidates: 20155,
      csvRows: 20155,
      sourceFile: "docs/osm/provinces/dki-jakarta.csv",
    };

    await recordOsmImportBatch(db, meta, {
      created: 20055,
      updated: 100,
      unchanged: 0,
      backfilled: 0,
    });
    expect(osmImportBatch.create).toHaveBeenCalledTimes(1);
    expect(batches[0]).toMatchObject({
      regionSlug: "dki-jakarta",
      regionName: "DKI Jakarta",
      relationId: 6362934,
      totalElements: 21790,
      eligibleCandidates: 20155,
      csvRows: 20155,
      createdCount: 20055,
      updatedCount: 100,
      unchangedCount: 0,
      backfilledCount: 0,
    });

    await recordOsmImportBatch(db, meta, {
      created: 0,
      updated: 0,
      unchanged: 20155,
      backfilled: 0,
    });
    expect(osmImportBatch.update).toHaveBeenCalledTimes(1);
    expect(batches).toHaveLength(1);
    expect(batches[0]).toMatchObject({
      createdCount: 0,
      unchangedCount: 20155,
    });
  });
});
