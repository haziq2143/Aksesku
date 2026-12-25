/**
 * Multi-Object Tracker ringan (IoU matching + EMA smoothing) untuk AR Scanner.
 *
 * Manfaat dibanding memakai hasil COCO-SSD mentah per-frame:
 * - Bounding box tidak bergetar (smoothing) sehingga HUD terasa stabil.
 * - Deteksi palsu 1-frame disaring (butuh >= minHits, kecuali skor sangat tinggi).
 * - "Mendekat" dihitung per-objek dari pertumbuhan luas kotak dalam jendela waktu,
 *   bukan sekadar per kelas+posisi, sehingga jauh lebih akurat.
 */

import type { RawDetection } from "./localDetector";

type Bbox = [number, number, number, number]; // [x, y, width, height]

export type TrackedDetection = RawDetection & {
  trackId: string;
  hits: number;
  approaching: boolean;
};

type Track = {
  id: string;
  cls: string;
  bbox: Bbox;
  score: number;
  hits: number;
  lastSeen: number;
  areaHistory: Array<{ t: number; area: number }>;
  approachingUntil: number;
};

export type ObjectTrackerOptions = {
  /** IoU minimum agar deteksi dianggap objek yang sama dengan track lama. */
  iouThreshold?: number;
  /** Jumlah deteksi berturut-turut sebelum track dianggap terkonfirmasi. */
  minHits?: number;
  /** Skor deteksi yang langsung dikonfirmasi tanpa menunggu minHits. */
  instantConfirmScore?: number;
  /** Track dihapus bila tidak terlihat lebih lama dari ini (ms). */
  maxMissedMs?: number;
  /** Koefisien EMA (0..1); makin besar makin responsif, makin kecil makin halus. */
  smoothing?: number;
  /** Rasio pertumbuhan luas yang dianggap "mendekat". */
  approachGrowth?: number;
  /** Jendela waktu pembanding pertumbuhan luas (ms). */
  approachWindowMs?: number;
  /** Rentang waktu minimum antara sampel terlama dan terbaru (ms). */
  approachMinSpanMs?: number;
  /** Status "mendekat" dipertahankan selama ini setelah terdeteksi (ms). */
  approachHoldMs?: number;
};

const DEFAULT_OPTIONS: Required<ObjectTrackerOptions> = {
  iouThreshold: 0.25,
  minHits: 2,
  instantConfirmScore: 0.75,
  maxMissedMs: 800,
  smoothing: 0.6,
  approachGrowth: 1.15,
  approachWindowMs: 1400,
  approachMinSpanMs: 350,
  approachHoldMs: 1500,
};

export function bboxIoU(a: Bbox, b: Bbox): number {
  const ax2 = a[0] + a[2];
  const ay2 = a[1] + a[3];
  const bx2 = b[0] + b[2];
  const by2 = b[1] + b[3];
  const ix = Math.max(0, Math.min(ax2, bx2) - Math.max(a[0], b[0]));
  const iy = Math.max(0, Math.min(ay2, by2) - Math.max(a[1], b[1]));
  const inter = ix * iy;
  const union = a[2] * a[3] + b[2] * b[3] - inter;
  return union <= 0 ? 0 : inter / union;
}

function lerp(from: number, to: number, alpha: number): number {
  return from + (to - from) * alpha;
}

export class ObjectTracker {
  private tracks: Track[] = [];
  private seq = 1;
  private readonly opts: Required<ObjectTrackerOptions>;

  constructor(options: ObjectTrackerOptions = {}) {
    this.opts = { ...DEFAULT_OPTIONS, ...options };
  }

  reset(): void {
    this.tracks = [];
  }

  /**
   * Memperbarui track dengan hasil deteksi frame terbaru dan mengembalikan
   * deteksi yang sudah dihaluskan + terkonfirmasi (siap digambar & dianalisis).
   */
  update(
    detections: readonly RawDetection[],
    now: number
  ): TrackedDetection[] {
    const {
      iouThreshold,
      minHits,
      instantConfirmScore,
      maxMissedMs,
      smoothing,
      approachGrowth,
      approachWindowMs,
      approachMinSpanMs,
      approachHoldMs,
    } = this.opts;

    // 0) Buang track kedaluwarsa SEBELUM pencocokan agar objek lama tidak "hidup lagi" setelah menghilang lama
    this.tracks = this.tracks.filter((t) => now - t.lastSeen <= maxMissedMs);

    // 1) Pasangkan deteksi <-> track (kelas sama, IoU tertinggi lebih dulu / greedy)
    const pairs: Array<{ di: number; ti: number; iou: number }> = [];
    detections.forEach((det, di) => {
      const cls = det.class.toLowerCase();
      this.tracks.forEach((track, ti) => {
        if (track.cls !== cls) return;
        const iou = bboxIoU(track.bbox, det.bbox);
        if (iou >= iouThreshold) pairs.push({ di, ti, iou });
      });
    });
    pairs.sort((a, b) => b.iou - a.iou);

    const usedDetections = new Set<number>();
    const usedTracks = new Set<number>();
    const matched = new Map<number, Track>();
    for (const pair of pairs) {
      if (usedDetections.has(pair.di) || usedTracks.has(pair.ti)) continue;
      usedDetections.add(pair.di);
      usedTracks.add(pair.ti);
      matched.set(pair.di, this.tracks[pair.ti]);
    }

    // 2) Perbarui track yang cocok, buat track baru untuk sisanya
    const output: TrackedDetection[] = [];
    detections.forEach((det, di) => {
      const cls = det.class.toLowerCase();
      let track = matched.get(di);

      if (track) {
        track.bbox = [
          lerp(track.bbox[0], det.bbox[0], smoothing),
          lerp(track.bbox[1], det.bbox[1], smoothing),
          lerp(track.bbox[2], det.bbox[2], smoothing),
          lerp(track.bbox[3], det.bbox[3], smoothing),
        ];
        track.score = lerp(track.score, det.score, smoothing);
        track.hits += 1;
        track.lastSeen = now;
      } else {
        track = {
          id: `t${this.seq++}`,
          cls,
          bbox: [det.bbox[0], det.bbox[1], det.bbox[2], det.bbox[3]],
          score: det.score,
          hits: 1,
          lastSeen: now,
          areaHistory: [],
          approachingUntil: 0,
        };
        this.tracks.push(track);
      }

      // 3) Riwayat luas -> deteksi "mendekat" per objek
      const area = track.bbox[2] * track.bbox[3];
      track.areaHistory.push({ t: now, area });
      while (
        track.areaHistory.length > 0 &&
        now - track.areaHistory[0].t > approachWindowMs
      ) {
        track.areaHistory.shift();
      }
      if (track.areaHistory.length >= 2) {
        const oldest = track.areaHistory[0];
        if (
          now - oldest.t >= approachMinSpanMs &&
          oldest.area > 0 &&
          area / oldest.area >= approachGrowth
        ) {
          track.approachingUntil = now + approachHoldMs;
        }
      }

      const confirmed = track.hits >= minHits || det.score >= instantConfirmScore;
      if (confirmed) {
        output.push({
          class: det.class,
          score: track.score,
          bbox: [track.bbox[0], track.bbox[1], track.bbox[2], track.bbox[3]],
          trackId: track.id,
          hits: track.hits,
          approaching: now < track.approachingUntil,
        });
      }
    });

    // 4) Buang track yang sudah hilang terlalu lama
    this.tracks = this.tracks.filter((t) => now - t.lastSeen <= maxMissedMs);

    return output;
  }
}
