"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { PROFILES, type ProfileApiCode } from "@/config/scoring";
import {
  Button,
  EmptyState,
  LinkButton,
  ProfileSwitcher,
  ScoreBadge,
  ScoreShapeIcon,
  TextField,
  ToastAlert,
} from "@/components/ui";
import { PageHeader, PageShell } from "@/components/layout/PageShell";
import { ReadAloudButton } from "@/components/a11y/ReadAloudButton";
import { useVoiceGuide } from "@/components/a11y/VoiceGuideProvider";
import type { ParsedVoiceCommand } from "@/lib/voice-concierge";
import type { RouteMapData } from "./RoutePlannerMap";

const RoutePlannerMap = dynamic(
  () =>
    import("./RoutePlannerMap").then((mod) => ({
      default: mod.RoutePlannerMap,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-canvas text-sm font-bold text-ink-muted">
        Memuat peta rute aksesibilitas…
      </div>
    ),
  }
);

const USER_ORIGIN_ID = "__user_origin__";

export type RouteCandidatePlace = {
  id: string;
  name: string;
  categoryName: string;
  lat: number;
  lng: number;
  score: number | null;
  color: string;
  isOrigin?: boolean;
};

function distanceSq(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const dLat = a.lat - b.lat;
  const dLng = a.lng - b.lng;
  return dLat * dLat + dLng * dLng;
}

export function RoutePlannerClient({
  initialProfile,
  initialStops,
  suggestedPlaces,
}: {
  initialProfile: ProfileApiCode;
  initialStops: RouteCandidatePlace[];
  suggestedPlaces: RouteCandidatePlace[];
}) {
  const { speak } = useVoiceGuide();
  const [profile, setProfile] = useState<ProfileApiCode>(initialProfile);
  const [stops, setStops] = useState<RouteCandidatePlace[]>(initialStops);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] =
    useState<RouteCandidatePlace[]>(suggestedPlaces);
  const [searchSuggestion, setSearchSuggestion] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [voiceResultsActive, setVoiceResultsActive] = useState(false);
  const [searching, setSearching] = useState(false);

  const [routeData, setRouteData] = useState<RouteMapData | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<string>("primary");
  const [calculating, setCalculating] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopsRef = useRef<RouteCandidatePlace[]>(stops);
  useEffect(() => {
    stopsRef.current = stops;
  }, [stops]);

  const displayedResultsRef = useRef<RouteCandidatePlace[]>(suggestedPlaces);
  const pendingVoiceSuggestionRef = useRef<{
    name: string;
    autoAdd: boolean;
  } | null>(null);

  const searchOrAddStopByVoice = useCallback(
    async (input: {
      query: string;
      category?: string;
      autoAdd: boolean;
      rawText?: string;
    }) => {
      const cleaned = input.query.trim();
      const params = new URLSearchParams({
        profile,
        limit: "25",
        pageSize: "25",
      });
      if (cleaned) params.set("q", cleaned);
      if (input.category) params.set("category", input.category);

      // Jika hanya menyebut kategori (tanpa nama kota) dan sudah ada titik sebelumnya,
      // prioritaskan pencarian di sekitar titik terakhir (bbox ±0.15 derajat ≈ ±16 km)
      const lastStop = stopsRef.current[stopsRef.current.length - 1] ?? null;
      if (!cleaned && input.category && lastStop) {
        const pad = 0.15;
        params.set(
          "bbox",
          `${(lastStop.lng - pad).toFixed(4)},${(lastStop.lat - pad).toFixed(4)},${(lastStop.lng + pad).toFixed(4)},${(lastStop.lat + pad).toFixed(4)}`
        );
      }

      if (!cleaned && !input.category) {
        speak("Sebutkan nama fasilitas yang ingin dicari atau ditambahkan ke rute.", {
          force: true,
        });
        return;
      }

      if (cleaned) {
        setSearchQuery(cleaned);
      }
      setSearching(true);

      try {
        let res = await fetch(`/api/places?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          speak("Gagal mencari fasilitas untuk rencana rute.", {
            force: true,
          });
          return;
        }
        let json = (await res.json()) as {
          list?: Array<{
            id: string;
            name: string;
            category: { name: string };
            lat: number;
            lng: number;
            score: number | null;
            color: string;
          }>;
          meta?: {
            suggestion?: { id: string; name: string } | null;
          };
        };

        // Fallback: jika hasil kosong (mis. kategori terlalu ketat atau di luar bbox dekat), ulangi lebih luas
        if (!Array.isArray(json.list) || json.list.length === 0) {
          const fallbackParams = new URLSearchParams({
            profile,
            limit: "20",
            pageSize: "20",
          });
          if (cleaned) {
            fallbackParams.set("q", cleaned);
          } else if (input.category) {
            fallbackParams.set("category", input.category);
          }
          res = await fetch(`/api/places?${fallbackParams.toString()}`, {
            cache: "no-store",
          });
          if (res.ok) {
            json = (await res.json()) as typeof json;
          }
        }
        let mapped: RouteCandidatePlace[] = (
          Array.isArray(json.list) ? json.list : []
        ).map((p) => ({
          id: p.id,
          name: p.name,
          categoryName: p.category.name,
          lat: p.lat,
          lng: p.lng,
          score: p.score,
          color: p.color,
        }));

        // Jika sudah ada titik kunjungan sebelumnya, urutkan kandidat dari yang paling dekat ke titik terakhir
        if (lastStop && mapped.length > 1) {
          mapped = [...mapped].sort(
            (a, b) => distanceSq(a, lastStop) - distanceSq(b, lastStop)
          );
        }

        setSearchResults(mapped);
        setVoiceResultsActive(true);
        const nextSuggestion = json.meta?.suggestion ?? null;
        setSearchSuggestion(mapped.length === 0 ? nextSuggestion : null);

        if (mapped.length === 0) {
          if (nextSuggestion) {
            pendingVoiceSuggestionRef.current = {
              name: nextSuggestion.name,
              autoAdd: input.autoAdd,
            };
            window.dispatchEvent(
              new CustomEvent("aksesku:voice-arm", {
                detail: { durationMs: 12000 },
              })
            );
            speak(
              `Fasilitas ${cleaned || input.rawText || ""} tidak ditemukan. Apakah yang dimaksud Anda ${nextSuggestion.name}? Ucapkan ya untuk memilihnya.`,
              { force: true }
            );
          } else {
            pendingVoiceSuggestionRef.current = null;
            speak(
              `Fasilitas ${cleaned || input.rawText || ""} tidak ditemukan di daftar rute.`,
              { force: true }
            );
          }
          return;
        }
        pendingVoiceSuggestionRef.current = null;

        if (!input.autoAdd) {
          const top = mapped[0];
          speak(
            `Ditemukan ${mapped.length} fasilitas. Hasil teratas: ${top.name}. Ucapkan tambahkan yang pertama untuk memasukkannya ke rute.`,
            { force: true }
          );
          return;
        }

        const currentStops = stopsRef.current;
        if (currentStops.length >= 5) {
          speak("Daftar rute sudah penuh, maksimal 5 titik tujuan.", {
            force: true,
          });
          return;
        }
        const pick =
          mapped.find((item) => !currentStops.some((s) => s.id === item.id)) ??
          null;
        if (!pick) {
          speak(`${mapped[0].name} sudah ada di daftar rute Anda.`, {
            force: true,
          });
          return;
        }

        setErrorMsg(null);
        setStops((prev) =>
          prev.some((s) => s.id === pick.id) || prev.length >= 5
            ? prev
            : [...prev, pick]
        );
        speak(
          `${pick.name} berhasil ditambahkan ke rencana rute.${
            currentStops.length + 1 >= 2
              ? " Sedang menghitung skor rute dan hambatan."
              : " Tambahkan satu tujuan lagi untuk menganalisis rute."
          }`,
          { force: true }
        );
      } catch {
        speak("Terjadi gangguan jaringan saat mencari tujuan rute.", {
          force: true,
        });
      } finally {
        setSearching(false);
      }
    },
    [profile, speak]
  );

  const handleUseMyLocation = useCallback(
    (silent = false) => {
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        setErrorMsg("Browser ini tidak mendukung akses lokasi GPS.");
        return;
      }
      const existingNonOriginCount = stopsRef.current.filter(
        (s) => !s.isOrigin
      ).length;
      if (existingNonOriginCount >= 5) {
        setErrorMsg(
          "Daftar rute sudah penuh (5 tujuan). Hapus salah satu titik dulu untuk memakai lokasi saya."
        );
        return;
      }

      setLocatingGps(true);
      setErrorMsg(null);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const originStop: RouteCandidatePlace = {
            id: USER_ORIGIN_ID,
            name: "Lokasi saya (GPS)",
            categoryName: "Titik awal GPS",
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            score: null,
            color: "#0B6E99",
            isOrigin: true,
          };
          setStops((prev) => [
            originStop,
            ...prev.filter((s) => !s.isOrigin),
          ]);
          setLocatingGps(false);
          if (!silent) {
            speak(
              "Lokasi GPS Anda berhasil ditambahkan sebagai titik awal. Pilih fasilitas tujuan untuk menghitung rute.",
              { force: true }
            );
          }
        },
        (err) => {
          setLocatingGps(false);
          if (err.code === err.PERMISSION_DENIED) {
            setErrorMsg(
              "Izin lokasi ditolak. Aktifkan izin lokasi di browser untuk memakai posisi GPS Anda."
            );
          } else if (err.code === err.TIMEOUT) {
            setErrorMsg("Waktu pencarian GPS habis. Coba lagi.");
          } else {
            setErrorMsg("Lokasi GPS tidak dapat dideteksi saat ini.");
          }
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
      );
    },
    [speak]
  );

  // Tangkap perintah suara di halaman /route (cari fasilitas, tambah tujuan, tambah hasil pertama, kosongkan rute)
  useEffect(() => {
    let pendingTimer: number | null = null;
    try {
      const pending = window.sessionStorage.getItem(
        "aksesku_pending_route_query"
      );
      const pendingUseGps =
        window.sessionStorage.getItem("aksesku_pending_route_use_gps") === "1";
      if (pendingUseGps) {
        window.sessionStorage.removeItem("aksesku_pending_route_use_gps");
      }
      if (pending || pendingUseGps) {
        if (pending) {
          window.sessionStorage.removeItem("aksesku_pending_route_query");
        }
        pendingTimer = window.setTimeout(() => {
          if (pendingUseGps) {
            handleUseMyLocation(Boolean(pending));
          }
          if (pending) {
            void searchOrAddStopByVoice({ query: pending, autoAdd: true });
          }
        }, 0);
      }
    } catch {
      // Abaikan
    }

    function onRouteVoice(event: Event) {
      const custom = event as CustomEvent<ParsedVoiceCommand>;
      const cmd = custom.detail;
      if (!cmd) return;

      if (cmd.action === "reset") {
        setStops([]);
        setSearchQuery("");
        setSearchSuggestion(null);
        pendingVoiceSuggestionRef.current = null;
        setVoiceResultsActive(false);
        setErrorMsg(null);
        speak("Daftar tujuan rute dikosongkan.", { force: true });
        return;
      }

      if (cmd.action === "confirm_suggestion") {
        const pending = pendingVoiceSuggestionRef.current;
        if (!pending) return;
        pendingVoiceSuggestionRef.current = null;
        setSearchSuggestion(null);
        void searchOrAddStopByVoice({
          query: pending.name,
          autoAdd: pending.autoAdd,
        });
        return;
      }

      if (cmd.action === "page_action" && cmd.pageAction === "add_first_stop") {
        const currentStops = stopsRef.current;
        if (currentStops.length >= 5) {
          speak("Daftar rute sudah penuh, maksimal 5 titik tujuan.", {
            force: true,
          });
          return;
        }
        const candidate =
          displayedResultsRef.current.find(
            (item) => !currentStops.some((s) => s.id === item.id)
          ) ?? null;
        if (!candidate) {
          speak("Tidak ada fasilitas baru di daftar untuk ditambahkan.", {
            force: true,
          });
          return;
        }
        setErrorMsg(null);
        setStops((prev) =>
          prev.some((s) => s.id === candidate.id) || prev.length >= 5
            ? prev
            : [...prev, candidate]
        );
        speak(`${candidate.name} ditambahkan ke rencana rute.`, { force: true });
        return;
      }

      if (cmd.action === "add_stop_by_name" && cmd.query) {
        if (cmd.nearUserLocation) {
          handleUseMyLocation(true);
        }
        void searchOrAddStopByVoice({
          query: cmd.query,
          autoAdd: true,
          rawText: cmd.raw,
        });
        return;
      }

      if (cmd.action === "search") {
        const wantsDirectAdd =
          /\b(tambah(?:kan)?|masukkan|pilih)\b/i.test(cmd.raw) ||
          /\b(rute\s*(?:menuju|ke)|menuju\s*(?:ke)?|ke\s*arah)\b/i.test(cmd.raw);
        const cleanedAddQuery = cmd.raw
          .replace(
            /^(?:tolong\s+|coba\s+|mohon\s+)?(?:tambahkan|tambah|masukkan|pilih|cari(?:kan)?|cariin)\s+(?:rute\s+)?(?:menuju\s+|ke\s+)?(?:tujuan\s+|fasilitas\s+|tempat\s+)?/i,
            ""
          )
          .replace(/\s+(?:ke\s+(?:rencana\s*)?rute|dong|ya|yah)$/i, "")
          .trim();
        const effectiveQuery =
          cmd.category && !cmd.query
            ? ""
            : (wantsDirectAdd ? cmd.query || cleanedAddQuery : cmd.query) ||
              cleanedAddQuery;
        void searchOrAddStopByVoice({
          query: effectiveQuery,
          category: cmd.category,
          autoAdd: wantsDirectAdd,
          rawText: cmd.raw,
        });
      }
    }
    window.addEventListener("aksesku:route-voice", onRouteVoice);
    return () => {
      if (pendingTimer !== null) {
        window.clearTimeout(pendingTimer);
      }
      window.removeEventListener("aksesku:route-voice", onRouteVoice);
    };
  }, [handleUseMyLocation, searchOrAddStopByVoice, speak]);

  // Cari fasilitas publik live dari /api/places
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/places?profile=${profile}&q=${encodeURIComponent(trimmed)}&limit=10&pageSize=10`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          list?: Array<{
            id: string;
            name: string;
            category: { name: string };
            lat: number;
            lng: number;
            score: number | null;
            color: string;
          }>;
          meta?: {
            suggestion?: { id: string; name: string } | null;
          };
        };
        if (!controller.signal.aborted && Array.isArray(json.list)) {
          setSearchResults(
            json.list.map((p) => ({
              id: p.id,
              name: p.name,
              categoryName: p.category.name,
              lat: p.lat,
              lng: p.lng,
              score: p.score,
              color: p.color,
            }))
          );
          setSearchSuggestion(
            json.list.length === 0 ? (json.meta?.suggestion ?? null) : null
          );
        }
      } catch {
        // Abaikan abort
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 260);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, profile]);

  // Hitung analisis Chain-of-Barriers otomatis saat stops >= 2 atau profil berubah
  useEffect(() => {
    if (stops.length < 2) {
      return;
    }

    const controller = new AbortController();
    async function analyzeRoute() {
      setCalculating(true);
      setErrorMsg(null);
      try {
        const originStop = stops.find((s) => s.isOrigin);
        const placeStops = stops.filter((s) => !s.isOrigin);
        const res = await fetch("/api/route-plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            stopIds: placeStops.map((s) => s.id),
            ...(originStop
              ? {
                  origin: {
                    lat: originStop.lat,
                    lng: originStop.lng,
                    label: originStop.name,
                  },
                }
              : {}),
            profile,
          }),
          signal: controller.signal,
        });
        const json = (await res.json()) as {
          data?: RouteMapData;
          error?: { message?: string };
        };
        if (!res.ok || !json.data) {
          if (!controller.signal.aborted) {
            setErrorMsg(
              json.error?.message ?? "Gagal menganalisis rute aksesibilitas."
            );
          }
          return;
        }
        if (!controller.signal.aborted) {
          setRouteData(json.data);
          setSelectedRouteId(json.data.routeOptions?.[0]?.id ?? "primary");
        }
      } catch {
        if (!controller.signal.aborted) {
          setErrorMsg("Gangguan jaringan saat menganalisis rute.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setCalculating(false);
        }
      }
    }

    void analyzeRoute();
    return () => controller.abort();
  }, [stops, profile]);

  function handleAddStop(candidate: RouteCandidatePlace) {
    if (stops.length >= 5) {
      setErrorMsg("Maksimal 5 titik tujuan dalam satu rencana kunjungan.");
      return;
    }
    if (stops.some((s) => s.id === candidate.id)) {
      setErrorMsg(`"${candidate.name}" sudah ada di daftar rute.`);
      return;
    }
    setErrorMsg(null);
    setStops((prev) => [...prev, candidate]);
  }

  function handleMoveStop(index: number, direction: -1 | 1) {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= stops.length) return;
    if (stops[index]?.isOrigin || stops[nextIdx]?.isOrigin) return;
    setStops((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[nextIdx];
      next[nextIdx] = temp;
      return next;
    });
  }

  function handleRemoveStop(id: string) {
    setStops((prev) => prev.filter((s) => s.id !== id));
  }

  function handleUseDemoPreset() {
    if (suggestedPlaces.length < 2) return;
    setErrorMsg(null);
    setStops(suggestedPlaces.slice(0, Math.min(3, suggestedPlaces.length)));
  }

  const hasGpsOrigin = stops.some((s) => s.isOrigin);
  const displayedSearchResults =
    searchQuery.trim() || voiceResultsActive ? searchResults : suggestedPlaces;
  useEffect(() => {
    displayedResultsRef.current = displayedSearchResults;
  }, [displayedSearchResults]);
  const activeRouteData = stops.length >= 2 ? routeData : null;
  const routeOptions = activeRouteData?.routeOptions ?? [];
  const selectedRouteOption =
    routeOptions.find((opt) => opt.id === selectedRouteId) ??
    routeOptions[0] ??
    null;
  const displayDistanceMeters =
    selectedRouteOption?.totalDistanceMeters ??
    activeRouteData?.totalDistanceMeters ??
    0;
  const displayWalkMinutes =
    selectedRouteOption?.totalWalkMinutes ??
    activeRouteData?.totalWalkMinutes ??
    0;
  const displayRoutingMode =
    selectedRouteOption?.routingMode ?? activeRouteData?.routingMode ?? "osrm";
  const displaySegments =
    selectedRouteOption?.segments ?? activeRouteData?.segments ?? [];

  const activeProfileName =
    PROFILES.find((p) => p.apiCode === profile)?.name ?? "Kursi roda";

  const spokenSummary = activeRouteData
    ? `Rencana rute untuk profil ${activeProfileName.toLowerCase()}, terdiri dari ${
        activeRouteData.stops.length
      } titik dengan total jarak ${Math.round(
        activeRouteData.totalDistanceMeters
      )} meter atau sekitar ${activeRouteData.totalWalkMinutes} menit jalan kaki. ${
        activeRouteData.routeScore === null
          ? "Skor rute total belum tersedia."
          : `Skor rute total: ${activeRouteData.routeScore} dari 100, ${activeRouteData.routeLabel.label}.`
      } ${
        activeRouteData.bottlenecks.length === 0
          ? "Tidak ditemukan titik hambatan kritis di sepanjang rute."
          : `Ditemukan ${
              activeRouteData.bottlenecks.length
            } titik perhatian: ${activeRouteData.bottlenecks
              .map((b) => b.message)
              .join(" ")}`
      }`
    : "Pilih minimal dua fasilitas publik untuk menganalisis rute dan hambatan.";

  const googleMapsMultiUrl =
    stops.length >= 2
      ? `https://www.google.com/maps/dir/?api=1&origin=${stops[0].lat},${
          stops[0].lng
        }&destination=${stops[stops.length - 1].lat},${
          stops[stops.length - 1].lng
        }${
          stops.length > 2
            ? `&waypoints=${stops
                .slice(1, -1)
                .map((s) => `${s.lat},${s.lng}`)
                .join("|")}`
            : ""
        }&travelmode=walking`
      : null;

  return (
    <PageShell width="wide">
      <PageHeader
        title="Rencana kunjungan multi-titik"
        description={
          <>
            Sistem menghitung{" "}
            <strong className="text-ink">skor rute total</strong> berbasis titik
            terlemah dan menandai{" "}
            <strong className="text-ink">titik hambatan</strong> atau gangguan
            sementara di sepanjang jalur penghubung.
          </>
        }
        actions={
          <>
            {suggestedPlaces.length >= 2 && (
              <Button
                type="button"
                variant="secondary"
                data-voice-action="load_sample_route"
                onClick={handleUseDemoPreset}
              >
                Muat contoh rute ({Math.min(3, suggestedPlaces.length)} titik)
              </Button>
            )}
            <LinkButton
              href={`/map?profile=${profile}`}
              variant="secondary"
            >
              Buka peta penuh
            </LinkButton>
          </>
        }
      />

      {/* Layout 2 kolom */}
      <div className="grid min-w-0 gap-6 lg:grid-cols-[360px_1fr] lg:items-start">
        {/* KOLOM KIRI: Pemilih profil, daftar titik, pencarian */}
        <aside className="min-w-0 space-y-5">
          <section className="rounded-card border border-line bg-surface p-4">
            <ProfileSwitcher value={profile} onChange={setProfile} />
          </section>

          {/* Daftar titik terpilih */}
          <section
            aria-labelledby="heading-stops"
            className="space-y-3 rounded-card border border-line bg-surface p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="heading-stops"
                className="font-display text-lg font-bold text-ink"
              >
                Urutan kunjungan ({stops.length}/5)
              </h2>
              {stops.length > 0 && (
                <button
                  type="button"
                  onClick={() => setStops([])}
                  className="min-h-11 rounded-control px-2.5 text-sm font-bold text-ink-muted hover:bg-canvas hover:text-ink"
                >
                  Kosongkan
                </button>
              )}
            </div>

            <button
              type="button"
              data-voice-action="locate_me"
              onClick={() => handleUseMyLocation(false)}
              disabled={locatingGps}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-control border border-primary bg-primary-tint/50 px-3 text-sm font-bold text-primary hover:bg-primary-tint disabled:cursor-not-allowed disabled:opacity-70"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M12 2.5C7.9 2.5 4.5 5.9 4.5 10c0 5.1 6.1 9.9 7 10.6a.8.8 0 0 0 1 0c.9-.7 7-5.5 7-10.6 0-4.1-3.4-7.5-7.5-7.5Z"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <circle cx="12" cy="10" r="2.6" fill="currentColor" />
              </svg>
              <span>
                {locatingGps
                  ? "Mendeteksi lokasi GPS…"
                  : hasGpsOrigin
                    ? "Perbarui lokasi saya (GPS)"
                    : "Gunakan lokasi saya sebagai titik awal"}
              </span>
            </button>

            {stops.length === 0 ? (
              <p className="rounded-card border border-dashed border-line-strong bg-canvas p-4 text-sm text-ink-muted">
                Tambahkan minimal 2 fasilitas dari daftar di bawah, atau pakai{" "}
                <strong className="text-ink">Lokasi saya (GPS)</strong> sebagai
                titik awal lalu pilih 1 tujuan.
              </p>
            ) : (
              <ol className="space-y-2">
                {stops.map((stop, idx) => (
                  <li
                    key={stop.id}
                    className={`flex items-center justify-between gap-2 rounded-card border p-3 ${
                      stop.isOrigin
                        ? "border-primary/50 bg-primary-tint/30"
                        : "border-line bg-canvas"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`inline-flex h-8 shrink-0 items-center justify-center rounded-control font-bold text-white ${
                          stop.isOrigin
                            ? "min-w-8 bg-map-user px-1.5 text-[11px] tracking-tight"
                            : "w-8 bg-primary text-sm"
                        }`}
                      >
                        {stop.isOrigin ? "GPS" : idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink">
                          {stop.name}
                        </p>
                        <p className="truncate text-xs text-ink-muted">
                          {stop.categoryName}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {!stop.isOrigin && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleMoveStop(idx, -1)}
                            disabled={idx === 0 || Boolean(stops[idx - 1]?.isOrigin)}
                            aria-label={`Naikkan urutan ${stop.name}`}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-control border border-line bg-surface text-base font-bold text-ink hover:bg-primary-tint disabled:opacity-40"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveStop(idx, 1)}
                            disabled={idx === stops.length - 1}
                            aria-label={`Turunkan urutan ${stop.name}`}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-control border border-line bg-surface text-base font-bold text-ink hover:bg-primary-tint disabled:opacity-40"
                          >
                            ↓
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveStop(stop.id)}
                        aria-label={`Hapus ${stop.name} dari rute`}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-control border border-line bg-surface text-base font-bold text-score-hard hover:bg-score-hard-tint"
                      >
                        ×
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {/* Pencarian & Tambah Titik */}
          <section
            aria-labelledby="heading-search-stops"
            className="space-y-3 rounded-card border border-line bg-surface p-4"
          >
            <h2
              id="heading-search-stops"
              className="font-display text-lg font-bold text-ink"
            >
              Cari dan tambah fasilitas
            </h2>
            <div className="relative">
              <TextField
                id="route-place-search"
                label="Nama fasilitas di Indonesia"
                placeholder="Cari mis. RS, stasiun, Cilegon, mal…"
                value={searchQuery}
                onChange={(e) => {
                  setVoiceResultsActive(false);
                  setSearchQuery(e.target.value);
                }}
              />
            </div>

            {searching && (
              <p className="text-xs font-bold text-ink-muted">
                Mencari fasilitas…
              </p>
            )}

            <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-card border border-line">
              {displayedSearchResults.length === 0 ? (
                <li className="space-y-2.5 p-4 text-sm text-ink-muted">
                  <p>Tidak ada fasilitas yang cocok dengan pencarianmu.</p>
                  {searchSuggestion && (
                    <div className="rounded-control border border-primary/40 bg-primary-tint/50 p-3 text-ink">
                      <p className="text-xs font-bold text-ink-muted">
                        Apakah yang dimaksud:
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchSuggestion(null);
                          setSearchQuery(searchSuggestion.name);
                          void searchOrAddStopByVoice({
                            query: searchSuggestion.name,
                            autoAdd: false,
                          });
                        }}
                        className="mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-control bg-primary px-3 text-sm font-bold text-white hover:bg-primary-hover"
                      >
                        <span>{searchSuggestion.name}</span>
                      </button>
                    </div>
                  )}
                </li>
              ) : (
                displayedSearchResults.map((item) => {
                  const alreadyAdded = stops.some((s) => s.id === item.id);
                  return (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 bg-surface px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink">
                          {item.name}
                        </p>
                        <p className="truncate text-xs text-ink-muted">
                          {item.categoryName}
                          {item.score !== null && ` · Skor ${item.score}`}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={alreadyAdded || stops.length >= 5}
                        onClick={() => handleAddStop(item)}
                        className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-control border border-primary bg-surface px-3 text-sm font-bold text-primary hover:bg-primary-tint disabled:border-line disabled:text-ink-muted"
                      >
                        {alreadyAdded ? "Ditambahkan" : "Tambah"}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </section>
        </aside>

        {/* KOLOM KANAN: Hasil Chain-of-Barriers + Peta Rute */}
        <div className="min-w-0 space-y-6">
          {errorMsg && (
            <ToastAlert
              tone="error"
              title="Perhatian rute"
              onClose={() => setErrorMsg(null)}
            >
              {errorMsg}
            </ToastAlert>
          )}

          {/* Ringkasan skor rute total dan titik hambatan */}
          <section
            aria-live="polite"
            className="space-y-4 rounded-card border border-line bg-surface p-5"
          >
            {stops.length < 2 ? (
              <EmptyState
                title="Pilih minimal 2 titik tujuan"
                description="Tambahkan titik awal dan tujuan dari panel kiri untuk melihat skor rute total, titik hambatan, dan peta jalur pejalan kaki."
              />
            ) : calculating && !activeRouteData ? (
              <p className="py-6 text-center text-base font-bold text-ink-muted">
                Menghitung skor rute dan titik hambatan…
              </p>
            ) : activeRouteData ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
                  <div className="flex flex-wrap items-center gap-4">
                    <ScoreBadge
                      score={activeRouteData.routeScore}
                      variant="solid"
                      size="lg"
                      showNumber={true}
                    />
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-ink-muted">
                        Skor rute total ({activeProfileName})
                      </p>
                      <p className="font-display text-2xl font-bold text-ink">
                        {activeRouteData.routeLabel.label}
                      </p>
                      <p className="text-sm text-ink-muted tabular-nums">
                        Total jarak sekitar{" "}
                        {displayDistanceMeters >= 1000
                          ? `${(displayDistanceMeters / 1000).toFixed(2)} km`
                          : `${displayDistanceMeters} m`}{" "}
                        (±{displayWalkMinutes} menit jalan kaki ·{" "}
                        {displayRoutingMode === "osrm"
                          ? "jalur pejalan kaki"
                          : "garis langsung"}
                        )
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <ReadAloudButton
                      text={spokenSummary}
                      label="Bacakan ringkasan rute"
                    />
                    {googleMapsMultiUrl && (
                      <LinkButton
                        href={googleMapsMultiUrl}
                        variant="secondary"
                        target="_blank"
                        rel="noopener noreferrer"
                        data-voice-action="open_google_maps"
                        className="text-sm"
                      >
                        Buka di Google Maps
                      </LinkButton>
                    )}
                  </div>
                </div>

                {/* Daftar titik hambatan */}
                <div className="space-y-2.5">
                  <h2 className="font-display text-lg font-bold text-ink">
                    Titik hambatan rute ({activeRouteData.bottlenecks.length})
                  </h2>
                  {activeRouteData.bottlenecks.length === 0 ? (
                    <p className="rounded-card border border-score-very bg-score-very-tint p-3.5 text-sm font-bold text-ink">
                      ✓ Tidak terdeteksi hambatan kritis di seluruh titik maupun
                      koridor jalur.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {activeRouteData.bottlenecks.map((b, idx) => (
                        <li
                          key={`${b.code}-${idx}`}
                          className={`flex items-start gap-2.5 rounded-card border-2 p-3 text-sm ${
                            b.severity === "critical"
                              ? "border-score-hard bg-score-hard-tint"
                              : b.severity === "moderate"
                                ? "border-score-limited bg-score-limited-tint"
                                : "border-line bg-canvas"
                          }`}
                        >
                          <ScoreShapeIcon
                            icon={
                              b.severity === "critical"
                                ? "square-x"
                                : b.severity === "moderate"
                                  ? "triangle-alert"
                                  : "circle-help"
                            }
                            size={18}
                          />
                          <span className="font-bold text-ink">{b.message}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            ) : null}
          </section>

          {/* Pemilih Rute Utama vs Rute Alternatif */}
          {activeRouteData && routeOptions.length > 0 && (
            <section
              aria-labelledby="heading-route-options"
              className="space-y-3 rounded-card border border-line bg-surface p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  id="heading-route-options"
                  className="font-display text-base font-bold text-ink"
                >
                  Pilih jalur rute sesuai kondisi jalan
                </h2>
                {routeOptions.length === 1 && (
                  <span className="text-xs text-ink-muted">
                    Hanya 1 jalur jalan kaki utama tersedia di OSM
                  </span>
                )}
              </div>
              <div
                role="radiogroup"
                aria-label="Pilihan jalur rute"
                className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
              >
                {routeOptions.map((opt) => {
                  const active = opt.id === selectedRouteOption?.id;
                  const condBadge =
                    opt.condition === "barrier"
                      ? "bg-score-hard-tint text-ink border-score-hard"
                      : opt.condition === "caution"
                        ? "bg-score-limited-tint text-ink border-score-limited"
                        : "bg-score-very-tint text-ink border-score-very";
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSelectedRouteId(opt.id)}
                      className={`aksesku-press flex min-h-14 flex-col items-start gap-1 rounded-card border p-3 text-left transition-colors ${
                        active
                          ? "border-2 border-primary bg-primary-tint/70 shadow-xs"
                          : "border-line bg-canvas hover:border-line-strong hover:bg-surface"
                      }`}
                    >
                      <span className="flex w-full items-center justify-between gap-2">
                        <span className="text-sm font-bold text-ink">
                          {opt.label}
                        </span>
                        <span
                          className={`inline-flex shrink-0 rounded-pill border px-2 py-0.5 text-[11px] font-bold ${condBadge}`}
                        >
                          {opt.conditionLabel}
                        </span>
                      </span>
                      <span className="text-xs text-ink-muted tabular-nums">
                        {opt.totalDistanceMeters >= 1000
                          ? `${(opt.totalDistanceMeters / 1000).toFixed(2)} km`
                          : `${opt.totalDistanceMeters} m`}{" "}
                        · ±{opt.totalWalkMinutes} menit
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Peta rute */}
          <div className="h-[340px] w-full overflow-hidden rounded-card border border-line bg-surface sm:h-[420px]">
            <RoutePlannerMap
              routeData={activeRouteData}
              selectedRouteId={selectedRouteOption?.id}
              onSelectRoute={setSelectedRouteId}
              fallbackStops={stops}
            />
          </div>

          {/* Rincian per segmen */}
          {activeRouteData && displaySegments.length > 0 && (
            <section className="space-y-3 rounded-card border border-line bg-surface p-5">
              <h2 className="font-display text-lg font-bold text-ink">
                Rincian segmen dan titik kunjungan ({selectedRouteOption?.label ?? "Rute Utama"})
              </h2>
              <ol className="space-y-3">
                {displaySegments.map((seg) => (
                  <li
                    key={seg.index}
                    className="rounded-card border border-line bg-canvas p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-display text-base font-bold text-ink">
                        Segmen {seg.index}: {seg.fromName} ke {seg.toName}
                      </p>
                      <span className="rounded-pill bg-surface px-3 py-0.5 text-xs font-bold text-ink-muted tabular-nums">
                        {seg.distanceMeters} m · ±{seg.estimatedWalkMinutes} mnt
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-ink-muted">{seg.summary}</p>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      </div>
    </PageShell>
  );
}
