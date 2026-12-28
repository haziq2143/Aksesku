import { describe, expect, it } from "vitest";
import {
  evaluateAccessibilityChain,
  pointToSegmentDistanceMeters,
} from "@/server/route/route-planner";

describe("Smart Accessibility Route & Chain-of-Barriers", () => {
  it("menghitung jarak titik ke segmen jalur secara akurat", () => {
    // Titik berada tepat di tengah segmen horizontal sepanjang ~2 km
    const distOnLine = pointToSegmentDistanceMeters(
      -6.0174,
      106.055,
      -6.0174,
      106.05,
      -6.0174,
      106.06
    );
    expect(distOnLine).toBeLessThanOrEqual(2);
  });

  it("mendeteksi bottleneck ketika tujuan akhir skor 90 tetapi titik awal atau koridor bermasalah", () => {
    const result = evaluateAccessibilityChain({
      profile: "wheelchair",
      stops: [
        {
          id: "p1",
          name: "Stasiun Cilegon",
          categoryName: "Stasiun",
          address: "Jl. Stasiun",
          lat: -6.0197,
          lng: 106.0531,
          baseScore: 50,
          completeness: 0.8,
          contributorCount: 3,
          activeIssues: [
            {
              id: "iss1",
              category: "ramp_or_access",
              categoryLabel: "Ramp terhalang",
              severity: "CRITICAL",
              severityLabel: "Bahaya / tidak dapat dilalui",
              title: "Ramp pintu selatan terhalang portal",
              description: "Portal terkunci sejak pagi.",
            },
          ],
        },
        {
          id: "p2",
          name: "RS Kurnia Cilegon",
          categoryName: "Rumah sakit",
          address: "Jl. Jombang",
          lat: -6.0175,
          lng: 106.0521,
          baseScore: 90,
          completeness: 0.9,
          contributorCount: 4,
          activeIssues: [],
        },
      ],
      corridorCandidates: [
        {
          id: "iss_corr",
          placeId: "p_other",
          placeName: "Trotoar Jombang",
          category: "crossing_or_path",
          categoryLabel: "Penyeberangan / jalur pejalan kaki berbahaya",
          severity: "critical",
          severityLabel: "Bahaya / tidak dapat dilalui",
          title: "Trotoar sedang dibongkar proyek drainase",
          description: "Jalur kursi roda tidak dapat melintas.",
          lat: -6.0186,
          lng: 106.0526,
        },
      ],
    });

    // Stasiun: 50 - 15 = 35; RS: 90; ditambah penalti koridor -15 -> skor rute rendah!
    expect(result.weakestStopScore).toBe(35);
    expect(result.weakestStopName).toBe("Stasiun Cilegon");
    expect(result.routeScore).not.toBeNull();
    expect(result.routeScore!).toBeLessThanOrEqual(40);
    expect(result.segments[0]?.status).toBe("barrier");
    expect(result.bottlenecks.some((b) => b.code === "CORRIDOR_BARRIER")).toBe(
      true
    );
    expect(result.bottlenecks.some((b) => b.code === "STOP_ACTIVE_ALERT")).toBe(
      true
    );
  });

  it("tetap jujur mengembalikan routeScore null jika belum ada titik yang dinilai", () => {
    const result = evaluateAccessibilityChain({
      profile: "blind",
      stops: [
        {
          id: "a",
          name: "Titik A",
          categoryName: "Taman",
          address: null,
          lat: -6.01,
          lng: 106.04,
          baseScore: null,
          completeness: 0,
          contributorCount: 0,
          activeIssues: [],
        },
        {
          id: "b",
          name: "Titik B",
          categoryName: "Kampus",
          address: null,
          lat: -6.02,
          lng: 106.05,
          baseScore: null,
          completeness: 0,
          contributorCount: 0,
          activeIssues: [],
        },
      ],
      corridorCandidates: [],
    });

    expect(result.routeScore).toBeNull();
    expect(result.routeLabel.label_key).toBe("unavailable");
    expect(result.bottlenecks).toHaveLength(2);
  });

  it("memperlakukan titik awal GPS sebagai origin tanpa memicu bottleneck STOP_UNVERIFIED", () => {
    const result = evaluateAccessibilityChain({
      profile: "wheelchair",
      stops: [
        {
          id: "__user_origin__",
          name: "Lokasi saya (GPS)",
          categoryName: "Titik awal GPS",
          address: null,
          lat: -6.02,
          lng: 106.053,
          baseScore: null,
          completeness: 0,
          contributorCount: 0,
          isOrigin: true,
          activeIssues: [],
        },
        {
          id: "dest_1",
          name: "RS Kurnia Cilegon",
          categoryName: "Rumah sakit",
          address: "Jl. Jombang",
          lat: -6.0175,
          lng: 106.0521,
          baseScore: 86,
          completeness: 0.9,
          contributorCount: 3,
          activeIssues: [],
        },
      ],
      corridorCandidates: [
        {
          id: "iss_mid",
          placeId: "p_mid",
          placeName: "Penyeberangan Jombang",
          category: "crossing_or_path",
          categoryLabel: "Penyeberangan / jalur pejalan kaki berbahaya",
          severity: "moderate",
          severityLabel: "Perlu hati-hati",
          title: "Guiding block terputus",
          description: "Perbaikan trotoar.",
          lat: -6.0188,
          lng: 106.0525,
        },
      ],
    });

    expect(result.stops[0]?.isOrigin).toBe(true);
    expect(result.weakestStopScore).toBe(86);
    expect(result.weakestStopName).toBe("RS Kurnia Cilegon");
    expect(
      result.bottlenecks.some((b) => b.code === "STOP_UNVERIFIED")
    ).toBe(false);
    expect(
      result.bottlenecks.some((b) => b.code === "CORRIDOR_BARRIER")
    ).toBe(true);
    expect(result.routeScore).toBe(79);
  });
});
