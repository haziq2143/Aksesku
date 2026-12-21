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
  validateSeedCsv,
} from "../scripts/import-seed-locations";

const HEADER = SEED_CSV_COLUMNS.join(",");
const NOW = new Date("2026-12-20T00:00:00.000Z");

function buildRows(source = "osm") {
  const csv = `${HEADER}\nPuskesmas Sukamaju,rumah-sakit,"Jl. Melati No. 1",-6.3274,108.3249,${source},https://www.openstreetmap.org/node/1234567890,Tim AksesKu,2026-12-01\n`;
  const { rows, errors } = validateSeedCsv(csv, NOW);
  expect(errors).toEqual([]);
  return rows;
}

function createFakePrisma(options?: {
  existingMatches?: Array<{
    id: string;
    source: PlaceSource;
    address: string | null;
    latitude: number;
    longitude: number;
  }>;
  missingCategory?: boolean;
}) {
  const category = {
    id: "cat-rs",
    slug: "rumah-sakit",
  };

  const tx = {
    place: {
      findMany: vi.fn().mockResolvedValue(options?.existingMatches ?? []),
      create: vi.fn().mockResolvedValue({ id: "place-new" }),
      update: vi.fn().mockResolvedValue({ id: "place-existing" }),
    },
  };

  const db = {
    placeCategory: {
      findMany: vi
        .fn()
        .mockResolvedValue(options?.missingCategory ? [] : [category]),
    },
    $transaction: vi.fn(
      async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)
    ),
  } as unknown as PrismaClient & { $transaction: unknown };

  return { db, tx };
}

const EXISTING_ROW = {
  id: "place-existing",
  source: PlaceSource.OSM,
  address: "Jl. Melati No. 1",
  latitude: -6.3274,
  longitude: 108.3249,
};

describe("applySeedRows", () => {
  it("membuat Place APPROVED tanpa PlaceScore/submission dan tanpa metadata provenance yang belum ada kolomnya", async () => {
    const rows = buildRows();
    const { db, tx } = createFakePrisma();

    const summary = await applySeedRows(db, rows);

    expect(summary).toEqual({ created: 1, updated: 0, unchanged: 0 });
    expect(tx.place.create).toHaveBeenCalledWith({
      data: {
        name: "Puskesmas Sukamaju",
        categoryId: "cat-rs",
        address: "Jl. Melati No. 1",
        latitude: -6.3274,
        longitude: 108.3249,
        source: PlaceSource.OSM,
        status: PlaceStatus.APPROVED,
      },
    });
    expect(tx.place.update).not.toHaveBeenCalled();
  });

  it("tidak mengubah Place sumber sama yang sudah identik", async () => {
    const rows = buildRows();
    const { db, tx } = createFakePrisma({ existingMatches: [EXISTING_ROW] });

    const summary = await applySeedRows(db, rows);

    expect(summary).toEqual({ created: 0, updated: 0, unchanged: 1 });
    expect(tx.place.update).not.toHaveBeenCalled();
    expect(tx.place.create).not.toHaveBeenCalled();
  });

  it("memperbarui alamat/koordinat Place OSM bila sumbernya sama dan datanya berubah", async () => {
    const rows = buildRows();
    const { db, tx } = createFakePrisma({
      existingMatches: [
        {
          ...EXISTING_ROW,
          address: "Alamat lama",
          latitude: -6.3,
        },
      ],
    });

    const summary = await applySeedRows(db, rows);

    expect(summary).toEqual({ created: 0, updated: 1, unchanged: 0 });
    expect(tx.place.update).toHaveBeenCalledWith({
      where: { id: "place-existing" },
      data: {
        address: "Jl. Melati No. 1",
        latitude: -6.3274,
        longitude: 108.3249,
      },
    });
  });

  it("menolak menimpa data FIELD milik pengguna meskipun CSV juga mengklaim FIELD", async () => {
    const rows = buildRows("field");
    const { db, tx } = createFakePrisma({
      existingMatches: [
        {
          ...EXISTING_ROW,
          source: PlaceSource.FIELD,
          address: "Alamat buatan kontributor",
        },
      ],
    });

    await expect(applySeedRows(db, rows)).rejects.toThrow(SeedImportError);
    await expect(applySeedRows(db, rows)).rejects.toThrow(/FIELD milik pengguna/);
    expect(tx.place.update).not.toHaveBeenCalled();
  });

  it("menolak konflik sumber antara data FIELD/OSM yang ada dan baris CSV", async () => {
    const rows = buildRows("osm");
    const { db, tx } = createFakePrisma({
      existingMatches: [{ ...EXISTING_ROW, source: PlaceSource.FIELD }],
    });

    await expect(applySeedRows(db, rows)).rejects.toThrow(/konflik|FIELD milik pengguna/i);
    expect(tx.place.update).not.toHaveBeenCalled();
  });

  it("membatalkan impor bila ada lebih dari satu Place kandidat dengan nama+kategori sama", async () => {
    const rows = buildRows();
    const { db, tx } = createFakePrisma({
      existingMatches: [EXISTING_ROW, { ...EXISTING_ROW, id: "place-second" }],
    });

    await expect(applySeedRows(db, rows)).rejects.toThrow(/lebih dari satu lokasi/);
    expect(tx.place.update).not.toHaveBeenCalled();
  });

  it("menolak kategori yang tidak aktif/tidak ditemukan dan baris kosong", async () => {
    const rows = buildRows();
    const missing = createFakePrisma({ missingCategory: true });
    await expect(applySeedRows(missing.db, rows)).rejects.toThrow(
      /Kategori tidak ditemukan/
    );
    await expect(applySeedRows(missing.db, [])).rejects.toThrow(
      /Tidak ada baris valid/
    );
  });
});
