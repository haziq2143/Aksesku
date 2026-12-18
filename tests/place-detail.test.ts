import { describe, expect, it } from "vitest";
import {
  buildPlaceDetailData,
  canViewPlace,
  normalizeProfileApi,
  type PlaceRecordForDetail,
} from "@/server/places/detail-mapper";

const BASE_PLACE: PlaceRecordForDetail = {
  id: "cm4place_approved",
  name: "Tempat Contoh 1",
  address: "Jl. Contoh No. 1",
  latitude: -6.3274,
  longitude: 108.3249,
  source: "SEED",
  status: "APPROVED",
  createdById: "user_owner",
  category: {
    slug: "rumah-sakit",
    name: "Rumah sakit dan puskesmas",
  },
};

describe("Place detail visibility & privacy rules", () => {
  it("allows everyone to view APPROVED places", () => {
    expect(canViewPlace({ status: "APPROVED", createdById: "user_owner" }, null)).toBe(true);
    expect(
      canViewPlace(
        { status: "APPROVED", createdById: "user_owner" },
        { id: "user_other", role: "CONTRIBUTOR" }
      )
    ).toBe(true);
  });

  it("hides PENDING and REJECTED places from guests and non-owners, but allows owner and ADMIN", () => {
    const pending = { status: "PENDING" as const, createdById: "user_owner" };
    const rejected = { status: "REJECTED" as const, createdById: "user_owner" };

    expect(canViewPlace(pending, null)).toBe(false);
    expect(canViewPlace(rejected, null)).toBe(false);
    expect(canViewPlace(pending, { id: "user_other", role: "CONTRIBUTOR" })).toBe(false);
    expect(canViewPlace(rejected, { id: "user_other", role: "CONTRIBUTOR" })).toBe(false);

    expect(canViewPlace(pending, { id: "user_owner", role: "CONTRIBUTOR" })).toBe(true);
    expect(canViewPlace(rejected, { id: "user_owner", role: "CONTRIBUTOR" })).toBe(true);
    expect(canViewPlace(pending, { id: "admin_1", role: "ADMIN" })).toBe(true);
    expect(canViewPlace(rejected, { id: "admin_1", role: "ADMIN" })).toBe(true);
  });

  it("normalizes profile parameter safely to default wheelchair", () => {
    expect(normalizeProfileApi("BLIND")).toBe("blind");
    expect(normalizeProfileApi("unknown")).toBe("wheelchair");
    expect(normalizeProfileApi(null)).toBe("wheelchair");
  });
});

describe("buildPlaceDetailData contract shape", () => {
  it("builds complete PlaceDetailData without leaking sensitive fields", () => {
    const detail = buildPlaceDetailData(
      BASE_PLACE,
      [
        {
          id: "sub_1",
          userId: "user_1",
          status: "APPROVED",
          createdAt: "2026-12-16T10:00:00.000Z",
          updatedAt: "2026-12-16T10:00:00.000Z",
          answers: [
            { criterionCode: "A1", value: "YES" },
            { criterionCode: "A2", value: "PARTIAL" },
            { criterionCode: "C1", value: "NO" },
          ],
        },
      ],
      "wheelchair"
    );

    expect(detail.profile).toBe("wheelchair");
    expect(detail.score.total).toBe(46);
    expect(detail.score.label_key).toBe("limited");
    expect(detail.score.data_limited).toBe(true);
    expect(detail.score.contributor_count).toBe(1);
    expect(detail.score.last_updated).toBe("2026-12-16T10:00:00.000Z");
    expect(detail.all_scores).toHaveLength(4);
    expect(detail.category_scores).toHaveLength(6);

    const catA = detail.category_scores.find((c) => c.code === "A");
    expect(catA).toMatchObject({
      score: 81,
      answered_count: 2,
      total_count: 4,
    });

    expect(detail.problem_items.map((p) => p.code)).toEqual(["C1", "A2"]);

    // Pastikan tidak ada field sensitif yang bocor
    const serialized = JSON.stringify(detail);
    expect(serialized).not.toContain("createdById");
    expect(serialized).not.toContain("user_owner");
    expect(serialized).not.toContain("user_1");
    expect(serialized).not.toContain("passwordHash");
  });

  it("handles places without any APPROVED submissions honestly (score=null, unavailable)", () => {
    const detail = buildPlaceDetailData(BASE_PLACE, [], "blind");

    expect(detail.score.total).toBeNull();
    expect(detail.score.label_key).toBe("unavailable");
    expect(detail.score.data_limited).toBe(true);
    expect(detail.score.contributor_count).toBe(0);
    expect(detail.score.completeness).toBe(0);
    expect(detail.score.last_updated).toBeNull();
    expect(detail.problem_items).toEqual([]);
    expect(detail.active_issues).toEqual([]);
  });

  it("includes approved active_issues sorted CRITICAL first without leaking reporter identity", () => {
    const detail = buildPlaceDetailData(BASE_PLACE, [], "blind", [
      {
        id: "iss_mod",
        category: "TOILET",
        severity: "MODERATE",
        title: "Toilet disabilitas sedang dibersihkan",
        description: "Sementara dialihkan ke toilet lantai 2.",
        createdAt: "2026-12-18T08:00:00.000Z",
      },
      {
        id: "iss_crit",
        category: "GUIDING_BLOCK",
        severity: "CRITICAL",
        title: "Guiding block terputus di gerbang utama",
        description: "Ada proyek galian tepat di ujung jalur pemandu tunanetra.",
        createdAt: "2026-12-17T08:00:00.000Z",
      },
    ]);

    expect(detail.active_issues.map((i) => i.id)).toEqual([
      "iss_crit",
      "iss_mod",
    ]);
    expect(detail.active_issues[0]).toMatchObject({
      category: "guiding_block",
      severity: "critical",
      severity_label: "Bahaya / tidak dapat dilalui",
    });
  });
});
