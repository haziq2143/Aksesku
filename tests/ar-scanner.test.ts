import { describe, expect, it } from "vitest";
import {
  analyzeLocalDetections,
  buildLocalRadarSpeech,
  getHorizontalPosition,
} from "@/lib/localDetector";
import { panValueForPosition } from "@/lib/voiceAlert";
import { sanitizeArScanResult } from "@/server/ai/ar-scanner";

describe("Hybrid Live AR Barrier Scanner & Crosswalk Assist", () => {
  it("menghitung posisi horizontal kiri/tengah/kanan dan nilai stereo pan", () => {
    expect(getHorizontalPosition(100, 1000)).toBe("left");
    expect(getHorizontalPosition(500, 1000)).toBe("center");
    expect(getHorizontalPosition(850, 1000)).toBe("right");

    expect(panValueForPosition("left")).toBe(-0.8);
    expect(panValueForPosition("center")).toBe(0);
    expect(panValueForPosition("right")).toBe(0.8);
  });

  it("menandai objek penghalang >35% area layar sebagai Dekat (WARNING/DANGER) di mode barrier", () => {
    const { summary } = analyzeLocalDetections({
      detections: [
        { class: "chair", score: 0.88, bbox: [100, 100, 420, 420] }, // ~44% of 640x625
      ],
      frameWidth: 640,
      frameHeight: 625,
      mode: "barrier",
    });

    expect(summary.objects).toHaveLength(1);
    expect(summary.objects[0].isNear).toBe(true);
    expect(summary.objects[0].labelId).toBe("Kursi");
    expect(summary.status).toBe("WARNING");
  });

  it("mendeteksi kendaraan mendekat (bounding box membesar) di Mode Menyeberang sebagai DANGER", () => {
    const prevAreas = new Map<string, number>([["car:left", 0.08]]);
    const { summary } = analyzeLocalDetections({
      detections: [
        { class: "car", score: 0.91, bbox: [20, 150, 260, 200] }, // area 52000 / 307200 = 0.169 > 0.08*1.12
      ],
      frameWidth: 640,
      frameHeight: 480,
      mode: "crosswalk",
      prevVehicleAreas: prevAreas,
    });

    expect(summary.hasAnyVehicle).toBe(true);
    expect(summary.hasApproachingVehicle).toBe(true);
    expect(summary.primaryPosition).toBe("left");
    expect(summary.status).toBe("DANGER");
  });

  it("menolak perintah mutlak 'Jalan sekarang!' pada Mode Menyeberang dan menggantinya dengan peringatan faktual", () => {
    const sanitized = sanitizeArScanResult(
      {
        status: "SAFE",
        label: "Zebra Cross Depan Sangat Aman Sekali",
        voiceAlert: "Jalan sekarang! Tidak ada mobil di depan.",
        position: "center",
        barrierType: "crosswalk",
        confidence: 0.92,
      },
      "crosswalk"
    );

    expect(sanitized.label.split(/\s+/).length).toBeLessThanOrEqual(4);
    expect(sanitized.voiceAlert.toLowerCase()).not.toContain("jalan sekarang");
    expect(sanitized.voiceAlert).toContain("tetap pastikan sekitar aman");
  });

  it("menyusun kalimat gabungan objek terdekat dulu + 'dan agak ke depan' agar tidak saling menimpa", () => {
    const { summary } = analyzeLocalDetections({
      detections: [
        { class: "car", score: 0.85, bbox: [240, 180, 160, 120] }, // tengah, lebih jauh
        { class: "motorcycle", score: 0.9, bbox: [20, 140, 220, 220] }, // kiri, lebih dekat
      ],
      frameWidth: 640,
      frameHeight: 480,
      mode: "barrier",
    });

    const speech = buildLocalRadarSpeech(summary, "barrier");
    expect(speech).not.toBeNull();
    expect(speech?.voiceAlert).toBe(
      "Di sebelah kiri ada sepeda motor, dan agak ke depan ada mobil."
    );
  });

  it("memprioritaskan objek lebih dekat ke bawah layar (dekat kaki) dibanding objek lebih jauh di atas", () => {
    const { summary } = analyzeLocalDetections({
      detections: [
        { class: "bus", score: 0.9, bbox: [220, 40, 220, 150] }, // lebih jauh (bottom = 190/480 = 0.40)
        { class: "chair", score: 0.86, bbox: [40, 310, 150, 160] }, // dekat kaki (bottom = 470/480 = 0.98)
      ],
      frameWidth: 640,
      frameHeight: 480,
      mode: "barrier",
    });

    expect(summary.objects[0].rawClass).toBe("chair");
    expect(summary.objects[1].rawClass).toBe("bus");
  });
});
