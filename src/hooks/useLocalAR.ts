"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  analyzeLocalDetections,
  drawArHudOverlay,
  hasSceneChanged,
  loadLocalDetector,
  type ArScanMode,
  type LocalDetectorModel,
  type LocalRadarSummary,
} from "@/lib/localDetector";

export type CameraStatus = "idle" | "starting" | "active" | "error";
export type ModelStatus = "idle" | "loading" | "ready" | "fallback";

const EMPTY_SUMMARY: LocalRadarSummary = {
  objects: [],
  status: "SAFE",
  primaryPosition: "center",
  hasApproachingVehicle: false,
  hasAnyVehicle: false,
  nearestObject: null,
};

/**
 * Hook AR Lokal (Kamera + COCO-SSD 30fps HUD + Scene Change Detector).
 * Membersihkan requestAnimationFrame dan MediaStream secara ketat saat unmount.
 */
export function useLocalAR(options: {
  mode: ArScanMode;
  onLocalSummary?: (summary: LocalRadarSummary) => void;
}) {
  const { mode, onLocalSummary } = options;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const modelRef = useRef<LocalDetectorModel | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const prevVehicleAreasRef = useRef<Map<string, number>>(new Map());
  const prevSceneCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const currSceneCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const detectInFlightRef = useRef(false);
  const lastDetectTsRef = useRef(0);
  const modeRef = useRef<ArScanMode>(mode);
  const onLocalSummaryRef = useRef(onLocalSummary);

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>("idle");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [modelStatus, setModelStatus] = useState<ModelStatus>("idle");
  const [radarSummary, setRadarSummary] =
    useState<LocalRadarSummary>(EMPTY_SUMMARY);
  const [lastVehicleSeenAt, setLastVehicleSeenAt] = useState<number | null>(
    null
  );

  useEffect(() => {
    modeRef.current = mode;
    prevVehicleAreasRef.current = new Map();
  }, [mode]);

  useEffect(() => {
    onLocalSummaryRef.current = onLocalSummary;
  }, [onLocalSummary]);

  const stopCamera = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    const overlay = overlayCanvasRef.current;
    if (overlay) {
      const ctx = overlay.getContext("2d");
      ctx?.clearRect(0, 0, overlay.width, overlay.height);
    }
    setCameraStatus("idle");
  }, []);

  const ensureModelLoaded = useCallback(async () => {
    if (modelRef.current) return modelRef.current;
    setModelStatus("loading");
    const loaded = await loadLocalDetector();
    if (loaded) {
      modelRef.current = loaded;
      setModelStatus("ready");
      return loaded;
    }
    setModelStatus("fallback");
    return null;
  }, []);

  const startDetectionLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
    }

    const tick = (now: number) => {
      const video = videoRef.current;
      const overlay = overlayCanvasRef.current;

      if (
        video &&
        overlay &&
        video.readyState >= 2 &&
        video.videoWidth > 0 &&
        video.videoHeight > 0
      ) {
        if (
          overlay.width !== video.videoWidth ||
          overlay.height !== video.videoHeight
        ) {
          overlay.width = video.videoWidth;
          overlay.height = video.videoHeight;
        }

        // Jalankan inferensi COCO-SSD setiap ~140ms (ringan di HP, HUD tetap responsif)
        if (
          modelRef.current &&
          !detectInFlightRef.current &&
          now - lastDetectTsRef.current >= 140
        ) {
          detectInFlightRef.current = true;
          lastDetectTsRef.current = now;
          const activeMode = modeRef.current;
          const vw = video.videoWidth;
          const vh = video.videoHeight;

          void modelRef.current
            .detect(video, 8, 0.42)
            .then((detections) => {
              const { summary, nextVehicleAreas } = analyzeLocalDetections({
                detections,
                frameWidth: vw,
                frameHeight: vh,
                mode: activeMode,
                prevVehicleAreas: prevVehicleAreasRef.current,
              });
              prevVehicleAreasRef.current = nextVehicleAreas;

              const ctx = overlay.getContext("2d");
              if (ctx) {
                drawArHudOverlay(ctx, vw, vh, summary.objects, activeMode);
              }

              if (summary.hasAnyVehicle) {
                setLastVehicleSeenAt(Date.now());
              }
              setRadarSummary(summary);
              onLocalSummaryRef.current?.(summary);
            })
            .catch(() => {
              // Abaikan error frame tunggal
            })
            .finally(() => {
              detectInFlightRef.current = false;
            });
        }
      }

      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, []);

  const startCamera = useCallback(async () => {
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setCameraStatus("error");
      setCameraError(
        "Browser memblokir kamera di alamat HTTP non-localhost. Buka lewat http://localhost:3000 atau HTTPS."
      );
      return false;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraStatus("error");
      setCameraError(
        "Browser ini tidak mendukung akses kamera. Gunakan tombol Unggah Gambar Uji di pojok kanan atas."
      );
      return false;
    }

    stopCamera();
    setCameraStatus("starting");
    setCameraError(null);

    try {
      let stream: MediaStream;
      try {
        // Prioritaskan kamera belakang HP
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 960 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch {
        // Fallback ke webcam laptop/kamera depan
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 960 }, height: { ideal: 720 } },
          audio: false,
        });
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setCameraStatus("active");
      setLastVehicleSeenAt(null);
      void ensureModelLoaded();
      startDetectionLoop();
      return true;
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      setCameraStatus("error");
      if (name === "NotAllowedError" || name === "SecurityError") {
        setCameraError(
          "Izin kamera ditolak browser. Klik ikon pengaturan/gembok di address bar → izinkan Kamera, lalu muat ulang (atau restart npm run dev)."
        );
      } else if (name === "NotReadableError" || name === "AbortError") {
        setCameraError(
          "Kamera sedang dipakai tab atau aplikasi lain (mis. Chrome/Zoom). Tutup tab lain lalu coba lagi."
        );
      } else if (name === "NotFoundError") {
        setCameraError(
          "Perangkat kamera tidak ditemukan. Gunakan tombol Unggah Gambar Uji untuk menguji AR Scanner."
        );
      } else {
        setCameraError(
          "Gagal membuka kamera. Pastikan izin kamera aktif atau gunakan tombol Unggah Gambar Uji."
        );
      }
      return false;
    }
  }, [ensureModelLoaded, startDetectionLoop, stopCamera]);

  /**
   * Memeriksa apakah adegan kamera benar-benar berubah (menghemat panggilan Gemini API).
   */
  const checkSceneChanged = useCallback((threshold = 0.08): boolean => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0) return false;

    const w = 48;
    const h = 36;
    if (!currSceneCanvasRef.current) {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      currSceneCanvasRef.current = c;
    }

    const currCanvas = currSceneCanvasRef.current;
    const currCtx = currCanvas.getContext("2d", { willReadFrequently: true });
    if (!currCtx) return true;
    currCtx.drawImage(video, 0, 0, w, h);

    if (!prevSceneCanvasRef.current) {
      const p = document.createElement("canvas");
      p.width = w;
      p.height = h;
      p.getContext("2d")?.drawImage(currCanvas, 0, 0);
      prevSceneCanvasRef.current = p;
      return true;
    }

    const changed = hasSceneChanged(
      prevSceneCanvasRef.current,
      currCanvas,
      threshold
    );
    if (changed) {
      prevSceneCanvasRef.current.getContext("2d")?.drawImage(currCanvas, 0, 0);
    }
    return changed;
  }, []);

  /**
   * Mengambil snapshot terkompresi (max 768px JPEG) dari video aktif untuk dikirim ke /api/ar-scan.
   */
  const captureFrameBase64 = useCallback((): string | null => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0) return null;

    const maxDim = 768;
    const scale = Math.min(
      1,
      maxDim / Math.max(video.videoWidth, video.videoHeight)
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.78);
  }, []);

  /**
   * Menjalankan deteksi lokal COCO-SSD pada gambar uji statis (untuk pengujian desktop).
   */
  const runLocalDetectionOnImage = useCallback(
    async (imgEl: HTMLImageElement): Promise<LocalRadarSummary> => {
      const model = await ensureModelLoaded();
      const overlay = overlayCanvasRef.current;
      const w = imgEl.naturalWidth || imgEl.width || 640;
      const h = imgEl.naturalHeight || imgEl.height || 480;

      if (overlay) {
        overlay.width = w;
        overlay.height = h;
      }

      if (!model) {
        return EMPTY_SUMMARY;
      }

      const detections = await model.detect(imgEl, 8, 0.42);
      const { summary } = analyzeLocalDetections({
        detections,
        frameWidth: w,
        frameHeight: h,
        mode: modeRef.current,
      });

      if (overlay) {
        const ctx = overlay.getContext("2d");
        if (ctx) {
          drawArHudOverlay(ctx, w, h, summary.objects, modeRef.current);
        }
      }

      setRadarSummary(summary);
      return summary;
    },
    [ensureModelLoaded]
  );

  // Bersihkan seluruh resource kamera & rAF saat unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  return {
    videoRef,
    overlayCanvasRef,
    cameraStatus,
    cameraError,
    modelStatus,
    radarSummary,
    lastVehicleSeenAt,
    startCamera,
    stopCamera,
    checkSceneChanged,
    captureFrameBase64,
    runLocalDetectionOnImage,
  };
}
