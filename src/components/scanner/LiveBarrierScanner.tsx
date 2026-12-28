"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ProfileApiCode } from "@/config/scoring";
import { useLocalAR } from "@/hooks/useLocalAR";
import {
  buildLocalHints,
  buildLocalRadarSpeech,
  positionToIndonesian,
  shouldAnnounceRadar,
  type ArAlertStatus,
  type ArPosition,
  type ArScanMode,
  type LocalRadarSummary,
  type RadarAnnounceMemory,
} from "@/lib/localDetector";
import { SpatialVoiceAlertEngine } from "@/lib/voiceAlert";
import { useVoiceGuide } from "@/components/a11y/VoiceGuideProvider";
import { Button, LinkButton, ProfileSwitcher } from "@/components/ui";
import type { ArScanResult } from "@/server/ai/ar-scanner";

type ActiveAlertState = {
  status: ArAlertStatus;
  label: string;
  voiceAlert: string;
  position: ArPosition;
  barrierType: string;
  confidence: number;
  source: "ai" | "local";
  updatedAt: number;
};

const INITIAL_ALERT: ActiveAlertState = {
  status: "SAFE",
  label: "Siap memindai",
  voiceAlert:
    "Tekan mulai pindai untuk menyalakan kamera, atau unggah gambar uji untuk mencoba langsung di desktop.",
  position: "center",
  barrierType: "none",
  confidence: 1,
  source: "local",
  updatedAt: 0,
};

const STATUS_STYLE: Record<
  ArAlertStatus,
  {
    card: string;
    badge: string;
    icon: string;
    statusLabel: string;
  }
> = {
  SAFE: {
    card: "border-score-very bg-score-very-tint text-ink",
    badge: "bg-score-very text-white",
    icon: "✓",
    statusLabel: "Aman",
  },
  WARNING: {
    card: "border-score-fair bg-score-fair-tint text-ink",
    badge: "bg-score-fair text-white",
    icon: "!",
    statusLabel: "Waspada",
  },
  DANGER: {
    card: "border-score-limited bg-score-limited-tint text-ink",
    badge: "bg-score-limited text-white",
    icon: "✕",
    statusLabel: "Bahaya",
  },
};

export function LiveBarrierScanner({
  initialProfile = "wheelchair",
  initialMode = "barrier",
}: {
  initialProfile?: ProfileApiCode;
  initialMode?: ArScanMode;
}) {
  const { speak: globalSpeak } = useVoiceGuide();
  const [mode, setMode] = useState<ArScanMode>(initialMode);
  const [profile, setProfile] = useState<ProfileApiCode>(initialProfile);
  const [alertState, setAlertState] = useState<ActiveAlertState>(INITIAL_ALERT);
  const [aiStatus, setAiStatus] = useState<"ready" | "scanning" | "fallback">(
    "ready"
  );
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [audioUnlocked, setAudioUnlocked] = useState(false);

  // Mode Gambar Uji (Desktop testing tanpa webcam)
  const [testImageUrl, setTestImageUrl] = useState<string | null>(null);
  const testImgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Status pelaporan hambatan ke peta AksesKu
  const [reporting, setReporting] = useState(false);
  const [reportFeedback, setReportFeedback] = useState<{
    message: string;
    targetHref?: string;
    targetLabel?: string;
  } | null>(null);

  const voiceEngineRef = useRef<SpatialVoiceAlertEngine | null>(null);
  const aiInFlightRef = useRef(false);
  const modeRef = useRef<ArScanMode>(mode);
  const profileRef = useRef<ProfileApiCode>(profile);
  const lastAiAlertAtRef = useRef<number>(0);
  const aiBackoffUntilRef = useRef<number>(0);
  const lastAiDangerAtRef = useRef<number>(0);
  const latestLocalSummaryRef = useRef<{
    summary: LocalRadarSummary;
    at: number;
  } | null>(null);
  const lastAnnounceRef = useRef<RadarAnnounceMemory | null>(null);
  const lastObjectSeenAtRef = useRef<number>(0);
  const longPressTimerRef = useRef<number | null>(null);
  const lastVideoTapAtRef = useRef<number>(0);
  const longPressTriggeredRef = useRef(false);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearLongPressTimer();
  }, [clearLongPressTimer]);

  useEffect(() => {
    modeRef.current = mode;
    voiceEngineRef.current?.resetCooldowns();
  }, [mode]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const scannerVoiceHandlersRef = useRef<{
    start: () => void;
    scanNow: () => void;
    stop: () => void;
    report: () => void;
    torch: () => void;
    flip: () => void;
  }>({
    start: () => undefined,
    scanNow: () => undefined,
    stop: () => undefined,
    report: () => undefined,
    torch: () => undefined,
    flip: () => undefined,
  });

  // Dengarkan perintah suara "Halo AksesKu" langsung di /scanner (nyalakan kamera, pindai, hentikan, ganti mode, lapor)
  useEffect(() => {
    function onScannerVoice(event: Event) {
      const custom = event as CustomEvent<{
        action?: string;
        mode?: ArScanMode;
      }>;
      const detail = custom.detail;
      if (!detail) return;

      if (detail.mode === "barrier" || detail.mode === "crosswalk") {
        voiceEngineRef.current?.stopSpeech();
        setMode(detail.mode);
        return;
      }
      if (detail.action === "start_scanner") {
        scannerVoiceHandlersRef.current.start();
        return;
      }
      if (detail.action === "scan_now") {
        scannerVoiceHandlersRef.current.scanNow();
        return;
      }
      if (detail.action === "stop_scanner") {
        scannerVoiceHandlersRef.current.stop();
        return;
      }
      if (detail.action === "report_issue") {
        scannerVoiceHandlersRef.current.report();
        return;
      }
      if (detail.action === "toggle_torch") {
        scannerVoiceHandlersRef.current.torch();
        return;
      }
      if (detail.action === "switch_camera") {
        scannerVoiceHandlersRef.current.flip();
      }
    }
    window.addEventListener("aksesku:scanner-voice", onScannerVoice);
    return () =>
      window.removeEventListener("aksesku:scanner-voice", onScannerVoice);
  }, []);

  // Inisialisasi & bersihkan SpatialVoiceAlertEngine saat unmount (zero memory leak)
  // Plus unlock otomatis pada sentuhan pertama di halaman agar kamera yang dinyalakan lewat suara tetap bisa bersuara di HP!
  useEffect(() => {
    const engine = new SpatialVoiceAlertEngine();
    engine.setFallbackSpeaker((text) => globalSpeak(text, { force: true }));
    voiceEngineRef.current = engine;

    const unlockOnFirstGesture = () => {
      engine.unlock();
      setAudioUnlocked(true);
    };
    window.addEventListener("pointerdown", unlockOnFirstGesture, { once: true });
    window.addEventListener("touchstart", unlockOnFirstGesture, { once: true });

    return () => {
      window.removeEventListener("pointerdown", unlockOnFirstGesture);
      window.removeEventListener("touchstart", unlockOnFirstGesture);
      engine.dispose();
      voiceEngineRef.current = null;
    };
  }, [globalSpeak]);

  // Bersihkan ObjectURL gambar uji saat diganti/unmount
  useEffect(() => {
    return () => {
      if (testImageUrl && testImageUrl.startsWith("blob:")) {
        URL.revokeObjectURL(testImageUrl);
      }
    };
  }, [testImageUrl]);

  const handleLocalSummary = useCallback((summary: LocalRadarSummary) => {
    const now = Date.now();
    const activeMode = modeRef.current;
    const activeProfile = profileRef.current;
    const engine = voiceEngineRef.current;
    latestLocalSummaryRef.current = { summary, at: now };

    const composed = buildLocalRadarSpeech(summary, activeMode);
    const nearest = summary.nearestObject;

    // Tidak ada objek relevan -> umumkan "jalur lega" sekali setelah sebelumnya ada peringatan
    if (!composed || !nearest) {
      if (lastAnnounceRef.current && now - lastObjectSeenAtRef.current > 3000) {
        lastAnnounceRef.current = null;
        if (activeMode === "barrier" && now - lastAiAlertAtRef.current > 6000) {
          const clearMsg = "Jalur di depan terlihat lebih lega.";
          setAlertState({
            status: "SAFE",
            label: "Jalur Lebih Lega",
            voiceAlert: clearMsg,
            position: "center",
            barrierType: "none",
            confidence: 0.8,
            source: "local",
            updatedAt: now,
          });
          engine?.triggerAlert({
            topic: "radar-clear",
            text: clearMsg,
            status: "SAFE",
            position: "center",
            profile: activeProfile,
            mode: "barrier",
          });
        }
      }
      return;
    }

    lastObjectSeenAtRef.current = now;

    let status: ArAlertStatus;
    if (activeMode === "crosswalk") {
      // Di mode menyeberang, hanya kendaraan yang relevan (kondisi "kosong" ditangani interval terpisah)
      if (!summary.hasAnyVehicle) return;
      status = summary.status === "DANGER" ? "DANGER" : "WARNING";
    } else if (nearest.isNear) {
      status = nearest.isVehicle ? "DANGER" : "WARNING";
    } else if (
      summary.status === "WARNING" &&
      now - lastAiAlertAtRef.current >= 6000
    ) {
      status = "WARNING";
    } else {
      return;
    }

    // Hindari re-render berulang bila kartu alert sudah menampilkan kondisi yang sama
    setAlertState((prev) =>
      prev.source === "local" &&
      prev.status === status &&
      prev.label === composed.label &&
      prev.voiceAlert === composed.voiceAlert
        ? prev
        : {
            status,
            label: composed.label,
            voiceAlert: composed.voiceAlert,
            position: nearest.position,
            barrierType: nearest.isVehicle ? "vehicle" : "obstacle",
            confidence: nearest.score,
            source: "local",
            updatedAt: now,
          }
    );

    // Ucapkan hanya saat situasi berubah / jauh lebih dekat / sudah lama (tidak mengulang-ulang kalimat sama)
    const shouldSpeak = shouldAnnounceRadar(
      lastAnnounceRef.current,
      {
        topic: composed.topic,
        proximity: composed.proximity,
        status,
      },
      now
    );
    if (!shouldSpeak) return;

    const fired = engine?.triggerAlert({
      topic: composed.topic,
      text: composed.voiceAlert,
      status,
      position: nearest.position,
      profile: activeProfile,
      mode: activeMode,
    });
    if (fired) {
      lastAnnounceRef.current = {
        topic: composed.topic,
        proximity: composed.proximity,
        status,
        at: now,
      };
    }
  }, []);

  const {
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
  } = useLocalAR({
    mode,
    onLocalSummary: handleLocalSummary,
  });

  // Beri tahu GlobalVoiceControl saat kamera AR aktif agar mic pasif di HP memberi Audio Focus penuh ke suara peringatan AR
  useEffect(() => {
    const active = cameraStatus === "active";
    window.dispatchEvent(
      new CustomEvent("aksesku:scanner-camera-active", { detail: { active } })
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent("aksesku:scanner-camera-active", {
          detail: { active: false },
        })
      );
    };
  }, [cameraStatus]);

  // Logika Mode Menyeberang: tidak ada kendaraan >3 detik -> SAFE + pengingat faktual
  useEffect(() => {
    if (mode !== "crosswalk" || cameraStatus !== "active") return;
    const interval = window.setInterval(() => {
      const now = Date.now();
      const noVehicleRecently =
        !radarSummary.hasAnyVehicle &&
        (lastVehicleSeenAt === null || now - lastVehicleSeenAt >= 3000) &&
        // AI Gemini baru saja memperingatkan WARNING/DANGER -> jangan dulu bilang "kosong"
        now - lastAiDangerAtRef.current > 8000;
      if (noVehicleRecently) {
        const safeMsg =
          "Tidak ada kendaraan terdeteksi di depan, tetap pastikan sekitar aman sebelum menyeberang.";
        setAlertState((prev) =>
          prev.status === "SAFE" && prev.label === "Jalur Terlihat Kosong"
            ? prev
            : {
                status: "SAFE",
                label: "Jalur Terlihat Kosong",
                voiceAlert: safeMsg,
                position: "center",
                barrierType: "crosswalk",
                confidence: 0.8,
                source: "local",
                updatedAt: now,
              }
        );
        voiceEngineRef.current?.triggerAlert({
          topic: "crosswalk-clear-3s",
          text: safeMsg,
          status: "SAFE",
          position: "center",
          profile: profileRef.current,
          mode: "crosswalk",
        });
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [cameraStatus, lastVehicleSeenAt, mode, radarSummary.hasAnyVehicle]);

  const captureTestImageBase64 = useCallback((): string | null => {
    const img = testImgRef.current;
    if (!img || !img.complete || img.naturalWidth === 0) return null;
    const maxDim = 768;
    const scale = Math.min(
      1,
      maxDim / Math.max(img.naturalWidth, img.naturalHeight)
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.8);
  }, []);

  const triggerAiScan = useCallback(
    async (options?: { manual?: boolean; imageOverride?: string | null }) => {
      if (aiInFlightRef.current) return;

      const imageBase64 =
        options?.imageOverride ??
        (testImageUrl ? captureTestImageBase64() : captureFrameBase64());
      if (!imageBase64) return;

      aiInFlightRef.current = true;
      setAiStatus("scanning");
      setAiNote(null);

      try {
        const res = await fetch("/api/ar-scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64,
            profile: profileRef.current,
            mode: modeRef.current,
            localHints: buildLocalHints(latestLocalSummaryRef.current?.summary),
          }),
        });
        const json = (await res.json()) as {
          fallback?: boolean;
          reason?: string;
          data?: ArScanResult;
        };

        if (json.fallback || !json.data) {
          setAiStatus("fallback");
          aiBackoffUntilRef.current = Date.now() + 30_000;
          setAiNote(
            json.reason ?? "Mode radar lokal aktif (AI sementara istirahat 30 dtk)."
          );
          return;
        }

        const data = json.data;

        // KESELAMATAN: AI tidak boleh menurunkan peringatan menjadi AMAN bila radar lokal baru saja
        // melihat bahaya nyata (kendaraan mendekat / objek berbahaya sangat dekat).
        const localSnap = latestLocalSummaryRef.current;
        const localSawDanger =
          localSnap !== null &&
          Date.now() - localSnap.at < 2500 &&
          (localSnap.summary.hasApproachingVehicle ||
            localSnap.summary.status === "DANGER");
        if (data.status !== "SAFE") {
          lastAiDangerAtRef.current = Date.now();
        }
        if (data.status === "SAFE" && localSawDanger) {
          setAiStatus("ready");
          setAiNote(
            "Radar lokal masih melihat potensi bahaya, hasil AI 'aman' diabaikan demi keselamatan."
          );
          return;
        }

        lastAiAlertAtRef.current = Date.now();
        setAiStatus("ready");
        setAlertState({
          status: data.status,
          label: data.label,
          voiceAlert: data.voiceAlert,
          position: data.position,
          barrierType: data.barrierType,
          confidence: data.confidence,
          source: "ai",
          updatedAt: Date.now(),
        });

        voiceEngineRef.current?.triggerAlert({
          topic: `ai-${modeRef.current}-${data.barrierType}-${data.position}`,
          text: data.voiceAlert,
          status: data.status,
          position: data.position,
          profile: profileRef.current,
          mode: modeRef.current,
          force: options?.manual,
        });
      } catch {
        setAiStatus("fallback");
        setAiNote("Gangguan jaringan. Radar lokal tetap aktif.");
      } finally {
        aiInFlightRef.current = false;
      }
    },
    [captureFrameBase64, captureTestImageBase64, testImageUrl]
  );

  // Polling otomatis AI Gemini setiap 12 detik HANYA jika adegan benar-benar berpindah (hemat kuota Free Tier)
  useEffect(() => {
    if (cameraStatus !== "active" || testImageUrl) return;
    const timer = window.setInterval(() => {
      if (aiInFlightRef.current) return;
      if (Date.now() < aiBackoffUntilRef.current) return;
      if (!checkSceneChanged(0.18)) return;
      void triggerAiScan({ manual: false });
    }, 12_000);
    return () => window.clearInterval(timer);
  }, [cameraStatus, checkSceneChanged, testImageUrl, triggerAiScan]);

  const handleStartScan = useCallback(async () => {
    voiceEngineRef.current?.unlock();
    setAudioUnlocked(true);
    setTestImageUrl(null);
    setReportFeedback(null);

    const started = await startCamera();
    if (started) {
      const modeLabel =
        modeRef.current === "crosswalk"
          ? "Mode menyeberang aktif. Arahkan kamera ke jalan dan tetap waspada. Ketuk dua kali atau tahan layar kamera satu detik untuk menutup kamera."
          : "Pindai hambatan aktif. Arahkan kamera ke jalur di depan Anda. Ketuk dua kali atau tahan layar kamera satu detik untuk menutup kamera.";
      voiceEngineRef.current?.triggerAlert({
        topic: "scanner-start",
        text: modeLabel,
        status: "SAFE",
        position: "center",
        profile: profileRef.current,
        mode: modeRef.current,
        force: true,
      });
    }
  }, [startCamera]);

  const stopCameraWithFeedback = useCallback(
    (source: "gesture" | "button" = "button") => {
      clearLongPressTimer();
      stopCamera();
      setTestImageUrl(null);
      voiceEngineRef.current?.stopSpeech();
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(source === "gesture" ? [80, 40, 80] : 50);
      }
      globalSpeak("Kamera dihentikan. Halo AksesKu kembali aktif.", {
        force: true,
      });
    },
    [clearLongPressTimer, globalSpeak, stopCamera]
  );

  const handleUploadTestImage = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      voiceEngineRef.current?.unlock();
      setAudioUnlocked(true);
      stopCamera();
      setReportFeedback(null);

      const url = URL.createObjectURL(file);
      setTestImageUrl(url);
      e.target.value = "";
    },
    [stopCamera]
  );

  const handleTestImageLoaded = useCallback(async () => {
    const img = testImgRef.current;
    if (!img) return;
    await runLocalDetectionOnImage(img);
    const b64 = captureTestImageBase64();
    if (b64) {
      await triggerAiScan({ manual: true, imageOverride: b64 });
    }
  }, [captureTestImageBase64, runLocalDetectionOnImage, triggerAiScan]);

  const handleReportBarrierToMap = useCallback(async () => {
    setReporting(true);
    setReportFeedback(null);

    const getCoords = (): Promise<{ lat: number; lng: number } | null> =>
      new Promise((resolve) => {
        if (typeof navigator === "undefined" || !navigator.geolocation) {
          resolve(null);
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (pos) =>
            resolve({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            }),
          () => resolve(null),
          { enableHighAccuracy: true, timeout: 6000 }
        );
      });

    try {
      const coords = await getCoords();
      const snapshot = testImageUrl
        ? captureTestImageBase64()
        : captureFrameBase64();

      try {
        window.sessionStorage.setItem(
          "aksesku_ar_last_report",
          JSON.stringify({
            label: alertState.label,
            voiceAlert: alertState.voiceAlert,
            barrierType: alertState.barrierType,
            lat: coords?.lat ?? null,
            lng: coords?.lng ?? null,
            hasSnapshot: Boolean(snapshot),
            capturedAt: new Date().toISOString(),
          })
        );
      } catch {
        // Abaikan batas storage
      }

      if (coords) {
        const pad = 0.004;
        const bbox = `${(coords.lng - pad).toFixed(5)},${(coords.lat - pad).toFixed(5)},${(coords.lng + pad).toFixed(5)},${(coords.lat + pad).toFixed(5)}`;
        const res = await fetch(
          `/api/places?profile=${profile}&bbox=${bbox}&limit=3&pageSize=3`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const json = (await res.json()) as {
            list?: Array<{ id: string; name: string }>;
          };
          const nearest = json.list?.[0];
          if (nearest) {
            setReportFeedback({
              message: `GPS (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}) dan temuan "${alertState.label}" siap dilaporkan pada: ${nearest.name}.`,
              targetHref: `/places/${nearest.id}?profile=${profile}#heading-active-issues`,
              targetLabel: `Laporkan di ${nearest.name}`,
            });
            return;
          }
        }
        setReportFeedback({
          message: `GPS (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}) dan snapshot "${alertState.label}" terekam. Ajukan titik hambatan baru ke peta AksesKu.`,
          targetHref: `/places/new?lat=${coords.lat.toFixed(6)}&lng=${coords.lng.toFixed(6)}`,
          targetLabel: "Buka formulir peta",
        });
      } else {
        setReportFeedback({
          message: `Hasil pindai "${alertState.label}" siap dikirim. Pilih lokasi di peta AksesKu untuk menyelesaikan laporan.`,
          targetHref: "/places/new",
          targetLabel: "Laporkan di peta",
        });
      }
    } catch {
      setReportFeedback({
        message:
          "Gagal mengambil GPS. Kamu tetap bisa melapor langsung lewat halaman peta.",
        targetHref: "/places/new",
        targetLabel: "Buka halaman laporan",
      });
    } finally {
      setReporting(false);
    }
  }, [
    alertState.barrierType,
    alertState.label,
    alertState.voiceAlert,
    captureFrameBase64,
    captureTestImageBase64,
    profile,
    testImageUrl,
  ]);

  useEffect(() => {
    scannerVoiceHandlersRef.current = {
      start: () => {
        void handleStartScan();
      },
      scanNow: () => {
        if (!audioUnlocked) {
          voiceEngineRef.current?.unlock();
          setAudioUnlocked(true);
        }
        void triggerAiScan({ manual: true });
      },
      stop: () => {
        stopCamera();
        setTestImageUrl(null);
        voiceEngineRef.current?.stopSpeech();
      },
      report: () => {
        void handleReportBarrierToMap();
      },
      torch: () => {
        void toggleTorch();
      },
      flip: () => {
        void switchCamera();
      },
    };
  }, [
    audioUnlocked,
    handleReportBarrierToMap,
    handleStartScan,
    stopCamera,
    switchCamera,
    toggleTorch,
    triggerAiScan,
  ]);

  // Peringatan pencahayaan gelap (sekali per kejadian) agar pengguna menyalakan senter / pindah ke tempat lebih terang
  useEffect(() => {
    if (!lowLight || cameraStatus !== "active") return;
    const text = torchSupported
      ? "Pencahayaan terlalu gelap, hasil pindai kurang akurat. Ucapkan nyalakan senter."
      : "Pencahayaan terlalu gelap, hasil pindai kurang akurat. Cari tempat yang lebih terang.";
    voiceEngineRef.current?.triggerAlert({
      topic: "low-light",
      text,
      status: "WARNING",
      position: "center",
      profile: profileRef.current,
      mode: modeRef.current,
    });
  }, [cameraStatus, lowLight, torchSupported]);

  const style = STATUS_STYLE[alertState.status];
  const isDeafVisualPulse =
    profile === "deaf" && alertState.status !== "SAFE";
  const isDangerPulse = alertState.status === "DANGER";
  const isLiveOrImage = cameraStatus === "active" || Boolean(testImageUrl);

  return (
    <div
      className={`flex min-h-[calc(100dvh-var(--header-height-mobile))] w-full flex-col bg-canvas text-ink lg:min-h-[calc(100dvh-var(--header-height-desktop))] ${
        isDangerPulse
          ? "ring-4 ring-inset ring-score-limited"
          : isDeafVisualPulse
            ? "ring-4 ring-inset ring-focus"
            : ""
      }`}
    >
      {/* Bar kontrol atas */}
      <div className="border-b border-line bg-surface px-3 py-3 sm:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
            <div
              role="group"
              aria-label="Mode pemindaian AR"
              className="grid w-full grid-cols-2 gap-1 rounded-card border border-line bg-canvas p-1 sm:w-auto"
            >
              <button
                type="button"
                aria-pressed={mode === "barrier"}
                onClick={() => setMode("barrier")}
                className={`min-h-11 rounded-control px-3.5 text-sm font-bold transition-colors ${
                  mode === "barrier"
                    ? "bg-primary text-white"
                    : "text-ink-muted hover:bg-surface hover:text-ink"
                }`}
              >
                Pindai hambatan
              </button>
              <button
                type="button"
                aria-pressed={mode === "crosswalk"}
                onClick={() => setMode("crosswalk")}
                className={`min-h-11 rounded-control px-3.5 text-sm font-bold transition-colors ${
                  mode === "crosswalk"
                    ? "bg-primary text-white"
                    : "text-ink-muted hover:bg-surface hover:text-ink"
                }`}
              >
                Bantu menyeberang
              </button>
            </div>

            <div className="w-full sm:w-auto sm:min-w-[340px]">
              <ProfileSwitcher
                value={profile}
                onChange={setProfile}
                compact
                showHeading={false}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 lg:justify-end">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-ink">
              <span className="inline-flex items-center gap-1.5 rounded-card border border-line bg-canvas px-2.5 py-1.5">
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-pill ${
                    modelStatus === "ready"
                      ? "bg-score-very"
                      : modelStatus === "loading"
                        ? "bg-score-fair"
                        : modelStatus === "fallback"
                          ? "bg-score-limited"
                          : "bg-ink-muted"
                  }`}
                />
                <span>
                  {modelStatus === "ready"
                    ? "Radar lokal aktif"
                    : modelStatus === "loading"
                      ? "Memuat radar…"
                      : modelStatus === "fallback"
                        ? "Radar cadangan"
                        : "Radar siaga"}
                </span>
              </span>

              <span className="inline-flex items-center gap-1.5 rounded-card border border-line bg-canvas px-2.5 py-1.5">
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-pill ${
                    aiStatus === "scanning"
                      ? "bg-primary"
                      : aiStatus === "fallback"
                        ? "bg-score-fair"
                        : "bg-score-very"
                  }`}
                />
                <span>
                  {aiStatus === "scanning"
                    ? "AI menganalisis…"
                    : aiStatus === "fallback"
                      ? "Mode lokal"
                      : "AI siap"}
                </span>
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadTestImage}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-control border border-line-strong bg-surface px-3.5 text-sm font-bold text-ink hover:border-primary hover:bg-primary-tint hover:text-primary"
            >
              Unggah gambar uji
            </button>
          </div>
        </div>
      </div>

      {/* Catatan keselamatan */}
      <div
        role="note"
        className={`border-b px-4 py-2 text-center text-xs font-bold ${
          mode === "crosswalk"
            ? "border-score-fair bg-score-fair-tint text-ink"
            : "border-line bg-primary-tint text-primary"
        }`}
      >
        Alat bantu situasi. Bukan pengganti kewaspadaan atau panduan lalu lintas
        resmi.
      </div>

      {/* Area kerja utama */}
      <div className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-4 p-3 pb-24 sm:p-5 lg:grid-cols-[1fr_390px] lg:pb-6">
        {/* Kolom kiri: kamera AR / gambar uji */}
        <section
          aria-label="Tampilan kamera AR"
          className="relative flex min-h-[340px] flex-col overflow-hidden rounded-card border border-line bg-ink sm:min-h-[460px] lg:min-h-[560px]"
        >
          <video
            ref={videoRef}
            width={1280}
            height={720}
            playsInline
            muted
            onPointerDown={() => {
              if (cameraStatus !== "active" || testImageUrl) return;
              longPressTriggeredRef.current = false;
              clearLongPressTimer();
              longPressTimerRef.current = window.setTimeout(() => {
                longPressTriggeredRef.current = true;
                stopCameraWithFeedback("gesture");
              }, 900);
            }}
            onPointerUp={() => {
              clearLongPressTimer();
              if (longPressTriggeredRef.current || cameraStatus !== "active" || testImageUrl) {
                longPressTriggeredRef.current = false;
                return;
              }
              const now = Date.now();
              if (now - lastVideoTapAtRef.current < 350) {
                lastVideoTapAtRef.current = 0;
                stopCameraWithFeedback("gesture");
              } else {
                lastVideoTapAtRef.current = now;
              }
            }}
            onPointerLeave={clearLongPressTimer}
            onPointerCancel={clearLongPressTimer}
            className={`absolute inset-0 h-full w-full touch-manipulation object-cover ${
              cameraStatus === "active" && !testImageUrl ? "block" : "hidden"
            }`}
          />

          {testImageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              ref={testImgRef}
              src={testImageUrl}
              alt="Gambar uji untuk pemindai hambatan AR"
              width={1280}
              height={720}
              decoding="async"
              onLoad={() => {
                void handleTestImageLoaded();
              }}
              className="absolute inset-0 h-full w-full bg-ink object-contain"
            />
          )}

          <canvas
            ref={overlayCanvasRef}
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 h-full w-full ${
              testImageUrl ? "object-contain" : "object-cover"
            }`}
          />

          {isLiveOrImage && (
            <div className="pointer-events-none absolute left-3 top-3 z-10 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-card bg-ink/85 px-3 py-1.5 text-xs font-bold text-white">
                <span className="h-2 w-2 rounded-pill bg-focus" />
                <span>
                  {testImageUrl ? "Gambar uji" : "AR langsung"} ·{" "}
                  {mode === "crosswalk" ? "Menyeberang" : "Hambatan"}
                </span>
              </span>
            </div>
          )}

          {cameraStatus === "active" && !testImageUrl && (
            <div className="absolute right-3 top-3 z-20 flex flex-col items-end gap-2">
              {torchSupported && (
                <button
                  type="button"
                  data-voice-action="toggle_torch"
                  aria-pressed={torchOn}
                  onClick={() => {
                    void toggleTorch();
                  }}
                  className={`inline-flex min-h-11 items-center rounded-control border px-3.5 text-sm font-bold transition-colors ${
                    torchOn
                      ? "border-focus bg-focus text-ink"
                      : "border-surface/40 bg-ink/85 text-white hover:bg-primary-hover"
                  }`}
                >
                  {torchOn ? "Senter: nyala" : "Senter"}
                </button>
              )}
              <button
                type="button"
                data-voice-action="switch_camera"
                onClick={() => {
                  void switchCamera();
                }}
                className="inline-flex min-h-11 items-center rounded-control border border-surface/40 bg-ink/85 px-3.5 text-sm font-bold text-white hover:bg-primary-hover"
              >
                {facing === "environment"
                  ? "Pakai kamera depan"
                  : "Pakai kamera belakang"}
              </button>
            </div>
          )}

          {cameraStatus === "active" && !testImageUrl && !lowLight && (
            <div className="pointer-events-none absolute bottom-3 left-3 z-10">
              <span className="inline-flex items-center rounded-card bg-ink/80 px-3 py-1.5 text-xs font-bold text-white">
                Ketuk 2× atau tahan layar untuk tutup kamera
              </span>
            </div>
          )}

          {lowLight && cameraStatus === "active" && (
            <div
              role="status"
              className="absolute inset-x-3 bottom-3 z-20 flex flex-wrap items-center justify-between gap-2 rounded-card border border-score-fair bg-score-fair-tint px-4 py-3 text-sm font-bold text-ink"
            >
              <span>
                Pencahayaan terlalu gelap. Hasil pindai bisa kurang akurat.
              </span>
              {torchSupported && !torchOn && (
                <button
                  type="button"
                  onClick={() => {
                    void toggleTorch();
                  }}
                  className="inline-flex min-h-11 items-center rounded-control bg-primary px-3.5 text-sm font-bold text-white hover:bg-primary-hover"
                >
                  Nyalakan senter
                </button>
              )}
            </div>
          )}

          {!isLiveOrImage && (
            <div className="relative z-10 flex flex-1 flex-col items-center justify-center bg-ink p-6 text-center">
              <div className="max-w-md space-y-5">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-card border border-primary bg-primary-tint text-primary">
                  <svg
                    width="32"
                    height="32"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M4 8V6a2 2 0 012-2h2M20 8V6a2 2 0 00-2-2h-2M4 16v2a2 2 0 002 2h2M20 16v2a2 2 0 01-2 2h-2"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    <circle
                      cx="12"
                      cy="12"
                      r="3.5"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    />
                  </svg>
                </div>

                <div className="space-y-2">
                  <h1 className="font-display text-2xl font-bold text-white">
                    Pemindai hambatan dan bantu menyeberang
                  </h1>
                  <p className="text-base leading-relaxed text-white/90">
                    Radar objek lokal di browser dipadukan dengan panduan AI dan
                    suara spasial kiri, tengah, kanan.
                  </p>
                </div>

                {cameraError && (
                  <p
                    role="alert"
                    className="rounded-card border-2 border-score-limited bg-score-limited-tint px-3.5 py-2.5 text-sm font-bold text-ink"
                  >
                    {cameraError}
                  </p>
                )}

                <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                  <button
                    type="button"
                    data-voice-action="start_scanner"
                    onClick={() => {
                      void handleStartScan();
                    }}
                    disabled={cameraStatus === "starting"}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-control bg-primary px-6 text-base font-bold text-white hover:bg-primary-hover disabled:opacity-60"
                  >
                    {cameraStatus === "starting"
                      ? "Menyalakan kamera…"
                      : "Mulai pindai dan aktifkan suara"}
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-12 items-center justify-center rounded-control border border-surface/40 bg-ink px-5 text-base font-bold text-white hover:bg-primary-hover"
                  >
                    Gunakan gambar uji
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Kolom kanan: status, aksi, dan ringkasan radar */}
        <aside className="flex flex-col gap-3.5">
          <div
            role="status"
            aria-live="assertive"
            className={`rounded-card border-2 p-4 transition-colors ${style.card}`}
          >
            <div className="flex items-start gap-3">
              <div
                aria-hidden="true"
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-card text-xl font-bold ${style.badge}`}
              >
                {style.icon}
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-pill px-2.5 py-0.5 text-xs font-bold ${style.badge}`}
                  >
                    {style.statusLabel}
                  </span>
                  <span className="rounded-pill border border-line bg-surface px-2.5 py-0.5 text-xs font-bold text-ink">
                    {alertState.source === "ai" ? "Panduan AI" : "Radar lokal"} ·{" "}
                    {Math.round(alertState.confidence * 100)}%
                  </span>
                  {profile === "deaf" && (
                    <span className="rounded-pill bg-focus px-2.5 py-0.5 text-xs font-bold text-ink">
                      Visual tuli
                    </span>
                  )}
                </div>

                <h2 className="font-display text-lg font-bold leading-snug text-ink">
                  {alertState.label}
                </h2>
                <p className="text-sm leading-relaxed text-ink">
                  {alertState.voiceAlert}
                </p>
                {aiNote && (
                  <p className="rounded-control bg-surface px-2.5 py-1.5 text-xs font-bold text-ink">
                    {aiNote}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-card border border-line bg-canvas p-1.5 text-center text-xs font-bold">
              {(["left", "center", "right"] as const).map((pos) => {
                const active = alertState.position === pos;
                return (
                  <div
                    key={pos}
                    className={`rounded-control py-2 transition-colors ${
                      active ? "bg-primary text-white" : "text-ink-muted"
                    }`}
                  >
                    {pos === "left"
                      ? "Kiri"
                      : pos === "right"
                        ? "Kanan"
                        : "Depan"}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 rounded-card border border-line bg-surface p-4">
            <Button
              type="button"
              data-voice-action="scan_now"
              disabled={!isLiveOrImage}
              loading={aiStatus === "scanning"}
              loadingLabel="Menganalisis dengan AI…"
              onClick={() => {
                if (!audioUnlocked) {
                  voiceEngineRef.current?.unlock();
                  setAudioUnlocked(true);
                }
                void triggerAiScan({ manual: true });
              }}
              className="w-full"
            >
              Pindai sekarang
            </Button>

            <Button
              type="button"
              variant="secondary"
              data-voice-action="report_issue"
              disabled={reporting}
              loading={reporting}
              loadingLabel="Mengambil koordinat GPS…"
              onClick={() => {
                void handleReportBarrierToMap();
              }}
              className="w-full"
            >
              Laporkan hambatan ke peta
            </Button>

            {isLiveOrImage && (
              <Button
                type="button"
                variant="danger-outline"
                data-voice-action="stop_scanner"
                onClick={() => {
                  stopCameraWithFeedback("button");
                }}
                className="w-full"
              >
                Hentikan kamera
              </Button>
            )}
          </div>

          {reportFeedback && (
            <div
              role="status"
              className="space-y-2.5 rounded-card border border-primary bg-primary-tint p-4 text-sm text-ink"
            >
              <p className="font-bold leading-relaxed">
                {reportFeedback.message}
              </p>
              {reportFeedback.targetHref && (
                <LinkButton
                  href={reportFeedback.targetHref}
                  className="w-full"
                >
                  {reportFeedback.targetLabel ?? "Lanjutkan ke peta"}
                </LinkButton>
              )}
            </div>
          )}

          <div className="rounded-card border border-line bg-surface p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-ink">
                Radar objek lokal ({radarSummary.objects.length})
              </h3>
              <span className="text-xs font-bold text-ink-muted">
                {`Radar lokal · ${
                  detectFps > 0 ? `${detectFps} fps` : "siap"
                }`}
              </span>
            </div>
            {radarSummary.objects.length === 0 ? (
              <p className="text-sm text-ink-muted">
                Belum ada objek penghalang terdeteksi di depan kamera.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {radarSummary.objects.slice(0, 4).map((obj) => (
                  <li
                    key={obj.id}
                    className="flex items-center justify-between gap-2 rounded-control border border-line bg-canvas px-3 py-2 text-sm"
                  >
                    <span className="font-bold text-ink">
                      {obj.labelId}
                      {obj.isApproaching
                        ? " · Mendekat"
                        : obj.isNear
                          ? " · Dekat"
                          : ""}
                    </span>
                    <span className="text-ink-muted">
                      {positionToIndonesian(obj.position)} ·{" "}
                      {Math.round(obj.score * 100)}%
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
