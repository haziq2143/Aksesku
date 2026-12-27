"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_PROFILE_API,
  INITIAL_PLACE_CATEGORIES,
  getScoreLabel,
  PROFILES,
  toDisplayScore,
  type ProfileApiCode,
} from "@/config/scoring";
import type { MapPlaceMarker } from "@/components/map/LeafletMapCanvas";
import type { HeaderUser } from "@/components/layout/SiteHeader";
import { CategoryIcon } from "@/components/map/CategoryIcon";
import { ChevronRightIcon, LinkButton, ProfileIcon } from "@/components/ui";

const LeafletMapCanvas = dynamic(
  () =>
    import("@/components/map/LeafletMapCanvas").then((mod) => ({
      default: mod.LeafletMapCanvas,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center bg-canvas text-sm font-bold text-ink-muted">
        Memuat peta…
      </div>
    ),
  }
);

const PROFILE_OFFSETS: Record<string, Record<ProfileApiCode, number>> = {
  "contoh-1": { wheelchair: 0, blind: -19, deaf: -10, elderly: -4 },
  "contoh-2": { wheelchair: 0, blind: 15, deaf: 12, elderly: 6 },
  "contoh-3": { wheelchair: 0, blind: -12, deaf: 28, elderly: 5 },
  "contoh-4": { wheelchair: 0, blind: 24, deaf: 32, elderly: 16 },
  "contoh-5": { wheelchair: 0, blind: 6, deaf: -18, elderly: 4 },
  "contoh-6": { wheelchair: 0, blind: -26, deaf: 18, elderly: 14 },
  "contoh-7": { wheelchair: 0, blind: -16, deaf: -8, elderly: 12 },
};

type CinematicLandingProps = {
  user: HeaderUser;
};

export function CinematicLanding({ user }: CinematicLandingProps) {
  const [profile, setProfile] =
    useState<ProfileApiCode>(DEFAULT_PROFILE_API);
  const [category, setCategory] = useState("");
  const [rawPlaces, setRawPlaces] = useState<MapPlaceMarker[]>([]);
  const [placesStatus, setPlacesStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [selectedId, setSelectedId] = useState<string | null>("contoh-1");

  const mapHref = `/map?profile=${profile}${
    category ? `&category=${encodeURIComponent(category)}` : ""
  }`;

  useEffect(() => {
    const controller = new AbortController();
    fetch("/mock/places.json", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Gagal memuat data simulasi.");
        return response.json();
      })
      .then((json: { data?: MapPlaceMarker[] }) => {
        if (controller.signal.aborted) return;
        setRawPlaces(json.data ?? []);
        setPlacesStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setPlacesStatus("error");
      });
    return () => controller.abort();
  }, []);

  // Scroll-reveal ringan untuk section di bawah fold (aman bagi prefers-reduced-motion).
  useEffect(() => {
    const targets = document.querySelectorAll<HTMLElement>("[data-reveal]");
    if (targets.length === 0) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced || typeof IntersectionObserver === "undefined") {
      targets.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -32px 0px" }
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const places = useMemo(() => {
    return rawPlaces.map((place) => {
      if (place.score === null) return place;
      const adjusted = Math.max(
        5,
        Math.min(98, place.score + (PROFILE_OFFSETS[place.id]?.[profile] ?? 0))
      );
      const token = getScoreLabel(adjusted);
      return {
        ...place,
        score: adjusted,
        label_key: token.label_key,
        label: token.label,
        color: token.color,
        icon: token.icon,
      };
    });
  }, [rawPlaces, profile]);

  const selectedPlace =
    places.find((place) => place.id === selectedId) ?? places[0] ?? null;

  function handleJumpToProfile() {
    const target = document.getElementById("landing-profile-select");
    if (!target) return;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "center",
    });
    window.setTimeout(() => {
      target.focus({ preventScroll: true });
    }, reduced ? 0 : 280);
  }

  return (
    <div className="min-h-screen overflow-hidden bg-canvas text-ink">
          <section className="px-4 pb-8 pt-10 text-center sm:px-8 sm:pt-12">
            <h1 className="aksesku-rise mx-auto max-w-4xl text-balance font-display text-2xl font-bold leading-tight text-ink sm:text-score">
              Temukan tempat yang lebih mudah untukmu.
            </h1>
            <p className="aksesku-rise aksesku-delay-1 mx-auto mt-4 max-w-prose text-base leading-normal text-ink-muted">
              Bandingkan kondisi fasilitas untuk pengguna kursi roda,
              tunanetra, tuli, atau lansia langsung dari satu peta.
            </p>

            <div className="aksesku-rise aksesku-delay-2 mx-auto mt-8 flex max-w-[820px] flex-col gap-2 rounded-[20px] border border-line/80 bg-surface p-2 shadow-float sm:flex-row sm:items-center">
              <div className="relative flex-1 border-b border-line text-left sm:border-b-0 sm:border-r">
                <label htmlFor="landing-profile-select" className="sr-only">
                  Profil kebutuhan
                </label>
                <select
                  id="landing-profile-select"
                  value={profile}
                  onChange={(event) =>
                    setProfile(event.target.value as ProfileApiCode)
                  }
                  className="aksesku-select aksesku-select-lg h-12 min-h-12 w-full appearance-none rounded-control bg-transparent pl-3 pr-9 text-base font-bold text-ink"
                >
                  {PROFILES.map((item) => (
                    <option key={item.apiCode} value={item.apiCode}>
                      {item.name}
                    </option>
                  ))}
                </select>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted"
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
              <div className="relative flex-1 border-b border-line text-left sm:border-b-0 sm:border-r">
                <label htmlFor="landing-category-select" className="sr-only">
                  Jenis fasilitas
                </label>
                <select
                  id="landing-category-select"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  className="aksesku-select aksesku-select-lg h-12 min-h-12 w-full appearance-none rounded-control bg-transparent pl-3 pr-9 text-base text-ink"
                >
                  <option value="">Semua fasilitas</option>
                  {INITIAL_PLACE_CATEGORIES.map((item) => (
                    <option key={item.slug} value={item.slug}>
                      {item.name}
                    </option>
                  ))}
                </select>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted"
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
              <Link
                href={mapHref}
                className="aksesku-press inline-flex min-h-12 items-center justify-center rounded-[14px] bg-primary px-5 text-base font-bold text-white shadow-xs hover:bg-primary-hover sm:min-w-32"
              >
                Cari fasilitas
              </Link>
            </div>

            {/* Akses cepat fitur unggulan AksesKu */}
            <div className="aksesku-rise aksesku-delay-3 mx-auto mt-5 flex max-w-[820px] flex-wrap items-center justify-center gap-2">
              <Link
                href={`/scanner?profile=${profile}`}
                className="aksesku-press inline-flex min-h-11 items-center gap-2 rounded-pill border border-line/80 bg-surface px-4 text-sm font-bold text-ink shadow-[var(--shadow-card)] transition-colors hover:border-primary hover:bg-primary-tint hover:text-primary"
              >
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-pill bg-score-very"
                />
                <span>Pemindai AR</span>
              </Link>
              <Link
                href={`/route?profile=${profile}`}
                className="aksesku-press inline-flex min-h-11 items-center gap-2 rounded-pill border border-line/80 bg-surface px-4 text-sm font-bold text-ink shadow-[var(--shadow-card)] transition-colors hover:border-primary hover:bg-primary-tint hover:text-primary"
              >
                <span>Rencana rute multi-titik</span>
              </Link>
              <Link
                href={`/map?profile=${profile}`}
                className="aksesku-press inline-flex min-h-11 items-center gap-2 rounded-pill border border-line/80 bg-surface px-4 text-sm font-bold text-ink shadow-[var(--shadow-card)] transition-colors hover:border-primary hover:bg-primary-tint hover:text-primary"
              >
                <span>Peta dan zona rawan</span>
              </Link>
            </div>
          </section>

          <section className="px-4 pb-12 sm:px-6 lg:px-10">
            <div className="mx-auto max-w-[1180px]">
            <p className="mb-3 rounded-card border border-dashed border-line-strong bg-surface px-4 py-2.5 text-sm text-ink-muted">
              <strong className="text-ink">Simulasi visual:</strong> peta dan
              kartu di bawah memakai data contoh fiktif untuk memperlihatkan
              cara kerja profil. Ini bukan data fasilitas nyata dan tidak
              memengaruhi skor publik.
            </p>
            <div className="relative">
              <div className="relative h-[320px] overflow-hidden rounded-card border border-line bg-canvas shadow-float sm:h-[380px] lg:h-[560px]">
                <div className="absolute inset-0">
                  {places.length > 0 ? (
                    <LeafletMapCanvas
                      places={places}
                      selectedId={selectedId}
                      onSelectPlace={setSelectedId}
                      controlsBottomClass="!bottom-7 !right-3"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-canvas px-6 text-center text-sm font-bold text-ink-muted">
                      {placesStatus === "loading"
                        ? "Memuat simulasi peta..."
                        : "Simulasi peta tidak dapat dimuat. Buka peta untuk melihat fasilitas nyata."}
                    </div>
                  )}
                </div>
                <p className="aksesku-glass-float pointer-events-none absolute left-3 top-3 z-30 rounded-pill border px-3 py-1.5 text-xs font-bold text-ink">
                  Data contoh (simulasi)
                </p>
              </div>

              <div className="aksesku-glass-float mt-3 grid grid-cols-2 gap-1 rounded-[18px] border p-1.5 sm:grid-cols-4 lg:absolute lg:bottom-4 lg:left-1/2 lg:z-20 lg:mt-0 lg:flex lg:-translate-x-1/2 lg:rounded-pill">
                {PROFILES.map((item) => (
                  <button
                    key={item.apiCode}
                    type="button"
                    onClick={() => setProfile(item.apiCode)}
                    aria-pressed={profile === item.apiCode}
                    className={`aksesku-press min-h-11 whitespace-nowrap rounded-pill px-4 text-sm font-bold ${
                      profile === item.apiCode
                        ? "bg-primary text-white shadow-xs"
                        : "text-ink hover:bg-primary-tint"
                    }`}
                  >
                    {item.name}
                  </button>
                ))}
              </div>

              {selectedPlace && (
                <article
                  key={`${selectedPlace.id}-${profile}`}
                  className="aksesku-glass-float aksesku-card-swap mt-3 rounded-card border p-3 lg:absolute lg:right-6 lg:top-6 lg:z-20 lg:mt-0 lg:w-[280px]"
                >
                  <div className="px-1 pb-1 pt-1">
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-primary-tint text-primary"
                      >
                        <CategoryIcon
                          slug={selectedPlace.category.slug}
                          size={18}
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-primary">
                          Data simulasi
                        </p>
                        <p className="truncate text-xs text-ink-muted">
                          {selectedPlace.category.name}
                        </p>
                      </div>
                      {selectedPlace.score !== null && (
                        <span className="ml-auto whitespace-nowrap rounded-pill bg-primary px-2 py-1 text-xs font-bold text-white">
                          Skor {toDisplayScore(selectedPlace.score)}
                        </span>
                      )}
                    </div>
                    <p className="mt-3 text-sm font-bold leading-tight text-ink">
                      {selectedPlace.name}
                    </p>
                    <Link
                      href={mapHref}
                      className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-control bg-ink text-sm font-bold text-white hover:bg-primary-hover"
                    >
                      Lihat fasilitas nyata di peta
                    </Link>
                  </div>
                </article>
              )}
            </div>
            </div>
          </section>

          <section className="grid grid-cols-2 gap-px border-y border-line bg-line sm:grid-cols-4">
            {[
              ["17", "kriteria penilaian"],
              ["4", "profil kebutuhan"],
              ["Dimoderasi", "alur kontribusi"],
              ["Bisa ditelusuri", "skor dan bukti"],
            ].map(([value, label]) => (
              <div key={label} className="bg-canvas px-3 py-7 text-center">
                <p className="font-display text-2xl font-bold text-ink">
                  {value}
                </p>
                <p className="mt-1 text-xs text-ink-muted sm:text-sm">{label}</p>
              </div>
            ))}
          </section>

      <section className="bg-canvas px-5 py-16 sm:px-8 lg:px-16 lg:py-24">
        <div data-reveal className="aksesku-reveal mx-auto max-w-[1180px]">
          <div className="grid gap-6 lg:grid-cols-[1fr_1fr] lg:items-end lg:gap-10">
            <div>
              <h2 className="max-w-xl font-display text-2xl font-bold leading-tight text-ink">
                Satu fasilitas, kebutuhan yang berbeda.
              </h2>
            </div>
            <p className="max-w-prose text-base leading-normal text-ink-muted lg:justify-self-end">
              Kebutuhan kursi roda tidak sama dengan tunanetra atau tuli.
              AksesKu menimbang kriteria yang relevan dan tetap menampilkan data
              yang mendasarinya.
            </p>
          </div>

          <div className="mt-10 grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
            <div className="relative min-h-[420px] overflow-hidden rounded-card border border-line bg-primary-tint">
              <Image
                src="/hero-1.jpg"
                alt="Ilustrasi fasilitas layanan kesehatan dengan jalur masuk dan area parkir"
                fill
                sizes="(min-width: 1024px) 45vw, 100vw"
                className="object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/40 to-transparent"
              />
              <div className="relative flex min-h-[420px] items-end p-6">
                <div className="text-white">
                  <p className="text-xs font-bold text-focus">
                    Ilustrasi fasilitas (data contoh)
                  </p>
                  <p className="mt-1.5 font-display text-xl font-bold leading-snug">
                    Fasilitas layanan kesehatan
                  </p>
                  <p className="mt-1.5 max-w-prose text-sm leading-normal text-white/90">
                    Skor dapat ditelusuri ke kategori, item checklist,
                    kontributor, dan batas kelengkapan data.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-4">
              <button
                type="button"
                onClick={handleJumpToProfile}
                className="aksesku-card-lift aksesku-surface-card aksesku-press flex w-full items-start gap-4 rounded-card p-6 text-left"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-primary-tint font-display text-lg font-bold text-primary"
                >
                  1
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-xl font-bold leading-snug text-ink">
                    Pilih profil
                  </span>
                  <span className="mt-1.5 block max-w-prose text-base leading-normal text-ink-muted">
                    Ganti profil untuk melihat bobot fasilitas yang paling relevan.
                  </span>
                  <span className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-primary">
                    <span>Pilih profil sekarang</span>
                    <ChevronRightIcon size={16} />
                  </span>
                </span>
              </button>

              <Link
                href={mapHref}
                className="aksesku-card-lift aksesku-surface-card aksesku-press flex items-start gap-4 rounded-card p-6 text-left no-underline"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-primary-tint font-display text-lg font-bold text-primary"
                >
                  2
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-xl font-bold leading-snug text-ink">
                    Telusuri fasilitas
                  </span>
                  <span className="mt-1.5 block max-w-prose text-base leading-normal text-ink-muted">
                    Baca kategori dan bukti dari penilaian yang sudah dimoderasi.
                  </span>
                  <span className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-primary">
                    <span>Buka peta fasilitas</span>
                    <ChevronRightIcon size={16} />
                  </span>
                </span>
              </Link>

              <Link
                href="/places/new"
                className="aksesku-card-lift aksesku-surface-card aksesku-press flex items-start gap-4 rounded-card p-6 text-left no-underline"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-primary-tint font-display text-lg font-bold text-primary"
                >
                  3
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-xl font-bold leading-snug text-ink">
                    Periksa batas data
                  </span>
                  <span className="mt-1.5 block max-w-prose text-base leading-normal text-ink-muted">
                    Kontributor, kelengkapan, dan pembaruan ditampilkan bersama skor.
                  </span>
                  <span className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-primary">
                    <span>Bantu lengkapi lokasi</span>
                    <ChevronRightIcon size={16} />
                  </span>
                </span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-surface">
        <div data-reveal className="aksesku-reveal mx-auto grid max-w-[1180px] gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14 lg:px-10 lg:py-24">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <h2 className="font-display text-2xl font-bold leading-tight text-ink">
              Akses bukan pengalaman yang sama untuk semua orang.
            </h2>
            <p className="mt-4 max-w-prose text-base leading-normal text-ink-muted">
              Pilih profil untuk mengubah prioritas fasilitas yang ditimbang
              pada setiap lokasi.
            </p>
            <LinkButton href={mapHref} className="mt-6">
              Jelajahi peta
            </LinkButton>
          </div>

          <div className="grid gap-3">
            {[
              ["wheelchair", "Kursi roda", "Ramp, pintu, lift, toilet, ruang putar, dan parkir."],
              ["blind", "Tunanetra", "Ubin pemandu, penanda taktil, braille, suara, dan bantuan."],
              ["deaf", "Tuli", "Informasi visual, penanda jelas, dan dukungan komunikasi."],
              ["elderly", "Lansia", "Permukaan aman, pegangan tangan, kursi tunggu, dan lift."],
            ].map(([profileCode, title, copy]) => (
              <article
                key={title}
                className="flex gap-4 rounded-card border border-line/75 bg-canvas/85 p-5 sm:gap-5"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-primary-tint text-primary"
                >
                  <ProfileIcon profile={profileCode as ProfileApiCode} size={22} />
                </span>
                <div>
                  <h3 className="font-display text-xl font-bold leading-snug text-ink">{title}</h3>
                  <p className="mt-1 max-w-prose text-base leading-normal text-ink-muted">{copy}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-ink text-white">
        <div data-reveal className="aksesku-reveal mx-auto max-w-[1180px] px-5 py-16 sm:px-8 lg:px-10 lg:py-24">
          <div className="max-w-3xl">
            <h2 className="font-display text-2xl font-bold leading-tight">
              Lihat, telusuri, lalu putuskan.
            </h2>
          </div>
          <div className="mt-10 grid gap-px border border-surface/20 bg-surface/20 md:grid-cols-3">
            {[
              ["Cari", "Temukan fasilitas berdasarkan nama, kategori, atau area peta."],
              ["Telusuri", "Buka skor, kategori prioritas, item checklist, dan pembaruan data."],
              ["Kontribusi", "Tambahkan penilaian yang akan diperiksa sebelum memengaruhi skor."],
            ].map(([title, copy]) => (
              <article
                key={title}
                className="min-h-48 bg-ink p-6 sm:p-8"
              >
                <h3 className="font-display text-xl font-bold leading-snug">{title}</h3>
                <p className="mt-2.5 max-w-prose text-base leading-normal text-white/85">{copy}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-primary px-5 pb-[calc(4.75rem+env(safe-area-inset-bottom))] sm:px-8 xl:pb-0">
        <div data-reveal className="aksesku-reveal mx-auto flex min-h-[420px] max-w-[1180px] flex-col items-center justify-center px-5 py-16 text-center text-white lg:py-24">
          <h2 className="max-w-3xl font-display text-2xl font-bold leading-tight sm:text-score">
            Bantu petakan akses fasilitas publik.
          </h2>
          <p className="mt-4 max-w-prose text-base leading-normal text-white/90">
            {user
              ? "Jelajahi peta atau tambahkan penilaian fasilitas yang belum lengkap di sekitarmu."
              : "Jelajahi peta atau daftar untuk menambahkan penilaian yang akan diperiksa sebelum memengaruhi skor publik."}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href={mapHref}
              className="inline-flex min-h-12 items-center rounded-control bg-surface px-6 text-base font-bold text-primary hover:bg-primary-tint"
            >
              Jelajahi peta
            </Link>
            {user ? (
              <Link
                href="/places/new"
                className="inline-flex min-h-12 items-center rounded-control border border-surface px-6 text-base font-bold text-white hover:bg-primary-hover"
              >
                Tambah lokasi
              </Link>
            ) : (
              <Link
                href="/register"
                className="inline-flex min-h-12 items-center rounded-control border border-surface px-6 text-base font-bold text-white hover:bg-primary-hover"
              >
                Daftar sebagai kontributor
              </Link>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
