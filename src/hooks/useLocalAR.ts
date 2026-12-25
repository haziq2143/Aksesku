"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  analyzeLocalDetections,
  averageLuminance,
  drawArHudOverlay,
  hasSceneChanged,
  isLowLight,
  loadLocalDetector,
  type ArScanMode,
  type LocalDetectorModel,
  type LocalRadarSummary,
} from "@/lib/localDetector";
import { ObjectTracker } from "@/lib/objectTracker";

export type CameraStatus = "idle" | "starting" | "active" | "error";
export type ModelStatus = "idle" | "loading" | "ready" | "fallback";
export type CameraFacing = "environment" | "user";

type WakeLockHandle = { release: () => Promise<void> };

const EMPTY_SUMMARY: LocalRadarSummary = {
  objects: [],
  status: "SAFE",
  primaryPosition: "center",
  hasApproachingVehicle: false,
  hasAnyVehicle: false,
  nearestObject: null,
};

const MIN_DETECT_INTERVAL_MS = 90;
const MAX_DETECT_INTERVAL_MS = 450;

function isMobileUserAgent(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

/**
 * Hook AR Lokal (Kamera + COCO-SSD + Object Tracker + Scene Change Detector).
 *
 * Optimasi utama:
 * - Model dimuat & dipanaskan lebih awal (preload) sebelum kamera menyala.
 * - Interval inferensi ADAPTIF mengikuti kecepatan perangkat (tidak menumpuk di HP lambat).
 * - ObjectTracker: kotak AR stabil, deteksi palsu 1-frame disaring, "mendekat" per-objek.
 * - Screen Wake Lock: layar HP tidak mati saat memindai.
 * - Loop dijeda otomatis saat tab disembunyikan (hemat baterai).
 * - Senter (torch), balik kamera depan/belakang, dan deteksi pencahayaan gelap.
 * Semua resource (rAF, stream, wake lock, interval) dibersihkan saat unmount.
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
  const trackerRef = useRef<ObjectTracker | null>(null);
  const prevSceneCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const currSceneCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lightCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const detectInFlightRef = useRef(false);
  const lastDetectTsRef = useRef(0);
  const inferenceEmaRef = useRef(120);
  const fpsCounterRef = useRef({ frames: 0, since: 0 });
  const wakeLockRef = useRef<WakeLockHandle | null>(null);
  const facingRef = useRef<CameraFacing>("environment");
  const lowLightRef = useRef(false);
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
  const [facing, setFacing] = useState<CameraFacing>("environment");
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [lowLight, setLowLight] = useState(false);
  const [detectFps, setDetectFps] = useState(0);

  const getTracker = useCallback((): ObjectTracker => {
    if (!trackerRef.current) {
      trackerRef.current = new ObjectTracker();
    }
    return trackerRef.current;
  }, []);

  useEffect(() => {
    modeRef.current = mode;
    trackerRef.current?.reset();
  }, [mode]);

  useEffect(() => {
    onLocalSummaryRef.current = onLocalSummary;
  }, [onLocalSummary]);

  const acquireWakeLock = useCallback(async () => {
    try {
      const wakeLock = (
        navigator as unknown as {
          wakeLock?: { request: (type: "screen") => Promise<WakeLockHandle> };
        }
      ).wakeLock;
      if (!wakeLock || document.visibilityState !== "visible") return;
      if (wakeLockRef.current) return;
      wakeLockRef.current = await wakeLock.request("screen");
    } catch {
      // Perangkat/browser tidak mengizinkan wake lock — abaikan
    }
  }, []);

  const releaseWakeLock = useCallback(() => {
    const handle = wakeLockRef.current;
    wakeLockRef.current = null;
    if (handle) {
      void handle.release().catch(() => undefined);
    }
  }, []);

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
    releaseWakeLock();
    trackerRef.current?.reset();
    lowLightRef.current = false;
    setTorchOn(false);
    setTorchSupported(false);
    setLowLight(false);
    setDetectFps(0);
    setCameraStatus("idle");
  }, [releaseWakeLock]);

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

  // Preload + warm-up model lebih awal (sebelum kamera menyala) agar "Mulai Pindai" terasa instan
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void ensureModelLoaded();
    }, 700);
    return () => window.clearTimeout(timer);
  }, [ensureModelLoaded]);

  const startDetectionLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
    }
    fpsCounterRef.current = { frames: 0, since: performance.now() };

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

        // Interval ADAPTIF: ikuti waktu inferensi perangkat (cepat di laptop, hemat di HP)
        const interval = Math.min(
          MAX_DETECT_INTERVAL_MS,
          Math.max(MIN_DETECT_INTERVAL_MS, inferenceEmaRef.current * 1.15)
        );

        if (
          modelRef.current &&
          !detectInFlightRef.current &&
          now - lastDetectTsRef.current >= interval
        ) {
          detectInFlightRef.current = true;
          lastDetectTsRef.current = now;
          const activeMode = modeRef.current;
          const vw = video.videoWidth;
          const vh = video.videoHeight;
          const startedAt = performance.now();

          void modelRef.current
            .detect(video, 10, 0.4)
            .then((detections) => {
              const finishedAt = performance.now();
              inferenceEmaRef.current =
                inferenceEmaRef.current * 0.7 + (finishedAt - startedAt) * 0.3;

              const tracked = getTracker().update(detections, Date.now());
              const { summary } = analyzeLocalDetections({
                detections: tracked,
                frameWidth: vw,
                frameHeight: vh,
                mode: activeMode,
              });

              const ctx = overlay.getContext("2d");
              if (ctx) {
                drawArHudOverlay(ctx, vw, vh, summary.objects, activeMode);
              }

              if (summary.hasAnyVehicle) {
                setLastVehicleSeenAt(Date.now());
              }
              setRadarSummary(summary);
              onLocalSummaryRef.current?.(summary);

              const counter = fpsCounterRef.current;
              counter.frames += 1;
              if (finishedAt - counter.since >= 1000) {
                setDetectFps(
                  Math.round((counter.frames * 1000) / (finishedAt - counter.since))
                );
                counter.frames = 0;
                counter.since = finishedAt;
              }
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
  }, [getTracker]);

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

    const mobile = isMobileUserAgent();
    const width = mobile ? 640 : 960;
    const height = mobile ? 480 : 720;
    const wantedFacing = facingRef.current;

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: wantedFacing },
            width: { ideal: width },
            height: { ideal: height },
            frameRate: { ideal: 24, max: 30 },
          },
          audio: false,
        });
      } catch {
        // Fallback ke webcam laptop / kamera apa pun yang tersedia
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: width }, height: { ideal: height } },
          audio: false,
        });
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      // Cek dukungan senter (torch) pada kamera aktif
      try {
        const videoTrack = stream.getVideoTracks()[0];
        const caps = videoTrack?.getCapabilities?.() as
          | (MediaTrackCapabilities & { torch?: boolean })
          | undefined;
        setTorchSupported(Boolean(caps?.torch));
      } catch {
        setTorchSupported(false);
      }

      setCameraStatus("active");
      setLastVehicleSeenAt(null);
      getTracker().reset();
      void ensureModelLoaded();
      startDetectionLoop();
      void acquireWakeLock();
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
  }, [
    acquireWakeLock,
    ensureModelLoaded,
    getTracker,
    startDetectionLoop,
    stopCamera,
  ]);

  /** Balik kamera belakang <-> depan (berguna di HP & laptop dengan banyak kamera). */
  const switchCamera = useCallback(async () => {
    const next: CameraFacing =
      facingRef.current === "environment" ? "user" : "environment";
    facingRef.current = next;
    setFacing(next);
    return startCamera();
  }, [startCamera]);

  /** Nyalakan/matikan senter bila didukung kamera (umumnya kamera belakang HP Android). */
  const toggleTorch = useCallback(async (): Promise<boolean> => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return false;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as unknown as MediaTrackConstraintSet],
      });
      setTorchOn(next);
      return true;
    } catch {
      setTorchSupported(false);
      setTorchOn(false);
      return false;
    }
  }, [torchOn]);

  // Pantau pencahayaan tiap 1,5 detik (kanvas 32x24 super ringan) -> deteksi terlalu gelap
  useEffect(() => {
    if (cameraStatus !== "active") return;
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0) return;
      if (!lightCanvasRef.current) {
        const c = document.createElement("canvas");
        c.width = 32;
        c.height = 24;
        lightCanvasRef.current = c;
      }
      const ctx = lightCanvasRef.current.getContext("2d", {
        willReadFrequently: true,
      });
      if (!ctx) return;
      try {
        ctx.drawImage(video, 0, 0, 32, 24);
        const avg = averageLuminance(ctx.getImageData(0, 0, 32, 24).data);
        const next = isLowLight(avg, lowLightRef.current);
        if (next !== lowLightRef.current) {
          lowLightRef.current = next;
          setLowLight(next);
        }
      } catch {
        // Abaikan frame yang gagal dibaca
      }
    }, 1500);
    return () => window.clearInterval(timer);
  }, [cameraStatus]);

  // Jeda loop deteksi saat tab disembunyikan (hemat baterai) & lanjutkan + ambil wake lock lagi saat kembali
  useEffect(() => {
    if (cameraStatus !== "active") return;
    function onVisibilityChange() {
      if (document.hidden) {
        if (rafIdRef.current !== null) {
          window.cancelAnimationFrame(rafIdRef.current);
          rafIdRef.current = null;
        }
        wakeLockRef.current = null;
      } else {
        void acquireWakeLock();
        if (rafIdRef.current === null) {
          startDetectionLoop();
        }
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [acquireWakeLock, cameraStatus, startDetectionLoop]);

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
   * Snapshot terkompresi (max 640px JPEG q0.72) -> lebih cepat diunggah & dianalisis Gemini.
   */
  const captureFrameBase64 = useCallback((): string | null => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0) return null;

    const maxDim = 640;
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
    return canvas.toDataURL("image/jpeg", 0.72);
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

      const detections = await model.detect(imgEl, 10, 0.4);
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

  // Bersihkan seluruh resource kamera, rAF, & wake lock saat unmount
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
    facing,
    torchSupported,
    torchOn,
    lowLight,
    detectFps,
    startCamera,
    stopCamera,
    switchCamera,
    toggleTorch,
    checkSceneChanged,
    captureFrameBase64,
    runLocalDetectionOnImage,
  };
}
