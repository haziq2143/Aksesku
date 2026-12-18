"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_PROFILE_API,
  INITIAL_PLACE_CATEGORIES,
  PROFILES,
  type ProfileApiCode,
} from "@/config/scoring";
import {
  Button,
  CheckIcon,
  EmptyState,
  MapPinIcon,
  PlaceListItem,
  ProfileIcon,
  ProfileSwitcher,
  SearchIcon,
  ToastAlert,
  XIcon,
} from "@/components/ui";
import type { HeaderUser } from "@/components/layout/SiteHeader";
import { useVoiceGuide } from "@/components/a11y/VoiceGuideProvider";
import { VoiceToggleButton } from "@/components/a11y/VoiceToggleButton";
import type { MapPlaceMarker } from "./LeafletMapCanvas";
import { FloatingPlaceInspector } from "./FloatingPlaceInspector";
import { MapLegend } from "./MapLegend";
import { MapPlaceCard } from "./MapPlaceCard";
import { PlaceQuickDetail } from "./PlaceQuickDetail";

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

type CategoryOption = {
  id: string;
  slug: string;
  name: string;
};

type SheetState = "collapsed" | "half" | "full";

export function AccessibilityMapExplorer({
  initialProfile = DEFAULT_PROFILE_API,
  initialCategory = "",
  user = null,
}: {
  initialProfile?: ProfileApiCode;
  initialCategory?: string;
  user?: HeaderUser;
}) {
  const [profile, setProfile] = useState<ProfileApiCode>(initialProfile);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [category, setCategory] = useState(initialCategory);
  const [categories, setCategories] = useState<CategoryOption[]>(() =>
    INITIAL_PLACE_CATEGORIES.map((c) => ({ id: c.slug, slug: c.slug, name: c.name }))
  );
  const [places, setPlaces] = useState<MapPlaceMarker[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sheetState, setSheetState] = useState<SheetState>("collapsed");
  const [reloadTick, setReloadTick] = useState(0);
  const [profileAnnouncement, setProfileAnnouncement] = useState("");
  const [selectionAnnouncement, setSelectionAnnouncement] = useState("");
  const { speak } = useVoiceGuide();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const desktopListRef = useRef<HTMLDivElement>(null);
  const mobileListRef = useRef<HTMLDivElement>(null);

  const handleRetry = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  }, []);

  // Debounce pencarian agar tidak membanjiri GET /api/places saat mengetik
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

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

  // Muat lokasi nyata dari GET /api/places?profile=...&q=...&category=...
  useEffect(() => {
    const controller = new AbortController();

    async function fetchPlaces() {
      try {
        const params = new URLSearchParams({ profile });
        if (debouncedQuery) params.set("q", debouncedQuery);
        if (category) params.set("category", category);

        const res = await fetch(`${API_PLACES_URL}?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error("Gagal memuat data lokasi.");
        }

        const json = (await res.json()) as { data?: MapPlaceMarker[] };
        if (controller.signal.aborted) return;

        const nextPlaces = json.data ?? [];
        setPlaces(nextPlaces);
        setSelectedId((prev) => {
          if (prev && nextPlaces.some((p) => p.id === prev)) {
            return prev;
          }
          return nextPlaces[0]?.id ?? null;
        });
        setError(null);
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError("Peta tidak bisa dimuat. Periksa koneksi, lalu coba lagi.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void fetchPlaces();
    return () => controller.abort();
  }, [profile, debouncedQuery, category, reloadTick]);

  const visiblePlaces = useMemo(() => {
    return [...places].sort((a, b) => {
      if (a.score === null && b.score === null) {
        return a.name.localeCompare(b.name);
      }
      if (a.score === null) return 1;
      if (b.score === null) return -1;
      return b.score - a.score;
    });
  }, [places]);

  const selectedPlace = useMemo(
    () => visiblePlaces.find((p) => p.id === selectedId) ?? null,
    [visiblePlaces, selectedId]
  );

  const activeProfileName =
    PROFILES.find((p) => p.apiCode === profile)?.name ?? "Kursi roda";

  function handleSelectProfile(nextProfile: ProfileApiCode, name: string) {
    setProfile(nextProfile);
    const msg = `Menampilkan skor untuk ${name.toLowerCase()}.`;
    setProfileAnnouncement(msg);
    speak(msg);
  }

  function handleSelectPlace(id: string) {
    setSelectedId(id);
    setSheetState("half");
    const found = visiblePlaces.find((p) => p.id === id);
    if (found) {
      const scoreText =
        found.score === null
          ? "data belum tersedia"
          : `skor ${Math.round(found.score)} dari 100, ${found.label}`;
      const msg = `Memilih ${found.name}, kategori ${found.category.name}, ${scoreText}. Gunakan tombol Rincian untuk halaman detail lengkap atau tekan Escape untuk menutup ringkasan.`;
      setSelectionAnnouncement(msg);
      speak(msg);
    }
  }

  function handleSkipToPlacesList() {
    if (typeof window !== "undefined" && window.innerWidth >= 1024) {
      desktopListRef.current?.focus();
    } else {
      setSelectedId(null);
      setSheetState("full");
      window.setTimeout(() => {
        mobileListRef.current?.focus();
      }, 60);
    }
  }

  function handleClearFilters() {
    setQuery("");
    setDebouncedQuery("");
    setCategory("");
  }

  function cycleMobileSheet() {
    setSheetState((prev) =>
      prev === "collapsed" ? "half" : prev === "half" ? "full" : "collapsed"
    );
  }

  const sheetHeightClass =
    sheetState === "collapsed"
      ? "h-[84px]"
      : sheetState === "half"
        ? "h-[56vh]"
        : "h-[84vh]";

  return (
    <div className="relative flex h-[calc(100vh-72px)] w-full flex-col overflow-hidden bg-canvas lg:h-screen lg:flex-row">
      {/* ====================================================================
          ZONA 1 — RAIL NAVIGASI & PROFIL KIRI (244px, khusus desktop)
         ==================================================================== */}
      <aside
        aria-label="Navigasi dan pemilih profil"
        className="hidden h-full w-[244px] shrink-0 flex-col justify-between border-r border-line bg-canvas p-3.5 lg:flex"
      >
        <div className="space-y-4 overflow-y-auto pr-0.5">
          {/* Header brand di rail */}
          <div className="flex items-center justify-between gap-2 px-1">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2.5 rounded-control no-underline"
            >
              <span
                aria-hidden="true"
                className="inline-flex h-9 w-9 items-center justify-center rounded-card bg-primary text-white"
              >
                <MapPinIcon size={18} />
              </span>
              <span className="flex flex-col leading-tight">
                <span className="font-display text-lg font-bold text-ink">
                  AksesKu
                </span>
                <span className="text-[12px] text-ink-muted">
                  Peta aksesibilitas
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
              className="min-h-11 w-full rounded-control border border-line bg-surface pl-9 pr-9 text-sm text-ink placeholder:text-ink-muted"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Hapus kata kunci"
                className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-control text-ink-muted hover:text-ink"
              >
                <XIcon size={14} />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-control border border-line bg-canvas px-1.5 py-0.5 text-[11px] font-bold text-ink-muted"
              >
                /
              </kbd>
            )}
          </div>

          {/* Pemilih Profil Kebutuhan */}
          <VoiceToggleButton fullWidth />

          <div className="space-y-1.5">
            <p
              id="rail-profile-label"
              className="px-2 text-[12px] font-bold text-ink-muted"
            >
              Profil kebutuhan
            </p>
            <div
              role="radiogroup"
              aria-labelledby="rail-profile-label"
              className="space-y-1"
            >
              {PROFILES.map((item) => {
                const active = item.apiCode === profile;
                return (
                  <button
                    key={item.apiCode}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => handleSelectProfile(item.apiCode, item.name)}
                    className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-control px-3 text-sm font-bold transition-colors ${
                      active
                        ? "border border-line bg-surface text-primary shadow-xs"
                        : "border border-transparent text-ink hover:bg-surface/70"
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
            className="space-y-1 border-t border-line pt-3"
          >
            <p className="px-2 pb-1 text-[12px] font-bold text-ink-muted">
              Menu
            </p>
            <Link
              href="/"
              className="flex min-h-11 items-center rounded-control px-3 text-sm font-bold text-ink hover:bg-surface/70"
            >
              Beranda
            </Link>
            <Link
              href="/places/new"
              className="flex min-h-11 items-center rounded-control px-3 text-sm font-bold text-ink hover:bg-surface/70"
            >
              Tambah lokasi
            </Link>
            {user && (
              <Link
                href="/me/submissions"
                className="flex min-h-11 items-center rounded-control px-3 text-sm font-bold text-ink hover:bg-surface/70"
              >
                Kontribusi saya
              </Link>
            )}
            {user?.role === "ADMIN" && (
              <Link
                href="/admin"
                className="flex min-h-11 items-center rounded-control px-3 text-sm font-bold text-ink hover:bg-surface/70"
              >
                Moderasi admin
              </Link>
            )}
            {user ? (
              <Link
                href="/api/auth/signout"
                className="flex min-h-11 items-center rounded-control px-3 text-sm font-bold text-ink-muted hover:bg-surface/70 hover:text-ink"
              >
                Keluar ({user.name || "Akun"})
              </Link>
            ) : (
              <Link
                href="/login"
                className="flex min-h-11 items-center rounded-control px-3 text-sm font-bold text-primary hover:bg-primary-tint"
              >
                Masuk / Daftar
              </Link>
            )}
          </nav>
        </div>

        {/* Kartu ajakan kontribusi di bawah rail */}
        <div className="mt-3 rounded-card border border-line bg-primary-tint p-3.5">
          <div className="flex items-center justify-between text-[12px] font-bold text-ink">
            <span>Kontribusi publik</span>
            <span className="text-primary">17 item</span>
          </div>
          <p className="mt-1.5 text-[13px] leading-snug text-ink-muted">
            Bantu lengkapi data fasilitas publik di sekitarmu dalam ~3 menit.
          </p>
          <Link
            href="/places/new"
            className="mt-3 inline-flex min-h-10 w-full items-center justify-center rounded-control bg-surface px-3 text-sm font-bold text-primary ring-1 ring-line hover:bg-primary hover:text-white"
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
                Fasilitas Publik
              </h1>
              <p aria-live="polite" className="text-[13px] text-ink-muted">
                {loading
                  ? "Memuat lokasi…"
                  : `${visiblePlaces.length} tempat · ${activeProfileName}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="desktop-category" className="sr-only">
              Filter kategori
            </label>
            <select
              id="desktop-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="min-h-11 flex-1 rounded-control border border-line-strong bg-surface px-3 text-sm font-bold text-ink"
            >
              <option value="">Semua kategori</option>
              {categories.map((cat) => (
                <option key={cat.slug} value={cat.slug}>
                  {cat.name}
                </option>
              ))}
            </select>
            {(query || category) && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex min-h-11 shrink-0 items-center rounded-control border border-line-strong px-3 text-sm font-bold text-ink hover:bg-canvas"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Daftar kartu individual yang bisa di-scroll */}
        <div
          id="desktop-places-list"
          ref={desktopListRef}
          tabIndex={-1}
          aria-label="Daftar teks fasilitas publik"
          className="flex-1 space-y-3 overflow-y-auto bg-canvas/55 p-3.5"
        >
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
              description="Tidak ada tempat untuk pencarian ini. Coba ganti profil kebutuhan atau hapus kata kunci."
              action={
                <Button variant="secondary" onClick={handleClearFilters}>
                  Hapus filter
                </Button>
              }
            />
          ) : (
            visiblePlaces.map((place) => (
              <MapPlaceCard
                key={place.id}
                place={place}
                profile={profile}
                selected={place.id === selectedId}
                onSelect={handleSelectPlace}
              />
            ))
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
        <div className="relative h-full w-full overflow-hidden lg:rounded-card lg:border lg:border-line">
          {/* Tautan skip khusus keyboard & screen reader agar tidak terjebak di marker peta */}
          <button
            type="button"
            onClick={handleSkipToPlacesList}
            className="skip-link"
          >
            Lewati peta ke daftar tempat
          </button>

          {/* Pengumuman aria-live saat tempat dipilih */}
          <p role="status" aria-live="polite" className="sr-only">
            {selectionAnnouncement}
          </p>

          {/* Kontrol mengambang khusus ponsel */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 p-3 lg:hidden">
            <div className="pointer-events-auto space-y-2 rounded-card border border-line bg-surface/95 p-2.5 shadow-float backdrop-blur-xs">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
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
                    className="min-h-11 w-full rounded-control border border-line-strong bg-surface pl-9 pr-9 text-base text-ink placeholder:text-ink-muted"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      aria-label="Hapus pencarian"
                      className="absolute right-0.5 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center text-ink-muted"
                    >
                      <XIcon size={16} />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleSkipToPlacesList}
                  className="inline-flex min-h-11 shrink-0 items-center rounded-control border border-primary bg-primary-tint px-3 text-sm font-bold text-primary"
                >
                  Daftar ({visiblePlaces.length})
                </button>
              </div>

              <ProfileSwitcher
                value={profile}
                onChange={setProfile}
                compact={true}
                showHeading={false}
              />
            </div>
          </div>

          {/* Peta Leaflet terang bersih */}
          <LeafletMapCanvas
            places={visiblePlaces}
            selectedId={selectedId}
            onSelectPlace={handleSelectPlace}
            showFloatingZoom={true}
          />

          {/* ZONA 4 — 2 Kartu Inspector Mengambang di kanan atas peta (desktop) */}
          {selectedPlace && (
            <div className="pointer-events-none absolute right-4 top-4 z-[450]">
              <FloatingPlaceInspector
                place={selectedPlace}
                profile={profile}
                onClose={() => setSelectedId(null)}
              />
            </div>
          )}

          {/* Legenda ringkas di kiri bawah peta */}
          <div className="pointer-events-none absolute bottom-24 left-3 z-[420] lg:bottom-4 lg:left-4">
            <MapLegend />
          </div>
        </div>

        {/* BOTTOM SHEET PONSEL (3 posisi: tertutup / setengah / penuh) */}
        <div
          className={`fixed inset-x-0 bottom-0 z-[500] flex flex-col rounded-t-sheet border-t border-line bg-surface shadow-sheet transition-[height] duration-200 lg:hidden ${sheetHeightClass}`}
        >
          {selectedPlace ? (
            <div className="flex h-full flex-col overflow-hidden rounded-t-sheet">
              <button
                type="button"
                onClick={cycleMobileSheet}
                aria-label="Ubah tinggi panel detail"
                className="flex min-h-8 w-full shrink-0 items-center justify-center pt-2"
              >
                <span className="h-1.5 w-12 rounded-pill bg-line-strong" />
              </button>
              <div className="flex-1 overflow-hidden">
                <PlaceQuickDetail
                  place={selectedPlace}
                  profile={profile}
                  onClose={() => {
                    setSelectedId(null);
                    setSheetState("collapsed");
                  }}
                />
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={cycleMobileSheet}
                aria-expanded={sheetState !== "collapsed"}
                className="flex min-h-[82px] w-full shrink-0 flex-col items-center justify-center gap-1.5 px-4 text-left"
              >
                <span className="h-1.5 w-12 rounded-pill bg-line-strong" />
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="font-display text-base font-bold text-ink">
                    {loading
                      ? "Memuat lokasi…"
                      : `${visiblePlaces.length} tempat · ${activeProfileName}`}
                  </span>
                  <span className="text-sm font-bold text-primary">
                    {sheetState === "collapsed" ? "Lihat daftar" : "Tutup"}
                  </span>
                </div>
              </button>

              {sheetState !== "collapsed" && (
                <div
                  id="mobile-places-list"
                  ref={mobileListRef}
                  tabIndex={-1}
                  aria-label="Daftar teks fasilitas publik"
                  className="flex-1 overflow-y-auto border-t border-line"
                >
                  {visiblePlaces.length === 0 ? (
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
