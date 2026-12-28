"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  DEFAULT_PROFILE_API,
  INITIAL_PLACE_CATEGORIES,
  PROFILES,
  type ProfileApiCode,
} from "@/config/scoring";
import { computeBlindSpotHeatmap } from "@/lib/blindspot-heatmap";
import {
  buildVoiceConciergeReply,
  pickBestVoicePlace,
  type ParsedVoiceCommand,
} from "@/lib/voice-concierge";
import { useVoiceGuide } from "@/components/a11y/VoiceGuideProvider";
import { executeSharedGlobalVoiceCommand } from "@/components/a11y/GlobalVoiceControl";
import {
  Button,
  CheckIcon,
  EmptyState,
  PlaceListItem,
  ProfileIcon,
  ProfileSwitcher,
  SearchIcon,
  ToastAlert,
  XIcon,
} from "@/components/ui";
import type { HeaderUser } from "@/components/layout/SiteHeader";
import { AksesKuLogo } from "@/components/brand/AksesKuLogo";
import { SignOutButton } from "@/components/auth/SignOutButton";
import {
  isMapCluster,
  type MapAutoFit,
  type MapItem,
  type MapPlaceMarker,
} from "./map-types";
import { DEFAULT_MAP_ZOOM, INDONESIA_BBOX } from "./map-bbox";
import { FloatingPlaceInspector } from "./FloatingPlaceInspector";
import { MapLegend } from "./MapLegend";
import { MapPlaceCard } from "./MapPlaceCard";
import { PlaceQuickDetail } from "./PlaceQuickDetail";
import { VoiceConciergeButton } from "./VoiceConciergeButton";

const LeafletMapCanvas = dynamic(
  () =>
    import("./LeafletMapCanvas").then((mod) => ({
      default: mod.LeafletMapCanvas,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-canvas text-ink-muted">
        <div className="space-y-2 text-center">
          <div className="mx-auto h-9 w-9 animate-pulse rounded-pill bg-line" />
          <p className="text-sm font-bold text-ink">Memuat peta interaktif…</p>
        </div>
      </div>
    ),
  }
);

const API_PLACES_URL = "/api/places";
const API_CATEGORIES_URL = "/api/categories";
const PAGE_SIZE = 20;
const MAP_MARKER_LIMIT = 120;

type PlacesApiResponse = {
  data?: MapItem[];
  list?: MapPlaceMarker[];
  meta?: {
    total?: number;
    page?: number;
    pageSize?: number;
    hasMore?: boolean;
    mode?: "clusters" | "markers" | "search";
    truncated?: boolean;
    suggestion?: { id: string; name: string } | null;
  };
};

type CategoryOption = {
  id: string;
  slug: string;
  name: string;
};

type ProvinceOption = {
  slug: string;
  name: string;
  count: number;
  bbox: {
    minLng: number;
    minLat: number;
    maxLng: number;
    maxLat: number;
  } | null;
};

type SheetState = "collapsed" | "half" | "full";

export function AccessibilityMapExplorer({
  initialProfile = DEFAULT_PROFILE_API,
  initialCategory = "",
  initialProvince = "",
  initialQuery = "",
  user = null,
}: {
  initialProfile?: ProfileApiCode;
  initialCategory?: string;
  initialProvince?: string;
  initialQuery?: string;
  user?: HeaderUser;
}) {
  const router = useRouter();
  const { speak, stop, toggleEnabled } = useVoiceGuide();
  const [profile, setProfile] = useState<ProfileApiCode>(initialProfile);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [heatmapPanelOpen, setHeatmapPanelOpen] = useState(false);
  const pendingVoiceCommandRef = useRef<ParsedVoiceCommand | null>(null);

  // Jika masuk ke /map lewat perintah suara dari halaman lain (?voice=1), otomatis bacakan hasil terbaik
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("voice") === "1") {
      pendingVoiceCommandRef.current = {
        raw: initialQuery,
        action: "search",
        profile: initialProfile,
        category: initialCategory || undefined,
        query: initialQuery,
        preferAccessible: true,
        summaryText: "Menampilkan hasil pencarian suara.",
      };
      params.delete("voice");
      const qs = params.toString();
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`
      );
    }
  }, [initialCategory, initialProfile, initialQuery]);
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery.trim());
  const [category, setCategory] = useState(initialCategory);
  const [province, setProvince] = useState(initialProvince);
  const [categories, setCategories] = useState<CategoryOption[]>(() =>
    INITIAL_PLACE_CATEGORIES.map((c) => ({ id: c.slug, slug: c.slug, name: c.name }))
  );
  const [provinces, setProvinces] = useState<ProvinceOption[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/provinces", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { data?: ProvinceOption[] } | null) => {
        if (!controller.signal.aborted && Array.isArray(json?.data)) {
          setProvinces(json.data);
        }
      })
      .catch(() => {
        // Diamkan error; dropdown provinsi tetap aman dengan opsi "Semua provinsi".
      });
    return () => controller.abort();
  }, []);
  const [mapItems, setMapItems] = useState<MapItem[]>([]);
  const [listPlaces, setListPlaces] = useState<MapPlaceMarker[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [mapMode, setMapMode] = useState<"clusters" | "markers" | "search">(
    "clusters"
  );
  const [mapTruncated, setMapTruncated] = useState(false);
  const [nearestAutoFitKey, setNearestAutoFitKey] = useState<string | null>(null);
  const skipNextFetchRef = useRef(false);
  const [viewport, setViewport] = useState<{
    bbox: string;
    zoom: number;
  } | null>(() => ({
    bbox: INDONESIA_BBOX,
    zoom: DEFAULT_MAP_ZOOM,
  }));
  const [debouncedViewport, setDebouncedViewport] = useState<{
    bbox: string;
    zoom: number;
  } | null>(() => ({
    bbox: INDONESIA_BBOX,
    zoom: DEFAULT_MAP_ZOOM,
  }));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [sheetState, setSheetState] = useState<SheetState>("collapsed");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const [profileAnnouncement, setProfileAnnouncement] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const railProfileRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const mobileSheetToggleRef = useRef<HTMLButtonElement>(null);
  const mobileFilterBtnRef = useRef<HTMLButtonElement>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);
  const closingPlaceIdRef = useRef<string | null>(null);

  // Sinkronkan state filter ke URL (?profile=&category=&q=) agar bisa dibagikan/di-reload.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    params.set("profile", profile);
    if (category) {
      params.set("category", category);
    } else {
      params.delete("category");
    }
    if (province) {
      params.set("province", province);
    } else {
      params.delete("province");
    }
    if (debouncedQuery) {
      params.set("q", debouncedQuery);
    } else {
      params.delete("q");
    }
    const queryString = params.toString();
    const nextUrl = `${window.location.pathname}${queryString ? `?${queryString}` : ""}${window.location.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (currentUrl !== nextUrl) {
      window.history.replaceState(null, "", nextUrl);
    }
  }, [profile, category, province, debouncedQuery]);

  // Tutup panel filter mobile dengan Escape dan kembalikan fokus ke tombol pemicu.
  useEffect(() => {
    if (!mobileFiltersOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileFiltersOpen(false);
        mobileFilterBtnRef.current?.focus();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileFiltersOpen]);

  // Tutup bottom sheet daftar mobile dengan Escape dan kembalikan fokus ke pemicu.
  useEffect(() => {
    if (sheetState === "collapsed" || selectedId !== null) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setSheetState("collapsed");
        window.requestAnimationFrame(() => {
          mobileSheetToggleRef.current?.focus();
        });
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [sheetState, selectedId]);

  const handleRetry = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  }, []);

  const handleRetryMore = useCallback(() => {
    setLoadMoreError(null);
    setReloadTick((t) => t + 1);
  }, []);

  const heatmapAnalysis = useMemo(
    () =>
      showHeatmap
        ? computeBlindSpotHeatmap(mapItems, viewport?.zoom ?? 6)
        : null,
    [showHeatmap, mapItems, viewport?.zoom]
  );

  const selectedPlaceRef = useRef<MapPlaceMarker | null>(null);
  const visiblePlacesRef = useRef<MapPlaceMarker[]>([]);
  const profileRef = useRef<ProfileApiCode>(profile);
  const [searchSuggestion, setSearchSuggestion] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const pendingVoiceSuggestionRef = useRef<{
    id: string;
    name: string;
  } | null>(null);

function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistanceId(meters: number): string {
  if (meters < 1000) return `${Math.max(10, Math.round(meters / 10) * 10)} meter`;
  return `${(meters / 1000).toFixed(1).replace(".", ",")} kilometer`;
}

function bboxAround(lat: number, lng: number, radiusDeg = 0.045): string {
  const minLng = lng - radiusDeg;
  const minLat = lat - radiusDeg;
  const maxLng = lng + radiusDeg;
  const maxLat = lat + radiusDeg;
  return `${minLng.toFixed(5)},${minLat.toFixed(5)},${maxLng.toFixed(5)},${maxLat.toFixed(5)}`;
}

  const runNearestVoiceSearch = useCallback(
    async (
      cmd: ParsedVoiceCommand,
      origin: { lat: number; lng: number; label: string }
    ) => {
      const targetProfile = cmd.profile ?? profileRef.current;
      const targetCategory = cmd.category ?? "";
      const targetNameQuery =
        cmd.targetPhrase && !targetCategory ? cmd.targetPhrase : "";

      const params = new URLSearchParams({
        profile: targetProfile,
        bbox: bboxAround(origin.lat, origin.lng, 0.055),
        zoom: "15",
        pageSize: "40",
      });
      if (targetCategory) params.set("category", targetCategory);
      if (targetNameQuery) params.set("q", targetNameQuery);

      try {
        const res = await fetch(`/api/places?${params.toString()}`);
        if (!res.ok) throw new Error("fetch_failed");
        const json = (await res.json()) as {
          data?: MapItem[];
          list?: MapPlaceMarker[];
        };
        const candidates = (json.list ?? []).filter(
          (item): item is MapPlaceMarker => !isMapCluster(item)
        );
        if (candidates.length === 0) {
          speak(
            `Belum ditemukan fasilitas yang cocok di sekitar ${origin.label}. Coba perlebar area atau sebutkan kategori lain.`,
            { force: true }
          );
          return;
        }

        const withDistance = candidates
          .map((place) => ({
            place,
            distance: haversineMeters(
              origin.lat,
              origin.lng,
              place.lat,
              place.lng
            ),
          }))
          .sort((a, b) => {
            if (cmd.preferAccessible) {
              const scoreDiff = (b.place.score ?? -1) - (a.place.score ?? -1);
              if (Math.abs(scoreDiff) >= 10) return scoreDiff;
            }
            return a.distance - b.distance;
          });

        const best = withDistance[0];
        const filterWillChange =
          (cmd.profile !== undefined && cmd.profile !== profileRef.current) ||
          targetCategory !== category ||
          debouncedQuery !== "";
        if (filterWillChange) {
          skipNextFetchRef.current = true;
        }
        if (cmd.profile) setProfile(cmd.profile);
        setCategory(targetCategory);
        setQuery("");
        setDebouncedQuery("");
        setMapItems(withDistance.map((item) => item.place));
        setListPlaces(withDistance.map((item) => item.place));
        setTotal(withDistance.length);
        setHasMore(false);
        setMapMode("search");
        setNearestAutoFitKey(
          `nearest:${origin.lat.toFixed(4)},${origin.lng.toFixed(4)}|${targetCategory}|${targetNameQuery}|${Date.now()}`
        );
        setSelectedId(best.place.id);
        setError(null);
        setLoading(false);

        const scoreText =
          best.place.score === null
            ? "skor belum tersedia"
            : `skor ${Math.round(best.place.score)} dari 100, ${best.place.label}`;
        speak(
          `Ditemukan ${withDistance.length} lokasi di sekitar ${origin.label}. Terdekat: ${best.place.name}, jarak sekitar ${formatDistanceId(best.distance)}, ${scoreText}.`,
          { force: true }
        );
      } catch {
        speak(
          `Gagal mencari fasilitas di sekitar ${origin.label}. Periksa koneksi lalu coba lagi.`,
          { force: true }
        );
      }
    },
    [category, debouncedQuery, speak]
  );

  const handleVoiceCommand = useCallback(
    (cmd: ParsedVoiceCommand) => {
      if (cmd.action === "confirm_suggestion") {
        const suggested = pendingVoiceSuggestionRef.current;
        if (!suggested) return;
        pendingVoiceSuggestionRef.current = null;
        setSearchSuggestion(null);
        const nextCmd: ParsedVoiceCommand = {
          raw: suggested.name,
          action: "search",
          query: suggested.name,
          preferAccessible: false,
          summaryText: `Mencari ${suggested.name}.`,
        };
        pendingVoiceCommandRef.current = nextCmd;
        setCategory("");
        setQuery(suggested.name);
        setDebouncedQuery(suggested.name);
        setPage(1);
        setReloadTick((t) => t + 1);
        return;
      }

      if (cmd.action === "set_profile" && cmd.profile) {
        setProfile(cmd.profile);
        setPage(1);
        speak(cmd.summaryText, { force: true });
        return;
      }

      if (cmd.action === "page_action" && cmd.pageAction === "open_detail") {
        const target =
          selectedPlaceRef.current ?? visiblePlacesRef.current[0] ?? null;
        if (!target) {
          speak(
            "Belum ada tempat yang dipilih di peta. Sebutkan nama tempat atau kota yang ingin dicari terlebih dahulu.",
            { force: true }
          );
          return;
        }
        speak(`Membuka rincian ${target.name}.`, { force: true });
        router.push(`/places/${target.id}?profile=${profileRef.current}`);
        return;
      }

      if (cmd.action === "page_action" && cmd.pageAction === "add_to_route") {
        const target =
          selectedPlaceRef.current ?? visiblePlacesRef.current[0] ?? null;
        if (!target) {
          speak(
            "Belum ada tempat yang dipilih untuk dimasukkan ke rencana rute.",
            { force: true }
          );
          return;
        }
        speak(`Menambahkan ${target.name} ke rencana rute.`, { force: true });
        router.push(`/route?profile=${profileRef.current}&add=${target.id}`);
        return;
      }

      if (
        executeSharedGlobalVoiceCommand({
          cmd,
          router,
          speak,
          stop,
          toggleEnabled,
        })
      ) {
        return;
      }
      if (cmd.action === "toggle_heatmap") {
        setShowHeatmap((prev) => {
          const next = !prev;
          speak(
            next
              ? "Lapisan zona rawan dan area tanpa data diaktifkan."
              : "Lapisan zona rawan dan area tanpa data dimatikan.",
            { force: true }
          );
          return next;
        });
        setHeatmapPanelOpen(false);
        return;
      }
      if (cmd.action === "reset") {
        setQuery("");
        setDebouncedQuery("");
        setCategory("");
        setPage(1);
        setSelectedId(null);
        speak(cmd.summaryText, { force: true });
        return;
      }

      // 1. Jika pengguna meminta "[tempat] terdekat dari lokasi saya / sini"
      if (cmd.nearUserLocation) {
        if (typeof navigator === "undefined" || !navigator.geolocation) {
          speak(
            "Perangkat ini tidak mendukung GPS. Sebutkan nama kota atau tempat acuan, misalnya cari rumah sakit terdekat dari Stasiun Cilegon.",
            { force: true }
          );
          return;
        }
        speak(cmd.summaryText, { force: true });
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            void runNearestVoiceSearch(cmd, {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              label: "lokasi Anda",
            });
          },
          () => {
            speak(
              "Akses GPS belum diizinkan. Izinkan lokasi di browser, atau sebutkan nama kota atau tempat acuan.",
              { force: true }
            );
          },
          { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
        );
        return;
      }

      // 2. Jika pengguna meminta "[tempat] terdekat dari [lokasi acuan]" (mis. "dari Stasiun Cilegon")
      if (cmd.locationQuery && (cmd.category || cmd.targetPhrase)) {
        const anchorQuery = cmd.locationQuery;
        const targetCategory = cmd.category;
        void (async () => {
          try {
            const anchorRes = await fetch(
              `/api/places?q=${encodeURIComponent(anchorQuery)}&pageSize=3`
            );
            if (anchorRes.ok) {
              const anchorJson = (await anchorRes.json()) as {
                list?: MapPlaceMarker[];
              };
              const anchor = (anchorJson.list ?? []).find(
                (item) =>
                  !targetCategory || item.category.slug !== targetCategory
              );
              if (anchor) {
                await runNearestVoiceSearch(cmd, {
                  lat: anchor.lat,
                  lng: anchor.lng,
                  label: anchor.name,
                });
                return;
              }
            }
          } catch {
            // Fallback ke pencarian biasa di bawah
          }

          pendingVoiceCommandRef.current = cmd;
          if (cmd.profile) setProfile(cmd.profile);
          if (cmd.category !== undefined) setCategory(cmd.category);
          setQuery(cmd.query);
          setDebouncedQuery(cmd.query);
          setPage(1);
          setReloadTick((t) => t + 1);
        })();
        return;
      }

      pendingVoiceCommandRef.current = cmd;
      if (cmd.profile) {
        setProfile(cmd.profile);
      }
      if (cmd.category !== undefined) {
        setCategory(cmd.category);
      }
      setQuery(cmd.query);
      setDebouncedQuery(cmd.query);
      setPage(1);
      setReloadTick((t) => t + 1);
    },
    [router, runNearestVoiceSearch, speak, stop, toggleEnabled]
  );

  // Dengarkan perintah suara wake-word "Halo AksesKu" saat berada di /map
  useEffect(() => {
    function onGlobalVoiceEvent(event: Event) {
      const custom = event as CustomEvent<ParsedVoiceCommand>;
      if (custom.detail) {
        handleVoiceCommand(custom.detail);
      }
    }
    window.addEventListener("aksesku:voice-command", onGlobalVoiceEvent);
    return () =>
      window.removeEventListener("aksesku:voice-command", onGlobalVoiceEvent);
  }, [handleVoiceCommand]);

  const handleBoundsChange = useCallback((bbox: string, zoom: number) => {
    setViewport((prev) =>
      prev && prev.bbox === bbox && prev.zoom === zoom
        ? prev
        : { bbox, zoom }
    );
  }, []);

  // Debounce pencarian agar tidak membanjiri GET /api/places saat mengetik
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  // Debounce perubahan viewport peta (bbox + zoom) sebelum query server.
  useEffect(() => {
    if (!viewport) return;
    const timer = window.setTimeout(() => {
      setDebouncedViewport(viewport);
      setPage(1);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [viewport]);

  // Pintasan keyboard "/" untuk langsung fokus ke kolom cari (desktop)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA" &&
        document.activeElement?.tagName !== "SELECT"
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Muat kategori aktif dari GET /api/categories
  useEffect(() => {
    const controller = new AbortController();
    fetch(API_CATEGORIES_URL, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { data?: CategoryOption[] } | null) => {
        if (!controller.signal.aborted && json?.data && json.data.length > 0) {
          setCategories(json.data);
        }
      })
      .catch(() => {
        // Tetap gunakan daftar kategori awal dari config
      });
    return () => controller.abort();
  }, []);

  // Muat lokasi nyata dari GET /api/places. Peta memakai bbox viewport + zoom
  // (cluster di zoom rendah), daftar dipaginasi, dan pencarian `q` nasional.
  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }
    const controller = new AbortController();
    const isLoadMore = page > 1;

    async function fetchPlaces() {
      if (isLoadMore) {
        setLoadingMore(true);
        setLoadMoreError(null);
      } else {
        setLoading(true);
        setError(null);
        setLoadMoreError(null);
      }
      try {
        const params = new URLSearchParams({
          profile,
          page: String(page),
          pageSize: String(PAGE_SIZE),
          limit: String(MAP_MARKER_LIMIT),
        });
        if (debouncedQuery) params.set("q", debouncedQuery);
        if (category) params.set("category", category);
        if (province) params.set("province", province);
        if (!debouncedQuery && !province && debouncedViewport) {
          params.set("bbox", debouncedViewport.bbox);
          params.set("zoom", String(debouncedViewport.zoom));
        }

        // Biarkan browser/CDN memakai Cache-Control dari API; data peta publik
        // dan jarang berubah, jadi tidak perlu memaksa no-store di setiap fetch.
        const res = await fetch(`${API_PLACES_URL}?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error("Gagal memuat data lokasi.");
        }

        const json = (await res.json()) as PlacesApiResponse;
        if (controller.signal.aborted) return;

        const nextMapItems = Array.isArray(json.data) ? json.data : [];
        const nextList = Array.isArray(json.list)
          ? json.list
          : nextMapItems.filter(
              (item): item is MapPlaceMarker => !isMapCluster(item)
            );
        const nextTotal =
          typeof json.meta?.total === "number"
            ? json.meta.total
            : nextList.length;
        const nextSuggestion =
          nextTotal === 0 ? (json.meta?.suggestion ?? null) : null;

        setMapItems(nextMapItems);
        setSearchSuggestion(nextSuggestion);
        if (isLoadMore) {
          setListPlaces((prev) => {
            const seen = new Set(prev.map((place) => place.id));
            return [
              ...prev,
              ...nextList.filter((place) => !seen.has(place.id)),
            ];
          });
        } else {
          setListPlaces(nextList);
          const pendingVoice = pendingVoiceCommandRef.current;
          if (pendingVoice) {
            pendingVoiceCommandRef.current = null;
            const best = pickBestVoicePlace(
              nextList,
              pendingVoice.preferAccessible
            );
            setSelectedId(best?.id ?? null);
            if (!best && nextSuggestion) {
              pendingVoiceSuggestionRef.current = nextSuggestion;
              window.dispatchEvent(
                new CustomEvent("aksesku:voice-arm", {
                  detail: { durationMs: 12000 },
                })
              );
            } else {
              pendingVoiceSuggestionRef.current = null;
            }
            const reply = buildVoiceConciergeReply({
              total: nextTotal,
              bestPlace: best,
              profile,
              command: pendingVoice,
              suggestionName: nextSuggestion?.name ?? null,
            });
            speak(reply, { force: true });
          } else {
            setSelectedId((prev) => {
              if (!prev) return null;
              const stillVisible =
                nextList.some((place) => place.id === prev) ||
                nextMapItems.some(
                  (item) => !isMapCluster(item) && item.id === prev
                );
              return stillVisible ? prev : null;
            });
          }
        }
        setTotal(nextTotal);
        setHasMore(Boolean(json.meta?.hasMore));
        setMapMode(
          json.meta?.mode ?? (debouncedQuery ? "search" : "markers")
        );
        setMapTruncated(Boolean(json.meta?.truncated));
        setError(null);
        setLoadMoreError(null);
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (isLoadMore) {
          setLoadMoreError("Gagal memuat halaman berikutnya. Coba lagi.");
        } else {
          setMapItems([]);
          setListPlaces([]);
          setSelectedId(null);
          setTotal(0);
          setHasMore(false);
          setMapTruncated(false);
          setError("Peta tidak bisa dimuat. Periksa koneksi, lalu coba lagi.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    }

    void fetchPlaces();
    return () => controller.abort();
  }, [
    profile,
    debouncedQuery,
    category,
    province,
    debouncedViewport,
    page,
    reloadTick,
    speak,
  ]);

  const visiblePlaces = useMemo(() => {
    return [...listPlaces].sort((a, b) => {
      if (a.score === null && b.score === null) {
        return a.name.localeCompare(b.name);
      }
      if (a.score === null) return 1;
      if (b.score === null) return -1;
      return b.score - a.score;
    });
  }, [listPlaces]);

  const selectedPlace = useMemo(() => {
    if (!selectedId) return null;
    return (
      listPlaces.find((place) => place.id === selectedId) ??
      mapItems.find(
        (item): item is MapPlaceMarker =>
          !isMapCluster(item) && item.id === selectedId
      ) ??
      null
    );
  }, [listPlaces, mapItems, selectedId]);

  useEffect(() => {
    selectedPlaceRef.current = selectedPlace;
    visiblePlacesRef.current = visiblePlaces;
    profileRef.current = profile;
  }, [selectedPlace, visiblePlaces, profile]);

  const autoFit = useMemo<MapAutoFit | null>(() => {
    if (mapMode !== "search") return null;
    if (!debouncedQuery && !nearestAutoFitKey) return null;
    const placesForFit = mapItems.filter(
      (item): item is MapPlaceMarker => !isMapCluster(item)
    );
    if (placesForFit.length === 0) return null;
    return {
      key: nearestAutoFitKey ?? `search:${debouncedQuery}|${category}|${profile}|${total}`,
      places: placesForFit,
    };
  }, [debouncedQuery, nearestAutoFitKey, mapMode, mapItems, category, profile, total]);

  const remainingCount = Math.max(total - visiblePlaces.length, 0);

  const activeProfileName =
    PROFILES.find((p) => p.apiCode === profile)?.name ?? "Kursi roda";

  function handleSelectProfile(nextProfile: ProfileApiCode, name: string) {
    setProfile(nextProfile);
    setPage(1);
    setProfileAnnouncement(`Menampilkan skor untuk ${name.toLowerCase()}.`);
  }

  function handleMobileProfileChange(nextProfile: ProfileApiCode) {
    const name =
      PROFILES.find((item) => item.apiCode === nextProfile)?.name ?? "Kursi roda";
    handleSelectProfile(nextProfile, name);
  }

  function handleRailProfileKeyDown(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    index: number
  ) {
    let nextIndex: number | null = null;
    switch (event.key) {
      case "ArrowDown":
      case "ArrowRight":
        nextIndex = (index + 1) % PROFILES.length;
        break;
      case "ArrowUp":
      case "ArrowLeft":
        nextIndex = (index - 1 + PROFILES.length) % PROFILES.length;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = PROFILES.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    if (nextIndex === null) return;
    const next = PROFILES[nextIndex];
    handleSelectProfile(next.apiCode, next.name);
    railProfileRefs.current[nextIndex]?.focus();
  }

  const handleSelectPlace = useCallback((id: string) => {
    const active = document.activeElement;
    lastTriggerRef.current = active instanceof HTMLElement ? active : null;
    closingPlaceIdRef.current = id;
    setSelectedId(id);
    setSheetState("half");
  }, []);

  const handleClosePlace = useCallback(() => {
    const closingId = closingPlaceIdRef.current;
    setSelectedId(null);
    setSheetState("collapsed");
    window.requestAnimationFrame(() => {
      const trigger = lastTriggerRef.current;
      const isFocusableTrigger =
        trigger?.isConnected &&
        trigger.getClientRects().length > 0 &&
        trigger.matches(
          "button, a[href], input, select, textarea, summary, [tabindex]"
        );
      if (trigger && isFocusableTrigger) {
        trigger.focus();
        return;
      }

      if (window.matchMedia("(max-width: 1023px)").matches) {
        mobileSheetToggleRef.current?.focus();
        return;
      }

      const marker = closingId
        ? document.getElementById(`map-marker-${closingId}`)
        : null;
      if (marker instanceof HTMLElement) {
        marker.focus();
        return;
      }

      document.querySelector<HTMLElement>(".aksesku-map-container")?.focus();
    });
  }, []);

  function handleClearFilters() {
    setQuery("");
    setDebouncedQuery("");
    setCategory("");
    setProvince("");
    setSelectedId(null);
    setPage(1);
  }

  const provinceFocusBounds = useMemo(() => {
    if (!province) return null;
    const match = provinces.find((p) => p.slug === province);
    if (!match?.bbox) return null;
    return {
      key: `province:${match.slug}`,
      bounds: [
        [match.bbox.minLat, match.bbox.minLng],
        [match.bbox.maxLat, match.bbox.maxLng],
      ] as [[number, number], [number, number]],
    };
  }, [province, provinces]);

  function handleToggleHeatmap() {
    const next = !showHeatmap;
    setShowHeatmap(next);
    if (!next) setHeatmapPanelOpen(false);
  }

  function handleLoadMore() {
    if (loadingMore || !hasMore) return;
    setPage((prev) => prev + 1);
  }

  const sheetHeightClass =
    sheetState === "collapsed"
      ? "h-[72px]"
      : sheetState === "half"
        ? "h-[50dvh]"
        : "h-[min(78dvh,calc(100dvh-var(--header-height-mobile)-76px-env(safe-area-inset-bottom)))]";

  return (
    <div className="relative flex h-[calc(100dvh-var(--header-height-mobile)-68px-env(safe-area-inset-bottom))] w-full flex-col overflow-hidden bg-canvas lg:h-[calc(100dvh-68px-env(safe-area-inset-bottom))] lg:flex-row xl:h-screen">
      <h1 className="sr-only lg:hidden">Fasilitas publik</h1>
      {/* ====================================================================
          ZONA 1 — RAIL NAVIGASI & PROFIL KIRI (244px, khusus desktop)
         ==================================================================== */}
      <aside
        aria-label="Navigasi dan pemilih profil"
        className="hidden h-full w-[244px] shrink-0 flex-col justify-between border-r border-line bg-canvas p-3 lg:flex"
      >
        <div className="space-y-2.5 overflow-y-auto pr-0.5">
          {/* Header brand di rail */}
          <div className="flex items-center justify-between gap-2 px-1">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2.5 rounded-control no-underline"
            >
              <AksesKuLogo size={36} />
              <span className="flex flex-col leading-tight">
                <span className="font-display text-lg font-bold text-ink">
                  AksesKu
                </span>
                <span className="text-xs text-ink-muted">
                  Indonesia dapat diakses
                </span>
              </span>
            </Link>
          </div>

          {/* Kolom cari cepat dengan hint "/" */}
          <div className="relative">
            <label htmlFor="rail-search" className="sr-only">
              Cari nama tempat
            </label>
            <SearchIcon
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
            />
            <input
              ref={searchInputRef}
              id="rail-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari tempat…"
              className="min-h-11 w-full rounded-control border border-line bg-surface pl-9 pr-12 text-sm text-ink placeholder:text-ink-muted"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Hapus kata kunci"
                className="absolute right-0.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-control text-ink-muted hover:text-ink"
              >
                <XIcon size={14} />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-control border border-line bg-canvas px-1.5 py-0.5 text-xs font-bold text-ink-muted"
              >
                /
              </kbd>
            )}
          </div>

          {/* Pemilih Profil Kebutuhan */}
          <div className="space-y-1">
            <p
              id="rail-profile-label"
              className="px-2 text-xs font-bold text-ink-muted"
            >
              Profil kebutuhan
            </p>
            <div
              role="radiogroup"
              aria-labelledby="rail-profile-label"
              className="space-y-0.5"
            >
              {PROFILES.map((item, index) => {
                const active = item.apiCode === profile;
                return (
                  <button
                    key={item.apiCode}
                    ref={(element) => {
                      railProfileRefs.current[index] = element;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    tabIndex={active ? 0 : -1}
                    onClick={() => handleSelectProfile(item.apiCode, item.name)}
                    onKeyDown={(event) => handleRailProfileKeyDown(event, index)}
                    className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-control px-3 text-sm font-bold transition-colors ${
                      active
                        ? "border border-line bg-surface text-primary"
                        : "border border-transparent text-ink hover:bg-surface"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <ProfileIcon
                        profile={item.apiCode}
                        size={18}
                        className={active ? "text-primary" : "text-ink-muted"}
                      />
                      <span>{item.name}</span>
                    </span>
                    {active && <CheckIcon size={15} className="text-primary" />}
                  </button>
                );
              })}
            </div>
            <p role="status" aria-live="polite" className="sr-only">
              {profileAnnouncement}
            </p>
          </div>

          {/* Menu navigasi halaman */}
          <nav
            aria-label="Menu utama"
            className="space-y-0.5 border-t border-line pt-2"
          >
            <p className="px-2 pb-0.5 text-xs font-bold text-ink-muted">
              Menu
            </p>
            <Link
              href="/"
              className="flex min-h-11 items-center rounded-control px-3 text-sm font-bold text-ink hover:bg-surface"
            >
              Beranda
            </Link>
            <Link
              href={`/route?profile=${profile}`}
              className="flex min-h-11 items-center rounded-control px-3 text-sm font-bold text-ink hover:bg-surface"
            >
              Rencana rute
            </Link>
            <Link
              href="/places/new"
              className="flex min-h-11 items-center rounded-control px-3 text-sm font-bold text-ink hover:bg-surface"
            >
              Tambah lokasi
            </Link>
            {user && (
              <Link
                href="/me/submissions"
                className="flex min-h-11 items-center rounded-control px-3 text-sm font-bold text-ink hover:bg-surface"
              >
                Kontribusi saya
              </Link>
            )}
            {user?.role === "ADMIN" && (
              <Link
                href="/admin"
                className="flex min-h-11 items-center rounded-control px-3 text-sm font-bold text-ink hover:bg-surface"
              >
                Moderasi
              </Link>
            )}
            {user ? (
              <SignOutButton
                userName={user.name}
                title={`Keluar (${user.name || "Akun"})`}
                className="flex min-h-11 min-w-0 w-full items-center rounded-control px-3 text-left text-sm font-bold text-ink-muted hover:bg-surface hover:text-ink"
              >
                <span className="truncate">Keluar ({user.name || "Akun"})</span>
              </SignOutButton>
            ) : (
              <>
                <Link
                  href="/login"
                  className="flex min-h-11 items-center rounded-control px-3 text-sm font-bold text-primary hover:bg-primary-tint"
                >
                  Masuk
                </Link>
                <Link
                  href="/register"
                  className="flex min-h-11 items-center rounded-control px-3 text-sm font-bold text-ink hover:bg-surface"
                >
                  Daftar
                </Link>
              </>
            )}
          </nav>
        </div>

        {/* Kartu ajakan kontribusi di bawah rail */}
        <div className="mt-2 rounded-card border border-line bg-primary-tint p-2.5">
          <div className="flex items-center justify-between text-xs font-bold text-ink">
            <span>Kontribusi publik</span>
            <span className="text-primary">17 item</span>
          </div>
          <p className="mt-1 text-xs leading-snug text-ink-muted">
            Bantu lengkapi data fasilitas publik di sekitarmu dalam sekitar 3
            menit.
          </p>
          <Link
            href="/places/new"
            className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-control border border-line bg-surface px-3 text-sm font-bold text-primary hover:border-primary hover:bg-primary-tint"
          >
            Ajukan lokasi baru
          </Link>
        </div>
      </aside>

      {/* ====================================================================
          ZONA 2 — KOLOM FEED KARTU FASILITAS TENGAH (364px, desktop)
         ==================================================================== */}
      <section
        aria-label="Daftar fasilitas publik"
        className="hidden h-full w-[364px] shrink-0 flex-col border-r border-line bg-surface lg:flex"
      >
        {/* Header feed */}
        <div className="space-y-3 border-b border-line px-4 py-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="font-display text-lg font-bold leading-tight text-ink">
                Fasilitas publik
              </h1>
              <p aria-live="polite" className="text-xs text-ink-muted">
                {loading
                  ? "Memuat lokasi…"
                  : `${total.toLocaleString("id-ID")} tempat · ${activeProfileName}`}
              </p>
            </div>
          </div>

          <VoiceConciergeButton onCommand={handleVoiceCommand} />

          <div className="flex items-center gap-2">
            <label htmlFor="desktop-category" className="sr-only">
              Filter kategori
            </label>
            <div className="relative min-w-0 flex-1">
              <select
                id="desktop-category"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setPage(1);
                }}
                className="aksesku-select h-11 w-full appearance-none truncate rounded-control border border-line-strong bg-surface py-0 pl-3 pr-9 text-sm font-bold text-ink"
              >
                <option value="">Semua kategori</option>
                {categories.map((cat) => (
                  <option key={cat.slug} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
              >
                <path
                  d="M6 9l6 6 6-6"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            {(query || category || province) && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex min-h-11 shrink-0 items-center rounded-control border border-line-strong px-3 text-sm font-bold text-ink hover:bg-canvas"
              >
                Reset
              </button>
            )}
          </div>
          {provinces.length > 0 && (
            <div className="relative w-full">
              <select
                id="desktop-province"
                aria-label="Filter provinsi"
                value={province}
                onChange={(e) => {
                  setProvince(e.target.value);
                  setSelectedId(null);
                  setPage(1);
                }}
                className="aksesku-select h-11 w-full appearance-none truncate rounded-control border border-line-strong bg-surface py-0 pl-3 pr-9 text-sm font-bold text-ink"
              >
                <option value="">Semua provinsi</option>
                {provinces.map((prov) => (
                  <option key={prov.slug} value={prov.slug}>
                    {prov.name} ({prov.count.toLocaleString("id-ID")})
                  </option>
                ))}
              </select>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
              >
                <path
                  d="M6 9l6 6 6-6"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          )}
        </div>

        {/* Daftar kartu individual yang bisa di-scroll */}
        <div className="flex-1 space-y-3 overflow-y-auto bg-canvas/55 p-3.5">
          {error ? (
            <ToastAlert tone="error" title="Gagal memuat lokasi">
              <p>{error}</p>
              <div className="mt-3">
                <Button variant="secondary" onClick={handleRetry}>
                  Coba lagi
                </Button>
              </div>
            </ToastAlert>
          ) : loading ? (
            <div className="space-y-3" aria-label="Memuat daftar tempat">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-32 animate-pulse rounded-card border border-line bg-surface"
                />
              ))}
            </div>
          ) : visiblePlaces.length === 0 ? (
            <EmptyState
              title="Tidak ada tempat ditemukan"
              description={
                searchSuggestion
                  ? `Tidak ada hasil persis untuk "${query}". Apakah yang dimaksud "${searchSuggestion.name}"?`
                  : "Tidak ada tempat untuk pencarian ini. Coba ganti profil kebutuhan atau hapus kata kunci."
              }
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {searchSuggestion && (
                    <Button
                      variant="primary"
                      onClick={() => {
                        const targetName = searchSuggestion.name;
                        setSearchSuggestion(null);
                        setCategory("");
                        setQuery(targetName);
                        setDebouncedQuery(targetName);
                        setPage(1);
                      }}
                    >
                      Cari &ldquo;{searchSuggestion.name}&rdquo;
                    </Button>
                  )}
                  <Button variant="secondary" onClick={handleClearFilters}>
                    Hapus filter
                  </Button>
                </div>
              }
            />
          ) : (
            <>
              {visiblePlaces.map((place) => (
                <MapPlaceCard
                  key={place.id}
                  place={place}
                  profile={profile}
                  selected={place.id === selectedId}
                  onSelect={handleSelectPlace}
                />
              ))}
              {loadMoreError && (
                <div className="rounded-card border border-score-hard bg-score-hard-tint p-3 text-sm text-ink">
                  <p className="font-bold">{loadMoreError}</p>
                  <div className="mt-2">
                    <Button variant="secondary" onClick={handleRetryMore}>
                      Coba lagi
                    </Button>
                  </div>
                </div>
              )}
              {hasMore && (
                <div className="pt-1">
                  <Button
                    variant="secondary"
                    loading={loadingMore}
                    loadingLabel="Memuat halaman…"
                    onClick={handleLoadMore}
                    className="w-full"
                  >
                    Muat lebih banyak ({remainingCount.toLocaleString("id-ID")}{" "}
                    lagi)
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* ====================================================================
          ZONA 3 & 4 — KANVAS PETA + FLOATING INSPECTOR KANAN ATAS + MOBILE SHEET
         ==================================================================== */}
      <section
        aria-label="Peta interaktif fasilitas publik"
        className="relative flex-1 bg-canvas lg:p-3"
      >
        <div
          data-sheet-state={sheetState}
          className="aksesku-mobile-map-shell relative h-full w-full overflow-hidden lg:rounded-card lg:border lg:border-line"
        >
          {/* Kontrol mengambang khusus ponsel (ringkas 1 baris secara default agar peta tetap lega) */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[440] p-2 lg:hidden">
            <div className="aksesku-glass-float pointer-events-auto space-y-2 rounded-card border p-1.5">
              <div className="flex items-center gap-1.5">
                <div className="relative min-w-0 flex-1">
                  <label htmlFor="mobile-search" className="sr-only">
                    Cari nama tempat
                  </label>
                  <SearchIcon
                    size={18}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
                  />
                  <input
                    id="mobile-search"
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Cari nama tempat"
                    className="min-h-11 w-full rounded-control border border-line-strong bg-surface pl-9 pr-11 text-base text-ink placeholder:text-ink-muted"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      aria-label="Hapus pencarian"
                      className="absolute right-0 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-control text-ink-muted hover:text-ink"
                    >
                      <XIcon size={16} />
                    </button>
                  )}
                </div>

                <VoiceConciergeButton
                  onCommand={handleVoiceCommand}
                  compact={true}
                />

                <button
                  ref={mobileFilterBtnRef}
                  type="button"
                  aria-expanded={mobileFiltersOpen}
                  aria-controls="mobile-filter-panel"
                  onClick={() => setMobileFiltersOpen((prev) => !prev)}
                  className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-control border px-2.5 text-sm font-bold transition-colors ${
                    mobileFiltersOpen || category || showHeatmap
                      ? "border-primary bg-primary-tint text-primary"
                      : "border-line-strong bg-surface text-ink hover:bg-canvas"
                  }`}
                >
                  <ProfileIcon profile={profile} size={16} />
                  <span>Filter</span>
                  <span className="sr-only"> profil dan kategori</span>
                  {(category || showHeatmap) && (
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-pill bg-primary"
                    />
                  )}
                </button>
              </div>

              {mobileFiltersOpen && (
                <div
                  id="mobile-filter-panel"
                  className="max-h-[min(46dvh,360px)] space-y-2 overflow-y-auto overscroll-contain border-t border-line pt-2"
                >
                  <div className="flex items-center gap-2">
                    <label htmlFor="mobile-category" className="sr-only">
                      Filter kategori
                    </label>
                    <div className="relative min-w-0 flex-1">
                      <select
                        id="mobile-category"
                        value={category}
                        onChange={(e) => {
                          setCategory(e.target.value);
                          setPage(1);
                        }}
                        className="aksesku-select h-11 w-full appearance-none truncate rounded-control border border-line-strong bg-surface py-0 pl-3 pr-9 text-base font-bold text-ink"
                      >
                        <option value="">Semua kategori</option>
                        {categories.map((cat) => (
                          <option key={cat.slug} value={cat.slug}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
                      >
                        <path
                          d="M6 9l6 6 6-6"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                    {(query || category || province) && (
                      <button
                        type="button"
                        onClick={handleClearFilters}
                        className="inline-flex min-h-11 shrink-0 items-center rounded-control border border-line-strong px-3 text-sm font-bold text-ink hover:bg-canvas"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  {provinces.length > 0 && (
                    <div className="relative w-full">
                      <select
                        id="mobile-province"
                        aria-label="Filter provinsi"
                        value={province}
                        onChange={(e) => {
                          setProvince(e.target.value);
                          setSelectedId(null);
                          setPage(1);
                        }}
                        className="aksesku-select h-11 w-full appearance-none truncate rounded-control border border-line-strong bg-surface py-0 pl-3 pr-9 text-base font-bold text-ink"
                      >
                        <option value="">Semua provinsi</option>
                        {provinces.map((prov) => (
                          <option key={prov.slug} value={prov.slug}>
                            {prov.name} ({prov.count.toLocaleString("id-ID")})
                          </option>
                        ))}
                      </select>
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
                      >
                        <path
                          d="M6 9l6 6 6-6"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                  )}

                  <ProfileSwitcher
                    value={profile}
                    onChange={handleMobileProfileChange}
                    compact={true}
                    showHeading={false}
                  />

                  <button
                    type="button"
                    aria-pressed={showHeatmap}
                    onClick={handleToggleHeatmap}
                    className={`flex min-h-11 w-full items-center justify-between rounded-control border px-3 text-xs font-bold transition-colors ${
                      showHeatmap
                        ? "border-score-hard bg-score-hard-tint text-ink"
                        : "border-line-strong bg-surface text-ink hover:bg-canvas"
                    }`}
                  >
                    <span>Zona rawan dan area tanpa data</span>
                    <span>{showHeatmap ? "Aktif" : "Mati"}</span>
                  </button>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-score-hard bg-score-hard-tint px-2.5 py-2 text-sm text-ink"
                >
                  <span className="font-bold">Gagal memuat lokasi.</span>
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="inline-flex min-h-11 items-center rounded-control border border-line bg-surface px-3 text-sm font-bold text-primary hover:bg-primary-tint"
                  >
                    Coba lagi
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Peta Leaflet terang bersih */}
          <LeafletMapCanvas
            places={mapItems}
            selectedId={selectedId}
            onSelectPlace={handleSelectPlace}
            onBoundsChange={handleBoundsChange}
            autoFit={autoFit}
            focusBounds={provinceFocusBounds}
            showFloatingZoom={true}
            controlsBottomClass="!bottom-[98px] !right-2 sm:!right-3 lg:!bottom-7 lg:!right-4"
            showHeatmap={showHeatmap}
            heatmapZones={heatmapAnalysis?.zones ?? []}
          />

          {/* Toggle lapisan zona rawan dan ringkasan analitik wilayah (desktop kiri atas) */}
          <div className="pointer-events-none absolute left-4 top-4 z-[430] hidden max-w-[310px] space-y-2 lg:block">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={showHeatmap}
                onClick={handleToggleHeatmap}
                className={`aksesku-press pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-pill border px-4 text-sm font-bold transition-colors ${
                  showHeatmap
                    ? "border-score-hard bg-score-hard text-white shadow-float"
                    : "aksesku-glass-float text-ink hover:bg-primary-tint hover:text-primary"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-2.5 w-2.5 rounded-pill ${
                    showHeatmap ? "bg-surface" : "bg-score-hard"
                  }`}
                />
                <span>
                  {showHeatmap
                    ? "Lapisan zona rawan: aktif"
                    : "Lapisan zona rawan dan area tanpa data"}
                </span>
              </button>

              {showHeatmap && heatmapAnalysis && (
                <button
                  type="button"
                  aria-expanded={heatmapPanelOpen}
                  aria-controls="heatmap-analytics-panel"
                  onClick={() => setHeatmapPanelOpen((prev) => !prev)}
                  className="pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-card border border-line bg-surface px-3.5 text-sm font-bold text-ink shadow-float transition-colors hover:bg-primary-tint hover:text-primary"
                >
                  {heatmapPanelOpen ? "Tutup analitik" : "Lihat analitik"}
                </button>
              )}
            </div>

            {showHeatmap && heatmapAnalysis && (
              <div
                id="heatmap-analytics-panel"
                hidden={!heatmapPanelOpen}
                className="pointer-events-auto max-h-[calc(100dvh-10rem)] space-y-2.5 overflow-y-auto rounded-card border border-line bg-surface p-3.5 text-xs shadow-float"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-sm font-bold text-ink">
                    Analitik kesenjangan wilayah
                  </p>
                  <button
                    type="button"
                    onClick={() => setHeatmapPanelOpen(false)}
                    aria-label="Tutup ringkasan analitik"
                    className="-my-2 -mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-ink-muted hover:bg-canvas hover:text-ink"
                  >
                    <XIcon size={16} />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <div className="rounded-control border border-score-very bg-score-very-tint p-1.5">
                    <p className="text-xs font-bold text-ink-muted">Ramah</p>
                    <p className="font-display text-base font-bold text-ink tabular-nums">
                      {heatmapAnalysis.summary.friendlyZones}
                    </p>
                  </div>
                  <div className="rounded-control border border-score-limited bg-score-limited-tint p-1.5">
                    <p className="text-xs font-bold text-ink-muted">
                      Terbatas
                    </p>
                    <p className="font-display text-base font-bold text-ink tabular-nums">
                      {heatmapAnalysis.summary.limitedZones}
                    </p>
                  </div>
                  <div className="rounded-control border border-dashed border-score-hard bg-score-hard-tint p-1.5">
                    <p className="text-xs font-bold text-ink-muted">Rawan</p>
                    <p className="font-display text-base font-bold text-score-hard tabular-nums">
                      {heatmapAnalysis.summary.blindSpotZones}
                    </p>
                  </div>
                </div>

                <p className="leading-relaxed text-ink">
                  {heatmapAnalysis.summary.policyRecommendation}
                </p>
              </div>
            )}
          </div>

          {/* ZONA 4 — 2 Kartu Inspector Mengambang di kanan atas peta (desktop) */}
          {selectedPlace && (
            <div className="pointer-events-none absolute right-4 top-4 z-[450] hidden lg:block">
              <FloatingPlaceInspector
                place={selectedPlace}
                profile={profile}
                onClose={handleClosePlace}
              />
            </div>
          )}

          {/* Legenda ringkas di kiri bawah peta (tertutup default di semua ukuran layar) */}
          <div className="pointer-events-none absolute bottom-[98px] left-2 z-[420] space-y-2 sm:left-3 lg:bottom-7 lg:left-4">
            {mapTruncated && !loading && (
              <p className="pointer-events-auto max-w-[220px] rounded-card border border-line bg-surface px-3 py-2 text-xs font-bold text-ink shadow-float">
                Menampilkan {mapItems.length.toLocaleString("id-ID")} dari{" "}
                {total.toLocaleString("id-ID")} tempat di area ini. Perbesar
                peta untuk melihat sisanya.
              </p>
            )}
            <MapLegend />
          </div>
        </div>

        {/* BOTTOM SHEET PONSEL (diangkat tepat di atas BottomNavDock) */}
        <div
          className={`fixed inset-x-0 bottom-[calc(68px+env(safe-area-inset-bottom))] z-[500] flex flex-col rounded-t-sheet border-t border-line bg-surface shadow-sheet transition-[height] duration-200 lg:hidden ${sheetHeightClass}`}
        >
          {selectedPlace ? (
            <div className="flex h-full flex-col overflow-hidden rounded-t-sheet">
              <button
                type="button"
                onClick={() =>
                  setSheetState((prev) => (prev === "full" ? "half" : "full"))
                }
                aria-label={
                  sheetState === "full"
                    ? "Perkecil panel detail"
                    : "Perbesar panel detail"
                }
                className="flex min-h-11 w-full shrink-0 items-center justify-center pt-1"
              >
                <span className="h-1.5 w-12 rounded-pill bg-line-strong" />
              </button>
              <div className="flex-1 overflow-hidden">
                <PlaceQuickDetail
                  place={selectedPlace}
                  profile={profile}
                  onClose={handleClosePlace}
                />
              </div>
            </div>
          ) : (
            <>
              {sheetState === "collapsed" ? (
                <button
                  ref={mobileSheetToggleRef}
                  type="button"
                  onClick={() => setSheetState("half")}
                  aria-expanded={false}
                  aria-controls="mobile-place-list"
                  className="flex min-h-[72px] w-full shrink-0 flex-col items-center justify-center gap-1 px-4 text-left"
                >
                  <span className="h-1.5 w-12 rounded-pill bg-line-strong" />
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="min-w-0 truncate font-display text-base font-bold text-ink">
                      {loading
                        ? "Memuat lokasi…"
                        : `${total.toLocaleString("id-ID")} tempat · ${activeProfileName}`}
                    </span>
                    <span className="shrink-0 text-sm font-bold text-primary">
                      Lihat daftar
                    </span>
                  </div>
                </button>
              ) : (
                <div className="flex min-h-[72px] w-full shrink-0 flex-col justify-center gap-1 px-3 py-1.5">
                  <div
                    aria-hidden="true"
                    className="mx-auto h-1.5 w-12 rounded-pill bg-line-strong"
                  />
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="min-w-0 truncate font-display text-sm font-bold text-ink sm:text-base">
                      {loading
                        ? "Memuat lokasi…"
                        : `${total.toLocaleString("id-ID")} tempat · ${activeProfileName}`}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setSheetState((prev) =>
                            prev === "full" ? "half" : "full"
                          )
                        }
                        className="inline-flex min-h-11 items-center rounded-control border border-line-strong bg-surface px-2.5 text-sm font-bold text-ink hover:bg-canvas"
                      >
                        {sheetState === "full" ? "Perkecil" : "Perbesar"}
                      </button>
                      <button
                        ref={mobileSheetToggleRef}
                        type="button"
                        onClick={() => setSheetState("collapsed")}
                        aria-expanded={true}
                        aria-controls="mobile-place-list"
                        className="inline-flex min-h-11 items-center rounded-control border border-primary bg-primary-tint px-2.5 text-sm font-bold text-primary hover:bg-primary hover:text-white"
                      >
                        Tutup
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {sheetState !== "collapsed" && (
                <div
                  id="mobile-place-list"
                  className="flex-1 overflow-y-auto border-t border-line"
                >
                  {error ? (
                    <div className="p-4">
                      <ToastAlert tone="error" title="Gagal memuat lokasi">
                        <p>{error}</p>
                        <div className="mt-3">
                          <Button variant="secondary" onClick={handleRetry}>
                            Coba lagi
                          </Button>
                        </div>
                      </ToastAlert>
                    </div>
                  ) : loading ? (
                    <div
                      className="space-y-3 p-4"
                      aria-label="Memuat daftar tempat"
                    >
                      {[1, 2, 3].map((n) => (
                        <div
                          key={n}
                          className="h-24 animate-pulse rounded-card border border-line bg-surface"
                        />
                      ))}
                    </div>
                  ) : visiblePlaces.length === 0 ? (
                    <div className="p-4">
                      <EmptyState
                        title="Tidak ada tempat ditemukan"
                        description="Coba ganti profil atau hapus kata kunci pencarian."
                        action={
                          <Button variant="secondary" onClick={handleClearFilters}>
                            Hapus filter
                          </Button>
                        }
                      />
                    </div>
                  ) : (
                    <>
                      <ul>
                        {visiblePlaces.map((place) => (
                          <li key={place.id}>
                            <PlaceListItem
                              id={place.id}
                              name={place.name}
                              categoryName={place.category.name}
                              score={place.score}
                              dataLimited={place.data_limited}
                              contributorCount={place.contributor_count}
                              selected={place.id === selectedId}
                              onSelect={handleSelectPlace}
                            />
                          </li>
                        ))}
                      </ul>
                      {loadMoreError && (
                        <div className="mx-3 mb-3 rounded-card border border-score-hard bg-score-hard-tint p-3 text-sm text-ink">
                          <p className="font-bold">{loadMoreError}</p>
                          <div className="mt-2">
                            <Button variant="secondary" onClick={handleRetryMore}>
                              Coba lagi
                            </Button>
                          </div>
                        </div>
                      )}
                      {hasMore && (
                        <div className="p-3">
                          <Button
                            variant="secondary"
                            loading={loadingMore}
                            loadingLabel="Memuat halaman…"
                            onClick={handleLoadMore}
                            className="w-full"
                          >
                            Muat lebih banyak (
                            {remainingCount.toLocaleString("id-ID")} lagi)
                          </Button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
