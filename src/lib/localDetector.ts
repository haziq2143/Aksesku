/**
 * Client-Side Local Object Radar (COCO-SSD + TensorFlow.js)
 * Dependensi: npm install @tensorflow/tfjs @tensorflow-models/coco-ssd @google/genai
 *
 * Berjalan 100% lokal di browser (tanpa latency jaringan) untuk bounding box AR HUD,
 * estimasi jarak ("Dekat" > 35% area layar), deteksi kendaraan mendekat di Mode Menyeberang,
 * serta deteksi perubahan adegan (hasSceneChanged) untuk menghemat kuota Gemini Vision API.
 */

export type ArScanMode = "barrier" | "crosswalk";
export type ArPosition = "left" | "center" | "right";
export type ArAlertStatus = "SAFE" | "WARNING" | "DANGER";

export type RawDetection = {
  class: string;
  score: number;
  bbox: [number, number, number, number]; // [x, y, width, height]
  /** Diisi oleh ObjectTracker bila objek sudah dilacak antar-frame. */
  trackId?: string;
  approaching?: boolean;
};

export type ArTrackedObject = {
  id: string;
  rawClass: string;
  labelId: string;
  score: number;
  bbox: [number, number, number, number];
  areaRatio: number;
  bottomRatio: number;
  proximityScore: number;
  isNear: boolean;
  position: ArPosition;
  isVehicle: boolean;
  isApproaching: boolean;
};

export type LocalRadarSummary = {
  objects: ArTrackedObject[];
  status: ArAlertStatus;
  primaryPosition: ArPosition;
  hasApproachingVehicle: boolean;
  hasAnyVehicle: boolean;
  nearestObject: ArTrackedObject | null;
};

export type LocalDetectorModel = {
  detect: (
    img: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
    maxNumBoxes?: number,
    minScore?: number
  ) => Promise<RawDetection[]>;
};

const VEHICLE_CLASSES = new Set([
  "car",
  "motorcycle",
  "bus",
  "truck",
  "bicycle",
]);

const BARRIER_CLASSES = new Set([
  "person",
  "chair",
  "bench",
  "motorcycle",
  "car",
  "bus",
  "truck",
  "bicycle",
  "backpack",
  "suitcase",
  "handbag",
  "potted plant",
  "dog",
  "dining table",
  "couch",
  "fire hydrant",
  "stop sign",
  "traffic light",
  "umbrella",
  "cat",
  "cow",
  "horse",
  "sheep",
  "skateboard",
]);

const LABEL_ID_MAP: Record<string, string> = {
  person: "Pejalan kaki",
  car: "Mobil",
  motorcycle: "Sepeda motor",
  bus: "Bus",
  truck: "Truk",
  bicycle: "Sepeda",
  chair: "Kursi",
  bench: "Bangku",
  backpack: "Tas",
  suitcase: "Koper",
  handbag: "Tas",
  "potted plant": "Pot tanaman",
  dog: "Hewan",
  "dining table": "Meja",
  couch: "Sofa",
  "fire hydrant": "Hidran",
  "stop sign": "Rambu berhenti",
  "traffic light": "Lampu lalu lintas",
  umbrella: "Payung",
  cat: "Hewan",
  cow: "Hewan",
  horse: "Hewan",
  sheep: "Hewan",
  skateboard: "Skateboard",
};

let cachedModelPromise: Promise<LocalDetectorModel | null> | null = null;

/**
 * Memuat model COCO-SSD secara lazy di sisi client.
 * Mengembalikan null secara graceful bila WebGL/jaringan gagal agar UI tetap berjalan.
 */
export async function loadLocalDetector(): Promise<LocalDetectorModel | null> {
  if (typeof window === "undefined") return null;
  if (cachedModelPromise) return cachedModelPromise;

  cachedModelPromise = (async () => {
    try {
      const tf = await import("@tensorflow/tfjs");
      await tf.ready();
      const cocoSsd = await import("@tensorflow-models/coco-ssd");
      const model = await cocoSsd.load({ base: "lite_mobilenet_v2" });
      // Pemanasan: satu inferensi kosong agar shader WebGL sudah dikompilasi sebelum kamera menyala
      try {
        const warm = document.createElement("canvas");
        warm.width = 96;
        warm.height = 96;
        await model.detect(warm, 1, 0.9);
      } catch {
        // Abaikan kegagalan pemanasan
      }
      return model as unknown as LocalDetectorModel;
    } catch {
      cachedModelPromise = null;
      return null;
    }
  })();

  return cachedModelPromise;
}

export function getHorizontalPosition(
  centerX: number,
  frameWidth: number
): ArPosition {
  if (frameWidth <= 0) return "center";
  const ratio = centerX / frameWidth;
  if (ratio < 0.36) return "left";
  if (ratio > 0.64) return "right";
  return "center";
}

export function positionToIndonesian(position: ArPosition): string {
  if (position === "left") return "sebelah kiri";
  if (position === "right") return "sebelah kanan";
  return "depan";
}

/**
 * Luminansi rata-rata (0..255) dari data RGBA kanvas kecil.
 * Dipakai untuk mendeteksi pencahayaan terlalu gelap (hasil pindai kurang akurat).
 */
export function averageLuminance(data: ArrayLike<number>): number {
  const pixels = Math.floor(data.length / 4);
  if (pixels === 0) return 128;
  let sum = 0;
  for (let i = 0; i < pixels * 4; i += 4) {
    sum += data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
  }
  return sum / pixels;
}

/** Histeresis agar status "gelap" tidak berkedip di sekitar ambang batas. */
export function isLowLight(avgLuminance: number, wasLow: boolean): boolean {
  return wasLow ? avgLuminance < 62 : avgLuminance < 45;
}

export type RadarAnnounceMemory = {
  topic: string;
  proximity: number;
  status: ArAlertStatus;
  at: number;
};

/**
 * Menentukan apakah radar perlu mengucapkan kalimat baru atau cukup diam.
 * Mencegah pengulangan kalimat yang sama terus-menerus, tapi tetap langsung
 * bicara saat situasi berubah (objek baru, status naik ke DANGER, atau jauh lebih dekat).
 */
export function shouldAnnounceRadar(
  prev: RadarAnnounceMemory | null,
  next: { topic: string; proximity: number; status: ArAlertStatus },
  now: number
): boolean {
  if (!prev) return true;
  const elapsed = now - prev.at;
  if (next.status === "DANGER" && prev.status !== "DANGER") return true;
  if (next.topic !== prev.topic) return elapsed >= 2500;
  if (next.proximity - prev.proximity >= 0.12) return elapsed >= 4000;
  const repeatAfter = next.status === "DANGER" ? 9000 : 14000;
  return elapsed >= repeatAfter;
}

/** Ringkasan objek radar lokal sebagai konteks tambahan untuk Gemini Vision. */
export function buildLocalHints(
  summary: LocalRadarSummary | null | undefined
): string[] {
  if (!summary) return [];
  return summary.objects.slice(0, 5).map((o) => {
    const suffix = o.isApproaching
      ? " (mendekat)"
      : o.isNear
        ? " (sangat dekat)"
        : "";
    return `${o.labelId} di ${positionToIndonesian(o.position)}${suffix}`;
  });
}

function describeObjectPhrase(
  obj: ArTrackedObject,
  isSecondary: boolean
): string {
  const name = obj.labelId.toLowerCase();
  const dir = positionToIndonesian(obj.position);

  if (obj.isApproaching) {
    return `${name} mendekat dari ${dir}`;
  }
  if (obj.isNear) {
    return `${name} sangat dekat di ${dir}`;
  }
  if (isSecondary) {
    if (obj.position === "center") {
      return `agak ke depan ada ${name}`;
    }
    return `agak jauh di ${dir} ada ${name}`;
  }
  return `di ${dir} ada ${name}`;
}

/**
 * Menyusun satu kalimat peringatan natural Bahasa Indonesia yang memprioritaskan
 * objek TERDEKAT lebih dulu, lalu menggabungkan objek kedua dengan "dan ..."
 * agar tidak saling menimpa (mis. "Di sebelah kiri ada sepeda motor, dan agak ke depan ada mobil.").
 */
export function buildLocalRadarSpeech(
  summary: LocalRadarSummary,
  mode: ArScanMode
): {
  label: string;
  voiceAlert: string;
  topic: string;
  proximity: number;
} | null {
  if (summary.objects.length === 0) return null;

  // Deduplikasi berdasarkan (kelas + posisi), tetap urut dari terdekat (areaRatio terbesar)
  const unique: ArTrackedObject[] = [];
  const seen = new Set<string>();
  for (const obj of summary.objects) {
    // Di mode barrier, abaikan objek sangat kecil/jauh agar tidak berisik
    if (mode === "barrier" && !obj.isVehicle && obj.areaRatio < 0.08) {
      continue;
    }
    const key = `${obj.rawClass}:${obj.position}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(obj);
    if (unique.length >= 2) break;
  }

  if (unique.length === 0) return null;

  const first = unique[0];
  const second = unique[1] ?? null;

  const firstPhrase = describeObjectPhrase(first, false);
  const topic = second
    ? `radar-${mode}-${first.rawClass}-${first.position}-${second.rawClass}-${second.position}`
    : `radar-${mode}-${first.rawClass}-${first.position}`;

  let prefix = "";
  if (mode === "crosswalk" && summary.status === "DANGER") {
    prefix = "Tunggu, ";
  } else if (summary.status === "DANGER" || first.isNear) {
    prefix = "Hati-hati, ";
  }

  let sentence = "";
  if (second) {
    const secondPhrase = describeObjectPhrase(second, true);
    sentence = `${prefix}${firstPhrase}, dan ${secondPhrase}.`;
  } else {
    sentence = `${prefix}${firstPhrase}.`;
  }

  // Kapital huruf pertama
  sentence = sentence.charAt(0).toUpperCase() + sentence.slice(1);

  const label = second
    ? `${first.labelId} dan ${second.labelId}`
    : `${first.labelId} ${first.isNear ? "Dekat" : `di ${positionToIndonesian(first.position)}`}`;

  return {
    label,
    voiceAlert: sentence,
    topic,
    proximity: first.proximityScore,
  };
}

/**
 * Menganalisis hasil deteksi mentah COCO-SSD sesuai mode ("barrier" / "crosswalk"),
 * menghitung jarak relatif, posisi kiri/tengah/kanan, dan apakah kendaraan membesar (mendekat).
 */
export function analyzeLocalDetections(input: {
  detections: readonly RawDetection[];
  frameWidth: number;
  frameHeight: number;
  mode: ArScanMode;
  prevVehicleAreas?: ReadonlyMap<string, number>;
}): {
  summary: LocalRadarSummary;
  nextVehicleAreas: Map<string, number>;
} {
  const { detections, frameWidth, frameHeight, mode, prevVehicleAreas } = input;
  const frameArea = Math.max(frameWidth * frameHeight, 1);
  const nextVehicleAreas = new Map<string, number>();

  const objects: ArTrackedObject[] = [];

  for (let i = 0; i < detections.length; i += 1) {
    const det = detections[i];
    if (det.score < 0.42) continue;

    const rawClass = det.class.toLowerCase();
    const isVehicle = VEHICLE_CLASSES.has(rawClass);

    if (mode === "crosswalk") {
      if (!isVehicle && rawClass !== "traffic light") continue;
    } else {
      if (!BARRIER_CLASSES.has(rawClass)) continue;
    }

    const [x, y, w, h] = det.bbox;
    const areaRatio = Math.min(Math.max((w * h) / frameArea, 0), 1);
    const bottomRatio =
      frameHeight > 0 ? Math.min(Math.max((y + h) / frameHeight, 0), 1) : 0.5;
    // Skor kedekatan perspektif monokular: objek lebih dekat ke kaki pengguna berada lebih rendah di frame + area lebih besar
    const proximityScore =
      bottomRatio * 0.6 + Math.min(areaRatio * 2, 1) * 0.4;
    const isNear = areaRatio > 0.35 || (bottomRatio > 0.88 && areaRatio > 0.14);
    const position = getHorizontalPosition(x + w / 2, frameWidth);

    const trackKey = `${rawClass}:${position}`;
    let isApproaching = false;
    if (det.approaching !== undefined) {
      // Hasil ObjectTracker (per-objek, antar-frame) -> jauh lebih akurat
      isApproaching = det.approaching && areaRatio > 0.02;
    } else if (isVehicle) {
      const prevArea = prevVehicleAreas?.get(trackKey);
      if (prevArea !== undefined && areaRatio > prevArea * 1.12 && areaRatio > 0.04) {
        isApproaching = true;
      }
    }
    if (isVehicle) {
      const existing = nextVehicleAreas.get(trackKey) ?? 0;
      if (areaRatio > existing) {
        nextVehicleAreas.set(trackKey, areaRatio);
      }
    }

    objects.push({
      id: det.trackId ?? `${rawClass}-${i}`,
      rawClass,
      labelId: LABEL_ID_MAP[rawClass] ?? det.class,
      score: det.score,
      bbox: det.bbox,
      areaRatio,
      bottomRatio,
      proximityScore,
      isNear,
      position,
      isVehicle,
      isApproaching,
    });
  }

  // Urutkan ketat dari objek PALING DEKAT ke pengguna (proximityScore tertinggi lebih dulu)
  objects.sort((a, b) => b.proximityScore - a.proximityScore);

  const vehicles = objects.filter((o) => o.isVehicle);
  const approachingVehicle = vehicles.find((v) => v.isApproaching) ?? null;
  const nearVehicle = vehicles.find((v) => v.isNear || v.areaRatio > 0.14) ?? null;
  const nearestObject = objects[0] ?? null;

  let status: ArAlertStatus = "SAFE";
  let primaryPosition: ArPosition = "center";

  if (mode === "crosswalk") {
    const priorityVehicle = approachingVehicle ?? nearVehicle ?? vehicles[0] ?? null;
    if (priorityVehicle) {
      status =
        priorityVehicle.isApproaching || priorityVehicle.areaRatio > 0.12
          ? "DANGER"
          : "WARNING";
      primaryPosition = priorityVehicle.position;
    }
  } else if (nearestObject) {
    primaryPosition = nearestObject.position;
    if (nearestObject.isNear) {
      status = nearestObject.isVehicle ? "DANGER" : "WARNING";
    } else if (nearestObject.isVehicle || nearestObject.areaRatio >= 0.08) {
      status = "WARNING";
    }
  }

  return {
    summary: {
      objects,
      status,
      primaryPosition,
      hasApproachingVehicle: approachingVehicle !== null,
      hasAnyVehicle: vehicles.length > 0,
      nearestObject,
    },
    nextVehicleAreas,
  };
}

/**
 * Menggambar overlay AR HUD modern (sudut siku / corner brackets + label + jarak)
 * di atas <canvas> overlay secara ringan (30fps).
 */
export function drawArHudOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  objects: readonly ArTrackedObject[],
  mode: ArScanMode
): void {
  ctx.clearRect(0, 0, width, height);

  // Garis panduan zona kiri / tengah / kanan halus untuk Mode Menyeberang
  if (mode === "crosswalk") {
    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(width * 0.36, 20);
    ctx.lineTo(width * 0.36, height - 20);
    ctx.moveTo(width * 0.64, 20);
    ctx.lineTo(width * 0.64, height - 20);
    ctx.stroke();
    ctx.restore();
  }

  for (const obj of objects) {
    const [x, y, w, h] = obj.bbox;
    const isDanger =
      (mode === "crosswalk" && obj.isVehicle && (obj.isApproaching || obj.areaRatio > 0.12)) ||
      (obj.isNear && obj.isVehicle);
    const isWarning = obj.isNear || (mode === "crosswalk" && obj.isVehicle);

    const strokeColor = isDanger
      ? "#EF4444"
      : isWarning
        ? "#F59E0B"
        : "#10B981";
    const fillTint = isDanger
      ? "rgba(239, 68, 68, 0.16)"
      : isWarning
        ? "rgba(245, 158, 11, 0.12)"
        : "rgba(16, 185, 129, 0.08)";

    ctx.save();
    ctx.fillStyle = fillTint;
    ctx.fillRect(x, y, w, h);

    // Sudut siku AR HUD (corner brackets)
    const corner = Math.max(12, Math.min(26, Math.min(w, h) * 0.24));
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = isDanger ? 3.5 : 2.5;
    ctx.lineCap = "round";

    ctx.beginPath();
    // Kiri atas
    ctx.moveTo(x, y + corner);
    ctx.lineTo(x, y);
    ctx.lineTo(x + corner, y);
    // Kanan atas
    ctx.moveTo(x + w - corner, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + corner);
    // Kanan bawah
    ctx.moveTo(x + w, y + h - corner);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + w - corner, y + h);
    // Kiri bawah
    ctx.moveTo(x + corner, y + h);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x, y + h - corner);
    ctx.stroke();

    // Tag label + jarak
    const tags: string[] = [obj.labelId];
    if (obj.isApproaching) tags.push("MENDEKAT");
    else if (obj.isNear) tags.push("DEKAT");
    tags.push(`${Math.round(obj.score * 100)}%`);
    const text = tags.join(" · ");

    ctx.font = "700 12px system-ui, -apple-system, sans-serif";
    const metrics = ctx.measureText(text);
    const padX = 8;
    const boxH = 22;
    const boxW = metrics.width + padX * 2;
    const labelY = Math.max(6, y - boxH - 4);
    const labelX = Math.min(Math.max(4, x), Math.max(4, width - boxW - 4));

    ctx.fillStyle = strokeColor;
    ctx.beginPath();
    ctx.roundRect(labelX, labelY, boxW, boxH, 6);
    ctx.fill();

    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(text, labelX + padX, labelY + 15);
    ctx.restore();
  }
}

/**
 * Membandingkan 2 canvas kecil (mis. 48x36) berbasis selisih luminansi piksel
 * untuk menentukan apakah adegan kamera benar-benar berubah (menghemat kuota Gemini API).
 */
export function hasSceneChanged(
  prevCanvas: HTMLCanvasElement,
  currentCanvas: HTMLCanvasElement,
  threshold = 0.08
): boolean {
  const prevCtx = prevCanvas.getContext("2d", { willReadFrequently: true });
  const currCtx = currentCanvas.getContext("2d", { willReadFrequently: true });
  if (!prevCtx || !currCtx) return true;

  const w = Math.min(prevCanvas.width, currentCanvas.width);
  const h = Math.min(prevCanvas.height, currentCanvas.height);
  if (w <= 0 || h <= 0) return true;

  const prevData = prevCtx.getImageData(0, 0, w, h).data;
  const currData = currCtx.getImageData(0, 0, w, h).data;
  const totalPixels = w * h;
  if (totalPixels === 0) return true;

  let changedPixels = 0;
  for (let i = 0; i < prevData.length; i += 4) {
    const lumPrev =
      prevData[i] * 0.299 + prevData[i + 1] * 0.587 + prevData[i + 2] * 0.114;
    const lumCurr =
      currData[i] * 0.299 + currData[i + 1] * 0.587 + currData[i + 2] * 0.114;
    if (Math.abs(lumPrev - lumCurr) > 22) {
      changedPixels += 1;
    }
  }

  return changedPixels / totalPixels >= threshold;
}
