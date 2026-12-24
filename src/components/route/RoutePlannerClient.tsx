"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { PROFILES, type ProfileApiCode } from "@/config/scoring";
import {
  Button,
  EmptyState,
  ProfileSwitcher,
  ScoreBadge,
  ScoreShapeIcon,
  TextField,
  ToastAlert,
} from "@/components/ui";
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

export type RouteCandidatePlace = {
  id: string;
  name: string;
  categoryName: string;
  lat: number;
  lng: number;
  score: number | null;
  color: string;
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
  const [calculating, setCalculating] = useState(false);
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

  // Tangkap perintah suara di halaman /route (cari fasilitas, tambah tujuan, tambah hasil pertama, kosongkan rute)
  useEffect(() => {
    let pendingTimer: number | null = null;
    try {
      const pending = window.sessionStorage.getItem(
        "aksesku_pending_route_query"
      );
      if (pending) {
        window.sessionStorage.removeItem("aksesku_pending_route_query");
        pendingTimer = window.setTimeout(() => {
          void searchOrAddStopByVoice({ query: pending, autoAdd: true });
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
  }, [searchOrAddStopByVoice, speak]);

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
        const res = await fetch("/api/route-plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            stopIds: stops.map((s) => s.id),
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

  const displayedSearchResults =
    searchQuery.trim() || voiceResultsActive ? searchResults : suggestedPlaces;
  useEffect(() => {
    displayedResultsRef.current = displayedSearchResults;
  }, [displayedSearchResults]);
  const activeRouteData = stops.length >= 2 ? routeData : null;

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
          ? "Tidak ditemukan bottleneck kritis di sepanjang rute."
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
    <div className="mx-auto w-full max-w-[1380px] space-y-6 px-4 py-6 sm:px-6 lg:py-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div className="space-y-1.5">
          <span className="inline-flex items-center rounded-pill bg-primary-tint px-3 py-0.5 text-xs font-bold text-primary">
            Smart Accessibility Route · Chain-of-Barriers
          </span>
          <h1 className="font-display text-[28px] font-bold leading-tight text-ink sm:text-[32px]">
            Rencana Kunjungan Multi-Titik
          </h1>
          <p className="max-w-prose text-base text-ink-muted">
            Bukan sekadar rute terpendek — sistem menghitung{" "}
            <strong className="text-ink">Skor Rute Total</strong> berbasis
            titik terlemah dan mendeteksi{" "}
            <strong className="text-ink">bottleneck</strong> atau hambatan
            sementara di sepanjang jalur penghubung.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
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
          <Link
            href={`/map?profile=${profile}`}
            className="inline-flex min-h-11 items-center rounded-control border-2 border-primary bg-surface px-4 text-sm font-bold text-primary hover:bg-primary-tint"
          >
            Buka peta penuh
          </Link>
        </div>
      </div>

      {/* Layout 2 kolom */}
      <div className="grid gap-6 lg:grid-cols-[400px_1fr] lg:items-start">
        {/* KOLOM KIRI: Pemilih profil, daftar titik, pencarian */}
        <aside className="space-y-5">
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
                  className="min-h-10 rounded-control px-2.5 text-xs font-bold text-ink-muted hover:bg-canvas hover:text-ink"
                >
                  Kosongkan
                </button>
              )}
            </div>

            {stops.length === 0 ? (
              <p className="rounded-card border border-dashed border-line-strong bg-canvas p-4 text-sm text-ink-muted">
                Tambahkan minimal 2 fasilitas dari daftar di bawah (mis.
                Stasiun → Rumah Sakit → Taman).
              </p>
            ) : (
              <ol className="space-y-2">
                {stops.map((stop, idx) => (
                  <li
                    key={stop.id}
                    className="flex items-center justify-between gap-2 rounded-card border border-line bg-canvas p-3"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">
                        {idx + 1}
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
                      <button
                        type="button"
                        onClick={() => handleMoveStop(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Naikkan urutan ${stop.name}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-control border border-line bg-surface text-xs font-bold text-ink hover:bg-primary-tint disabled:opacity-40"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveStop(idx, 1)}
                        disabled={idx === stops.length - 1}
                        aria-label={`Turunkan urutan ${stop.name}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-control border border-line bg-surface text-xs font-bold text-ink hover:bg-primary-tint disabled:opacity-40"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveStop(stop.id)}
                        aria-label={`Hapus ${stop.name} dari rute`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-control border border-line bg-surface text-xs font-bold text-score-hard hover:bg-score-hard-tint"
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
              Cari &amp; tambah fasilitas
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
                        className="mt-1 inline-flex min-h-10 items-center gap-1.5 rounded-control bg-primary px-3 text-xs font-bold text-white hover:bg-primary-hover"
                      >
                        <span>{searchSuggestion.name}</span>
                        <span aria-hidden="true">→</span>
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
                        className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-control border border-primary bg-surface px-3 text-xs font-bold text-primary hover:bg-primary-tint disabled:border-line disabled:text-ink-muted"
                      >
                        {alreadyAdded ? "Ditambahkan" : "+ Tambah"}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </section>
        </aside>

        {/* KOLOM KANAN: Hasil Chain-of-Barriers + Peta Rute */}
        <div className="space-y-6">
          {errorMsg && (
            <ToastAlert
              tone="error"
              title="Perhatian rute"
              onClose={() => setErrorMsg(null)}
            >
              {errorMsg}
            </ToastAlert>
          )}

          {/* Ringkasan Skor Rute Total & Bottleneck */}
          <section
            aria-live="polite"
            className="space-y-4 rounded-card border border-line bg-surface p-5"
          >
            {stops.length < 2 ? (
              <EmptyState
                title="Pilih minimal 2 titik tujuan"
                description="Tambahkan titik awal dan tujuan dari panel kiri untuk melihat analisis Chain-of-Barriers, skor rute total, dan peta jalur pejalan kaki."
              />
            ) : calculating && !activeRouteData ? (
              <p className="py-6 text-center text-base font-bold text-ink-muted">
                Menghitung skor rute &amp; mendeteksi rantai hambatan…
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
                      <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                        Skor Rute Total ({activeProfileName})
                      </p>
                      <p className="font-display text-2xl font-bold text-ink">
                        {activeRouteData.routeLabel.label}
                      </p>
                      <p className="text-sm text-ink-muted tabular-nums">
                        Total jarak ~
                        {activeRouteData.totalDistanceMeters >= 1000
                          ? `${(activeRouteData.totalDistanceMeters / 1000).toFixed(2)} km`
                          : `${activeRouteData.totalDistanceMeters} m`}{" "}
                        (±{activeRouteData.totalWalkMinutes} menit jalan kaki · mode{" "}
                        {activeRouteData.routingMode === "osrm"
                          ? "jalur pejalan kaki OSM"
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
                      <a
                        href={googleMapsMultiUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-voice-action="open_google_maps"
                        className="inline-flex min-h-11 items-center rounded-control border border-line-strong bg-canvas px-3.5 text-sm font-bold text-ink hover:bg-surface"
                      >
                        Buka di Google Maps
                      </a>
                    )}
                  </div>
                </div>

                {/* Daftar Bottleneck (Chain-of-Barriers) */}
                <div className="space-y-2.5">
                  <h2 className="font-display text-lg font-bold text-ink">
                    Deteksi Bottleneck &amp; Hambatan Rute (
                    {activeRouteData.bottlenecks.length})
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

          {/* Peta Rute */}
          <div className="h-[380px] overflow-hidden rounded-card border border-line bg-surface shadow-float sm:h-[440px]">
            <RoutePlannerMap
              routeData={activeRouteData}
              fallbackStops={stops}
            />
          </div>

          {/* Rincian per segmen */}
          {activeRouteData && activeRouteData.segments.length > 0 && (
            <section className="space-y-3 rounded-card border border-line bg-surface p-5">
              <h2 className="font-display text-lg font-bold text-ink">
                Rincian Segmen &amp; Titik Kunjungan
              </h2>
              <ol className="space-y-3">
                {activeRouteData.segments.map((seg) => (
                  <li
                    key={seg.index}
                    className="rounded-card border border-line bg-canvas p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-display text-base font-bold text-ink">
                        Segmen {seg.index}: {seg.fromName} → {seg.toName}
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
    </div>
  );
}
