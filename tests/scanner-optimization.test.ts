import { describe, expect, it } from "vitest";
import {
  analyzeLocalDetections,
  averageLuminance,
  buildLocalHints,
  isLowLight,
  shouldAnnounceRadar,
} from "@/lib/localDetector";
import { ObjectTracker, bboxIoU } from "@/lib/objectTracker";
import {
  arScanRequestSchema,
  buildArScanCacheKey,
} from "@/server/ai/ar-scanner";
import { parseVoiceConciergeCommand } from "@/lib/voice-concierge";

describe("ObjectTracker (stabilitas kotak AR & deteksi mendekat per-objek)", () => {
  it("menghitung IoU dengan benar", () => {
    expect(bboxIoU([0, 0, 100, 100], [0, 0, 100, 100])).toBe(1);
    expect(bboxIoU([0, 0, 50, 50], [200, 200, 50, 50])).toBe(0);
    const half = bboxIoU([0, 0, 100, 100], [50, 0, 100, 100]);
    expect(half).toBeGreaterThan(0.3);
    expect(half).toBeLessThan(0.4);
  });

  it("menyaring deteksi palsu 1-frame kecuali skor sangat tinggi", () => {
    const tracker = new ObjectTracker();
    const weak = { class: "chair", score: 0.5, bbox: [10, 10, 80, 80] as [number, number, number, number] };

    expect(tracker.update([weak], 0)).toHaveLength(0);
    const second = tracker.update([weak], 120);
    expect(second).toHaveLength(1);
    expect(second[0].hits).toBe(2);

    const instant = new ObjectTracker();
    const strong = { class: "car", score: 0.9, bbox: [0, 0, 100, 100] as [number, number, number, number] };
    expect(instant.update([strong], 0)).toHaveLength(1);
  });

  it("menjaga ID objek yang sama antar-frame dan membuat ID baru untuk objek lain", () => {
    const tracker = new ObjectTracker();
    const a = tracker.update(
      [{ class: "person", score: 0.9, bbox: [10, 10, 60, 120] }],
      0
    );
    const b = tracker.update(
      [{ class: "person", score: 0.9, bbox: [14, 10, 60, 120] }],
      100
    );
    expect(b[0].trackId).toBe(a[0].trackId);

    const c = tracker.update(
      [{ class: "person", score: 0.9, bbox: [500, 300, 60, 120] }],
      200
    );
    expect(c[0].trackId).not.toBe(a[0].trackId);
  });

  it("mendeteksi kendaraan mendekat dari pertumbuhan luas kotak, bukan objek diam", () => {
    const growing = new ObjectTracker();
    growing.update([{ class: "car", score: 0.9, bbox: [100, 100, 100, 100] }], 0);
    const near = growing.update(
      [{ class: "car", score: 0.9, bbox: [90, 90, 130, 130] }],
      500
    );
    expect(near[0].approaching).toBe(true);

    const still = new ObjectTracker();
    still.update([{ class: "car", score: 0.9, bbox: [100, 100, 100, 100] }], 0);
    const parked = still.update(
      [{ class: "car", score: 0.9, bbox: [101, 100, 100, 100] }],
      500
    );
    expect(parked[0].approaching).toBe(false);
  });

  it("membuang track yang hilang terlalu lama", () => {
    const tracker = new ObjectTracker();
    const first = tracker.update(
      [{ class: "bus", score: 0.9, bbox: [0, 0, 100, 100] }],
      0
    );
    tracker.update([], 300);
    const later = tracker.update(
      [{ class: "bus", score: 0.9, bbox: [0, 0, 100, 100] }],
      2000
    );
    expect(later[0].trackId).not.toBe(first[0].trackId);
  });

  it("hasil tracker (approaching) dipakai analyzeLocalDetections untuk status DANGER di mode menyeberang", () => {
    const tracker = new ObjectTracker();
    tracker.update([{ class: "motorcycle", score: 0.9, bbox: [20, 200, 90, 90] }], 0);
    const tracked = tracker.update(
      [{ class: "motorcycle", score: 0.9, bbox: [10, 190, 130, 130] }],
      500
    );
    const { summary } = analyzeLocalDetections({
      detections: tracked,
      frameWidth: 640,
      frameHeight: 480,
      mode: "crosswalk",
    });
    expect(summary.hasApproachingVehicle).toBe(true);
    expect(summary.status).toBe("DANGER");
    expect(summary.primaryPosition).toBe("left");
  });
});

describe("Utilitas optimasi scanner", () => {
  it("menghitung luminansi rata-rata & histeresis pencahayaan gelap", () => {
    const black = new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 255]);
    const white = new Uint8ClampedArray([255, 255, 255, 255, 255, 255, 255, 255]);
    expect(averageLuminance(black)).toBe(0);
    expect(Math.round(averageLuminance(white))).toBe(255);

    expect(isLowLight(30, false)).toBe(true);
    expect(isLowLight(50, false)).toBe(false);
    // Histeresis: sudah gelap -> baru dianggap terang setelah melewati 62
    expect(isLowLight(50, true)).toBe(true);
    expect(isLowLight(70, true)).toBe(false);
  });

  it("tidak mengulang kalimat yang sama terus-menerus, tapi langsung bicara saat situasi berubah", () => {
    const prev = {
      topic: "radar-barrier-motorcycle-left",
      proximity: 0.5,
      status: "WARNING" as const,
      at: 1000,
    };
    const same = { topic: prev.topic, proximity: 0.5, status: "WARNING" as const };

    expect(shouldAnnounceRadar(null, same, 1000)).toBe(true);
    expect(shouldAnnounceRadar(prev, same, 4000)).toBe(false);
    expect(shouldAnnounceRadar(prev, same, 16000)).toBe(true);

    // Topik berubah: tunggu jeda minimum 2,5 dtk
    const changed = { ...same, topic: "radar-barrier-car-center" };
    expect(shouldAnnounceRadar(prev, changed, 2000)).toBe(false);
    expect(shouldAnnounceRadar(prev, changed, 4000)).toBe(true);

    // Naik ke DANGER: langsung
    expect(
      shouldAnnounceRadar(prev, { ...same, status: "DANGER" }, 1200)
    ).toBe(true);

    // Jauh lebih dekat
    expect(
      shouldAnnounceRadar(prev, { ...same, proximity: 0.7 }, 5500)
    ).toBe(true);
  });

  it("menyusun petunjuk radar lokal untuk Gemini", () => {
    const { summary } = analyzeLocalDetections({
      detections: [
        { class: "motorcycle", score: 0.9, bbox: [20, 140, 220, 220] },
        { class: "chair", score: 0.8, bbox: [300, 300, 120, 140] },
      ],
      frameWidth: 640,
      frameHeight: 480,
      mode: "barrier",
    });
    const hints = buildLocalHints(summary);
    expect(hints.length).toBeGreaterThanOrEqual(1);
    expect(hints.join(" ")).toContain("Sepeda motor di sebelah kiri");
    expect(buildLocalHints(null)).toEqual([]);
  });

  it("kunci cache Gemini konsisten untuk input sama dan berbeda bila mode/profil berbeda", () => {
    const base = { data: "AAAA", profile: "blind" as const, mode: "barrier" as const };
    expect(buildArScanCacheKey(base)).toBe(buildArScanCacheKey({ ...base }));
    expect(buildArScanCacheKey(base)).not.toBe(
      buildArScanCacheKey({ ...base, mode: "crosswalk" })
    );
    expect(buildArScanCacheKey(base)).not.toBe(
      buildArScanCacheKey({ ...base, profile: "wheelchair" })
    );
    expect(buildArScanCacheKey(base)).not.toBe(
      buildArScanCacheKey({ ...base, localHints: ["Mobil di depan"] })
    );
  });

  it("memvalidasi localHints pada payload /api/ar-scan (maks 6 petunjuk)", () => {
    const image = `data:image/jpeg;base64,${"A".repeat(80)}`;
    expect(
      arScanRequestSchema.safeParse({
        imageBase64: image,
        profile: "blind",
        mode: "barrier",
        localHints: ["Mobil di depan"],
      }).success
    ).toBe(true);
    expect(
      arScanRequestSchema.safeParse({
        imageBase64: image,
        localHints: Array.from({ length: 7 }, (_, i) => `objek ${i}`),
      }).success
    ).toBe(false);
  });

  it("mengenali perintah suara senter & balik kamera", () => {
    expect(parseVoiceConciergeCommand("Nyalakan senter")).toMatchObject({
      action: "page_action",
      pageAction: "toggle_torch",
    });
    expect(parseVoiceConciergeCommand("Matiin senter")).toMatchObject({
      action: "page_action",
      pageAction: "toggle_torch",
    });
    expect(parseVoiceConciergeCommand("Balik kamera")).toMatchObject({
      action: "page_action",
      pageAction: "switch_camera",
    });
    expect(parseVoiceConciergeCommand("Pakai kamera depan")).toMatchObject({
      action: "page_action",
      pageAction: "switch_camera",
    });
  });
});
