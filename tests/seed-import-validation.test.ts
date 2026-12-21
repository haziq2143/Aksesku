import { describe, expect, it } from "vitest";
import {
  SEED_CSV_COLUMNS,
  SeedImportError,
  parseCliArgs,
  parseCsv,
  validateSeedCsv,
} from "../scripts/import-seed-locations";

const HEADER = SEED_CSV_COLUMNS.join(",");
const VALID_ROW =
  'Puskesmas Sukamaju,rumah-sakit,"Jl. Melati No. 1, RT 02",-6.3274,108.3249,osm,https://www.openstreetmap.org/node/1234567890,Tim AksesKu,2026-12-01';
const NOW = new Date("2026-12-20T00:00:00.000Z");

describe("validateSeedCsv", () => {
  it("menerima baris terverifikasi yang lengkap dan mengurai kutip CSV", () => {
    const result = validateSeedCsv(`${HEADER}\n${VALID_ROW}\n`, NOW);

    expect(result.errors).toEqual([]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({
      rowNumber: 2,
      name: "Puskesmas Sukamaju",
      categorySlug: "rumah-sakit",
      address: "Jl. Melati No. 1, RT 02",
      latitude: -6.3274,
      longitude: 108.3249,
      source: "OSM",
      verifiedBy: "Tim AksesKu",
      verifiedAt: "2026-12-01",
    });
  });

  it("menolak CSV yang hanya berisi header", () => {
    const result = validateSeedCsv(`${HEADER}\n`, NOW);
    expect(result.rows).toEqual([]);
    expect(result.errors[0]).toMatch(/hanya berisi header/i);
  });

  it("menolak header yang salah", () => {
    const result = validateSeedCsv(
      `name,latitude,longitude\nFasilitas A,-6.3,108.3\n`,
      NOW
    );
    expect(result.rows).toEqual([]);
    expect(result.errors[0]).toMatch(/Header CSV harus persis/);
  });

  it("menolak data contoh/placeholder dan URL contoh", () => {
    const placeholderRow =
      "Tempat Contoh 1,rumah-sakit,Jl. Contoh,-6.3,108.3,seed,https://example.com/a,Tim AksesKu,2026-12-01";
    const result = validateSeedCsv(`${HEADER}\n${placeholderRow}\n`, NOW);

    expect(result.rows).toEqual([]);
    expect(result.errors.join(" ")).toMatch(/placeholder/);
    expect(result.errors.join(" ")).toMatch(/domain contoh/);
  });

  it("menolak tanggal verifikasi di masa depan, koordinat tidak valid, dan source asing", () => {
    const badRow =
      "Fasilitas A,rumah-sakit,Jl. Mawar,-91,181,dataset,ftp://contoh.id/a,Tim AksesKu,2027-01-01";
    const result = validateSeedCsv(`${HEADER}\n${badRow}\n`, NOW);

    expect(result.rows).toEqual([]);
    const joined = result.errors.join(" ");
    expect(joined).toMatch(/latitude/);
    expect(joined).toMatch(/longitude/);
    expect(joined).toMatch(/source harus/);
    expect(joined).toMatch(/source_url harus memakai http/);
    expect(joined).toMatch(/tidak boleh di masa depan/);
  });

  it("menolak duplikat name + category_slug di dalam CSV", () => {
    const result = validateSeedCsv(
      `${HEADER}\n${VALID_ROW}\n${VALID_ROW.replace("2026-12-01", "2026-12-02")}\n`,
      NOW
    );
    expect(result.rows).toHaveLength(1);
    expect(result.errors.join(" ")).toMatch(/duplikat/);
  });

  it("menolak baris dengan jumlah kolom tidak sesuai", () => {
    const result = validateSeedCsv(`${HEADER}\nFasilitas A,rumah-sakit\n`, NOW);
    expect(result.rows).toEqual([]);
    expect(result.errors[0]).toMatch(/jumlah kolom/);
  });

  it("parseCsv menerima kutip escape dan baris baru di dalam sel", () => {
    expect(parseCsv('a,"b ""quoted""","baris1\nbaris2"\r\n1,2,3\r\n')).toEqual([
      ["a", 'b "quoted"', "baris1\nbaris2"],
      ["1", "2", "3"],
    ]);
  });
});

describe("parseCliArgs", () => {
  it("default ke dry-run dengan docs/seed-locations.csv", () => {
    expect(parseCliArgs([])).toEqual({
      file: "docs/seed-locations.csv",
      apply: false,
      help: false,
    });
  });

  it("menerima --file dan --apply", () => {
    expect(parseCliArgs(["--file", "data.csv", "--apply"])).toEqual({
      file: "data.csv",
      apply: true,
      help: false,
    });
  });

  it("menolak argumen tak dikenal atau --file tanpa nilai", () => {
    expect(() => parseCliArgs(["--hapus"])).toThrow(SeedImportError);
    expect(() => parseCliArgs(["--file"])).toThrow(SeedImportError);
  });
});
