"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { PROFILES, type ProfileApiCode } from "@/config/scoring";
import { useLocalAR } from "@/hooks/useLocalAR";
import {
  positionToIndonesian,
  type ArAlertStatus,
  type ArPosition,
  type ArScanMode,
  type LocalRadarSummary,
} from "@/lib/localDetector";
import { SpatialVoiceAlertEngine } from "@/lib/voiceAlert";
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
  label: "Siap Memindai",
  voiceAlert:
    "Tekan Mulai Pindai untuk mengaktifkan radar kamera dan panduan suara.",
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
    borderPulse: string;
    icon: string;
    statusLabel: string;
  }
> = {
  SAFE: {
    card: "border-emerald-400/90 bg-emerald-950/92 text-white",
    badge: "bg-emerald-500 text-slate-950",
    borderPulse: "ring-emerald-400/50",
    icon: "✓",
    statusLabel: "AMAN",
  },
  WARNING: {
    card: "border-amber-400/95 bg-amber-950/94 text-white",
    badge: "bg-amber-400 text-slate-950",
    borderPulse: "ring-amber-400/80",
    icon: "!",
    statusLabel: "WASPADA",
  },
  DANGER: {
    card: "border-red-400 bg-red-950/95 text-white",
    badge: "bg-red-500 text-white",
    borderPulse: "ring-red-500",
    icon: "✕",
    statusLabel: "BAHAYA",
  },
};

export function LiveBarrierScanner({
  initialProfile = "wheelchair",
  initialMode = "barrier",
}: {
  initialProfile?: ProfileApiCode;
  initialMode?: ArScanMode;
}) {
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

  useEffect(() => {
    modeRef.current = mode;
    voiceEngineRef.current?.resetCooldowns();
  }, [mode]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  // Inisialisasi & bersihkan SpatialVoiceAlertEngine saat unmount (zero memory leak)
  useEffect(() => {
    const engine = new SpatialVoiceAlertEngine();
    voiceEngineRef.current = engine;
    return () => {
      engine.dispose();
      voiceEngineRef.current = null;
    };
  }, []);

  // Bersihkan ObjectURL gambar uji saat diganti/unmount
  useEffect(() => {
    return () => {
      if (testImageUrl && testImageUrl.startsWith("blob:")) {
        URL.revokeObjectURL(testImageUrl);
      }
    };
  }, [testImageUrl]);

  const handleLocalSummary = useCallback((summary: LocalRadarSummary) => {
    const activeMode = modeRef.current;
    const activeProfile = profileRef.current;
    const engine = voiceEngineRef.current;

    if (activeMode === "crosswalk") {
      if (summary.hasAnyVehicle && summary.status === "DANGER") {
        const dirText = positionToIndonesian(summary.primaryPosition);
        const voiceMsg = `Tunggu, ada kendaraan dari ${dirText}.`;
        setAlertState({
          status: "DANGER",
          label: `Kendaraan di ${dirText}`,
          voiceAlert: voiceMsg,
          position: summary.primaryPosition,
          barrierType: "vehicle",
          confidence: summary.nearestObject?.score ?? 0.85,
          source: "local",
          updatedAt: Date.now(),
        });
        engine?.triggerAlert({
          topic: `crosswalk-vehicle-${summary.primaryPosition}`,
          text: voiceMsg,
          status: "DANGER",
          position: summary.primaryPosition,
          profile: activeProfile,
          mode: "crosswalk",
        });
        return;
      }
      if (summary.hasAnyVehicle && summary.status === "WARNING") {
        const dirText = positionToIndonesian(summary.primaryPosition);
        const voiceMsg = `Perhatian, terdeteksi kendaraan di ${dirText}.`;
        setAlertState({
          status: "WARNING",
          label: `Kendaraan di ${dirText}`,
          voiceAlert: voiceMsg,
          position: summary.primaryPosition,
          barrierType: "vehicle",
          confidence: summary.nearestObject?.score ?? 0.7,
          source: "local",
          updatedAt: Date.now(),
        });
        engine?.triggerAlert({
          topic: `crosswalk-warn-${summary.primaryPosition}`,
          text: voiceMsg,
          status: "WARNING",
          position: summary.primaryPosition,
          profile: activeProfile,
          mode: "crosswalk",
        });
        return;
      }
      return;
    }

    // Mode Pindai Hambatan: hanya timpa kartu AI jika ada objek sangat dekat (>35%)
    // atau belum ada hasil AI dalam 6 detik terakhir
    const aiIsFresh = Date.now() - lastAiAlertAtRef.current < 6000;
    if (summary.nearestObject && summary.nearestObject.isNear) {
      const obj = summary.nearestObject;
      const dirText = positionToIndonesian(obj.position);
      const status: ArAlertStatus = obj.isVehicle ? "DANGER" : "WARNING";
      const voiceMsg = `Hati-hati, ${obj.labelId.toLowerCase()} sangat dekat di ${dirText}.`;
      setAlertState({
        status,
        label: `${obj.labelId} Dekat`,
        voiceAlert: voiceMsg,
        position: obj.position,
        barrierType: obj.isVehicle ? "vehicle" : "obstacle",
        confidence: obj.score,
        source: "local",
        updatedAt: Date.now(),
      });
      engine?.triggerAlert({
        topic: `local-near-${obj.rawClass}-${obj.position}`,
        text: voiceMsg,
        status,
        position: obj.position,
        profile: activeProfile,
        mode: "barrier",
      });
    } else if (!aiIsFresh && summary.nearestObject && summary.status === "WARNING") {
      const obj = summary.nearestObject;
      const dirText = positionToIndonesian(obj.position);
      setAlertState({
        status: "WARNING",
        label: `${obj.labelId} di ${dirText}`,
        voiceAlert: `Terdeteksi ${obj.labelId.toLowerCase()} di ${dirText}.`,
        position: obj.position,
        barrierType: "obstacle",
        confidence: obj.score,
        source: "local",
        updatedAt: Date.now(),
      });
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
    startCamera,
    stopCamera,
    checkSceneChanged,
    captureFrameBase64,
    runLocalDetectionOnImage,
  } = useLocalAR({
    mode,
    onLocalSummary: handleLocalSummary,
  });

  // Logika Mode Menyeberang: jika tidak ada kendaraan selama >3 detik -> status SAFE + pengingat faktual
  useEffect(() => {
    if (mode !== "crosswalk" || cameraStatus !== "active") return;
    const interval = window.setInterval(() => {
      const now = Date.now();
      const noVehicleRecently =
        !radarSummary.hasAnyVehicle &&
        (lastVehicleSeenAt === null || now - lastVehicleSeenAt >= 3000);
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
          }),
        });
        const json = (await res.json()) as {
          fallback?: boolean;
          reason?: string;
          data?: ArScanResult;
        };

        if (json.fallback || !json.data) {
          setAiStatus("fallback");
          setAiNote(
            json.reason ?? "Mode radar lokal aktif (AI sementara istirahat)."
          );
          return;
        }

        const data = json.data;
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
        setAiNote("Gangguan jaringan — radar lokal tetap aktif.");
      } finally {
        aiInFlightRef.current = false;
      }
    },
    [captureFrameBase64, captureTestImageBase64, testImageUrl]
  );

  // Polling otomatis AI Gemini setiap 4,5 detik HANYA jika adegan kamera berubah (hemat kuota)
  useEffect(() => {
    if (cameraStatus !== "active" || testImageUrl) return;
    const timer = window.setInterval(() => {
      if (aiInFlightRef.current) return;
      if (!checkSceneChanged(0.08)) return;
      void triggerAiScan({ manual: false });
    }, 4500);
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
          ? "Mode Menyeberang aktif. Arahkan kamera ke jalan dan tetap waspada."
          : "Pindai Hambatan aktif. Arahkan kamera ke jalur di depan Anda.";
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

      // Simpan ringkasan snapshot di sessionStorage agar halaman tujuan bisa memakainya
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
        const pad = 0.004; // ±400m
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
              message: `Koordinat GPS (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}) & hasil pindai "${alertState.label}" siap dilaporkan pada fasilitas terdekat: ${nearest.name}.`,
              targetHref: `/places/${nearest.id}?profile=${profile}#heading-active-issues`,
              targetLabel: `Laporkan di ${nearest.name}`,
            });
            return;
          }
        }
        setReportFeedback({
          message: `Koordinat GPS (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}) & snapshot "${alertState.label}" terekam. Ajukan titik hambatan baru ke peta AksesKu.`,
          targetHref: `/places/new?lat=${coords.lat.toFixed(6)}&lng=${coords.lng.toFixed(6)}`,
          targetLabel: "Buka Formulir Peta AksesKu",
        });
      } else {
        setReportFeedback({
          message: `Hasil pindai "${alertState.label}" siap dikirim. Aktifkan GPS atau pilih lokasi di peta AksesKu untuk menyelesaikan laporan.`,
          targetHref: "/places/new",
          targetLabel: "Laporkan di Peta AksesKu",
        });
      }
    } catch {
      setReportFeedback({
        message: "Gagal menyiapkan koordinat GPS. Kamu tetap bisa melapor lewat halaman peta.",
        targetHref: "/places/new",
        targetLabel: "Buka Halaman Laporan",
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

  const style = STATUS_STYLE[alertState.status];
  const isDeafVisualPulse =
    profile === "deaf" && alertState.status !== "SAFE";
  const isDangerPulse = alertState.status === "DANGER";
  const isLiveOrImage = cameraStatus === "active" || Boolean(testImageUrl);

  return (
    <div
      className={`relative flex min-h-[calc(100dvh-72px)] w-full flex-col overflow-hidden bg-slate-950 text-white ${
        isDangerPulse
          ? "ring-8 ring-inset ring-red-500 motion-reduce:ring-4"
          : isDeafVisualPulse
            ? "ring-8 ring-inset ring-amber-400"
            : ""
      }`}
    >
      {/* Latar Kamera / Gambar Uji + Canvas Overlay AR 30fps */}
      <div className="relative flex-1 overflow-hidden bg-slate-950">
        <video
          ref={videoRef}
          playsInline
          muted
          className={`absolute inset-0 h-full w-full object-cover ${
            cameraStatus === "active" && !testImageUrl ? "block" : "hidden"
          }`}
        />

        {testImageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={testImgRef}
            src={testImageUrl}
            alt="Gambar uji untuk AR Barrier Scanner"
            onLoad={() => {
              void handleTestImageLoaded();
            }}
            className="absolute inset-0 h-full w-full object-contain bg-slate-950"
          />
        )}

        <canvas
          ref={overlayCanvasRef}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 h-full w-full ${
            testImageUrl ? "object-contain" : "object-cover"
          }`}
        />

        {/* Overlay Mulai Pindai saat kamera belum aktif */}
        {!isLiveOrImage && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-gradient-to-b from-slate-950/90 via-slate-900/95 to-slate-950 px-5 py-10 text-center">
            <div className="max-w-md space-y-5 rounded-3xl border border-white/15 bg-slate-900/90 p-6 shadow-2xl backdrop-blur-md">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary text-white shadow-lg">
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
                  Live AR Barrier &amp; Crosswalk Assist
                </h1>
                <p className="text-sm leading-relaxed text-slate-300">
                  Gabungan radar objek lokal 30fps di browser + analisis
                  aksesibilitas Gemini Vision dengan audio spasial kiri/kanan.
                </p>
              </div>

              {cameraError && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-400/60 bg-red-950/80 px-3.5 py-2.5 text-xs font-bold text-red-200"
                >
                  {cameraError}
                </p>
              )}

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    void handleStartScan();
                  }}
                  disabled={cameraStatus === "starting"}
                  className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-5 text-base font-bold text-white shadow-lg hover:bg-primary-hover disabled:opacity-60"
                >
                  {cameraStatus === "starting"
                    ? "Menyalakan Kamera…"
                    : "Mulai Pindai & Aktifkan Suara"}
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl border border-white/25 bg-white/10 px-4 text-sm font-bold text-white hover:bg-white/20"
                >
                  Unggah / Gunakan Gambar Uji (Desktop)
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TOP HUD: Mode Switch, Profil, Safety Disclaimer, Status Bar & Tombol Uji */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 space-y-2 p-3 sm:p-4">
          <div className="pointer-events-auto mx-auto flex max-w-4xl flex-col gap-2">
            {/* Baris 1: Toggle Mode Besar + Tombol Gambar Uji / Stop */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Mode Pemindaian AR"
                className="grid flex-1 grid-cols-2 gap-1.5 rounded-2xl border border-white/20 bg-slate-950/85 p-1 backdrop-blur-md sm:max-w-md"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "barrier"}
                  onClick={() => setMode("barrier")}
                  className={`min-h-12 rounded-xl px-3 text-xs font-bold transition-colors sm:text-sm ${
                    mode === "barrier"
                      ? "bg-primary text-white shadow"
                      : "text-slate-200 hover:bg-white/10"
                  }`}
                >
                  Pindai Hambatan
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "crosswalk"}
                  onClick={() => setMode("crosswalk")}
                  className={`min-h-12 rounded-xl px-3 text-xs font-bold transition-colors sm:text-sm ${
                    mode === "crosswalk"
                      ? "bg-amber-500 text-slate-950 shadow"
                      : "text-slate-200 hover:bg-white/10"
                  }`}
                >
                  Mode Menyeberang
                </button>
              </div>

              <div className="flex items-center gap-1.5">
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
                  className="inline-flex min-h-12 items-center rounded-xl border border-white/25 bg-slate-950/85 px-3 text-xs font-bold text-white backdrop-blur-md hover:bg-slate-800"
                >
                  Gambar Uji
                </button>
                {isLiveOrImage && (
                  <button
                    type="button"
                    onClick={() => {
                      stopCamera();
                      setTestImageUrl(null);
                      voiceEngineRef.current?.stopSpeech();
                    }}
                    className="inline-flex min-h-12 items-center rounded-xl border border-red-400/50 bg-red-950/85 px-3 text-xs font-bold text-red-100 backdrop-blur-md hover:bg-red-900"
                  >
                    Hentikan
                  </button>
                )}
              </div>
            </div>

            {/* Baris 2: Selector Cepat Profil Kebutuhan */}
            <div
              role="radiogroup"
              aria-label="Profil kebutuhan pemindai"
              className="flex flex-wrap items-center gap-1.5"
            >
              {PROFILES.map((p) => {
                const selected = profile === p.apiCode;
                return (
                  <button
                    key={p.apiCode}
                    type="button"
                    role="radio"
                    data-voice-profile={p.apiCode}
                    aria-checked={selected}
                    onClick={() => setProfile(p.apiCode)}
                    className={`min-h-12 rounded-pill border px-3.5 text-xs font-bold backdrop-blur-md transition-colors ${
                      selected
                        ? "border-white bg-white text-slate-950"
                        : "border-white/20 bg-slate-950/75 text-slate-100 hover:bg-slate-800"
                    }`}
                  >
                    {p.name}
                    {p.apiCode === "deaf" && selected ? " (Visual)" : ""}
                  </button>
                );
              })}
            </div>

            {/* Baris 3: Safety Disclaimer & Status Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="note"
                className={`rounded-xl border px-3 py-1.5 text-[11px] font-bold backdrop-blur-md sm:text-xs ${
                  mode === "crosswalk"
                    ? "border-amber-400/80 bg-amber-950/90 text-amber-100"
                    : "border-white/15 bg-slate-950/80 text-slate-200"
                }`}
              >
                Alat bantu situasi — bukan pengganti kewaspadaan atau panduan
                lalu lintas resmi.
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1.5 rounded-pill border border-white/15 bg-slate-950/85 px-2.5 py-1 backdrop-blur-md">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${
                      modelStatus === "ready"
                        ? "bg-emerald-400"
                        : modelStatus === "loading"
                          ? "bg-amber-400 animate-pulse motion-reduce:animate-none"
                          : "bg-slate-400"
                    }`}
                  />
                  <span>
                    {modelStatus === "ready"
                      ? "Radar Lokal Aktif"
                      : modelStatus === "loading"
                        ? "Memuat Radar Lokal…"
                        : modelStatus === "fallback"
                          ? "Radar Fallback"
                          : "Radar Siaga"}
                  </span>
                </span>

                <span className="inline-flex items-center gap-1.5 rounded-pill border border-white/15 bg-slate-950/85 px-2.5 py-1 backdrop-blur-md">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${
                      aiStatus === "scanning"
                        ? "bg-sky-400 animate-ping motion-reduce:animate-none"
                        : aiStatus === "fallback"
                          ? "bg-amber-400"
                          : "bg-emerald-400"
                    }`}
                  />
                  <span>
                    {aiStatus === "scanning"
                      ? "AI Menganalisis…"
                      : aiStatus === "fallback"
                        ? "AI Istirahat (Lokal)"
                        : "AI Auditor Siap"}
                  </span>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM HUD: Floating Alert Card + Tombol Aksi */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:p-4">
          <div className="pointer-events-auto mx-auto max-w-4xl space-y-2.5">
            {reportFeedback && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/60 bg-slate-900/95 px-4 py-3 text-xs text-white shadow-xl backdrop-blur-md"
              >
                <p className="flex-1 font-bold leading-snug">
                  {reportFeedback.message}
                </p>
                {reportFeedback.targetHref && (
                  <Link
                    href={reportFeedback.targetHref}
                    className="inline-flex min-h-11 items-center rounded-xl bg-primary px-3.5 text-xs font-bold text-white hover:bg-primary-hover"
                  >
                    {reportFeedback.targetLabel ?? "Lanjutkan"}
                  </Link>
                )}
              </div>
            )}

            <div
              role="status"
              aria-live="assertive"
              className={`rounded-3xl border-2 p-4 shadow-2xl backdrop-blur-md transition-colors ${style.card} ${
                isDeafVisualPulse || isDangerPulse
                  ? "animate-pulse motion-reduce:animate-none"
                  : ""
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  aria-hidden="true"
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-xl font-black ${style.badge}`}
                >
                  {style.icon}
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-pill px-2.5 py-0.5 text-[11px] font-black tracking-wide ${style.badge}`}
                    >
                      {style.statusLabel}
                    </span>
                    <span className="rounded-pill bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">
                      Arah: {positionToIndonesian(alertState.position)}
                    </span>
                    <span className="rounded-pill bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">
                      {alertState.source === "ai" ? "Gemini Vision" : "Radar Lokal"} ·{" "}
                      {Math.round(alertState.confidence * 100)}%
                    </span>
                    {profile === "deaf" && (
                      <span className="rounded-pill bg-amber-400 px-2.5 py-0.5 text-[11px] font-black text-slate-950">
                        MODE VISUAL TULI
                      </span>
                    )}
                  </div>

                  <p className="font-display text-lg font-bold leading-tight text-white">
                    {alertState.label}
                  </p>
                  <p className="text-sm leading-snug text-white/95">
                    {alertState.voiceAlert}
                  </p>
                  {aiNote && (
                    <p className="text-[11px] font-bold text-amber-200">
                      {aiNote}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={!isLiveOrImage || aiStatus === "scanning"}
                  onClick={() => {
                    if (!audioUnlocked) {
                      voiceEngineRef.current?.unlock();
                      setAudioUnlocked(true);
                    }
                    void triggerAiScan({ manual: true });
                  }}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white px-4 text-sm font-bold text-slate-950 shadow hover:bg-slate-100 disabled:opacity-50"
                >
                  {aiStatus === "scanning"
                    ? "Memindai dengan AI…"
                    : "Pindai Sekarang"}
                </button>

                <button
                  type="button"
                  disabled={reporting}
                  onClick={() => {
                    void handleReportBarrierToMap();
                  }}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-white/70 bg-white/10 px-4 text-sm font-bold text-white hover:bg-white/20 disabled:opacity-50"
                >
                  {reporting
                    ? "Mengambil Koordinat GPS…"
                    : "Laporkan Hambatan ke Peta"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
