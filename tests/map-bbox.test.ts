import { describe, expect, it } from "vitest";
import { formatClampedBbox } from "@/components/map/map-bbox";
import { parsePlacesQuery } from "@/server/places/places-query-schema";

describe("formatClampedBbox", () => {
  it("mempertahankan batas normal Indonesia dengan 5 desimal", () => {
    const bbox = formatClampedBbox({
      west: 94.77,
      south: -11.21,
      east: 141.02,
      north: 6.27,
    });

    expect(bbox).toBe("94.77000,-11.21000,141.02000,6.27000");
    expect(parsePlacesQuery({ bbox }).ok).toBe(true);
  });

  it("membatasi east yang melewati 180 derajat saat zoom out layar lebar", () => {
    const bbox = formatClampedBbox({
      west: 30.12345,
      south: -25.5,
      east: 206.54321,
      north: 20.5,
    });

    expect(bbox).toBe("30.12345,-25.50000,180.00000,20.50000");
    expect(parsePlacesQuery({ bbox }).ok).toBe(true);
  });

  it("membatasi zoom out ekstrem ke seluruh batas dunia yang valid", () => {
    const bbox = formatClampedBbox({
      west: -336.5,
      south: -95.2,
      east: 572.34,
      north: 92.4,
    });

    expect(bbox).toBe("-180.00000,-90.00000,180.00000,90.00000");
    expect(parsePlacesQuery({ bbox }).ok).toBe(true);
  });

  it("mengembalikan seluruh rentang bujur saat span >= 360 derajat", () => {
    const bboxA = formatClampedBbox({
      west: -200,
      south: -30,
      east: 200,
      north: 30,
    });
    const bboxB = formatClampedBbox({
      west: 10,
      south: -10,
      east: 380,
      north: 10,
    });

    expect(bboxA).toBe("-180.00000,-30.00000,180.00000,30.00000");
    expect(bboxB).toBe("-180.00000,-10.00000,180.00000,10.00000");
    expect(parsePlacesQuery({ bbox: bboxA }).ok).toBe(true);
    expect(parsePlacesQuery({ bbox: bboxB }).ok).toBe(true);
  });

  it("menormalkan urutan koordinat yang terbalik dan menghindari -0.00000", () => {
    const bbox = formatClampedBbox({
      west: 120,
      south: 10,
      east: -0,
      north: -5,
    });

    expect(bbox).toBe("0.00000,-5.00000,120.00000,10.00000");
    expect(parsePlacesQuery({ bbox }).ok).toBe(true);
  });

  it("mengembalikan batas dunia aman bila menerima nilai NaN", () => {
    const bbox = formatClampedBbox({
      west: Number.NaN,
      south: -10,
      east: 120,
      north: 5,
    });

    expect(bbox).toBe("-180.00000,-90.00000,180.00000,90.00000");
    expect(parsePlacesQuery({ bbox }).ok).toBe(true);
  });
});
