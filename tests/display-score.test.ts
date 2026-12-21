import { describe, expect, it } from "vitest";
import { getScoreLabel, toDisplayScore } from "@/config/scoring";

describe("toDisplayScore", () => {
  it("mengembalikan null untuk skor yang belum tersedia", () => {
    expect(toDisplayScore(null)).toBeNull();
    expect(toDisplayScore(Number.NaN)).toBeNull();
  });

  it("tidak pernah membulatkan angka melewati ambang label", () => {
    // 79,99 tetap berlabel "Cukup aksesibel" dan tidak boleh tampil sebagai 80.
    expect(getScoreLabel(79.99).label_key).toBe("fairly_accessible");
    expect(toDisplayScore(79.99)).toBe(79);

    // 59,99 tetap "Aksesibilitas terbatas" dan tidak boleh tampil sebagai 60.
    expect(getScoreLabel(59.99).label_key).toBe("limited");
    expect(toDisplayScore(59.99)).toBe(59);

    // 39,99 tetap "Sulit diakses" dan tidak boleh tampil sebagai 40.
    expect(getScoreLabel(39.99).label_key).toBe("hard_to_access");
    expect(toDisplayScore(39.99)).toBe(39);
  });

  it("menampilkan angka bulat yang konsisten pada batas dan nilai umum", () => {
    expect(toDisplayScore(0)).toBe(0);
    expect(toDisplayScore(39.99)).toBe(39);
    expect(toDisplayScore(40)).toBe(40);
    expect(toDisplayScore(60)).toBe(60);
    expect(toDisplayScore(80)).toBe(80);
    expect(toDisplayScore(85.9)).toBe(85);
    expect(toDisplayScore(100)).toBe(100);
  });

  it("mengapit nilai di luar 0–100", () => {
    expect(toDisplayScore(-5)).toBe(0);
    expect(toDisplayScore(120)).toBe(100);
  });
});
