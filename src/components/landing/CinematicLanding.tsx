"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_PROFILE_API,
  INITIAL_PLACE_CATEGORIES,
  getScoreLabel,
  PROFILES,
  type ProfileApiCode,
} from "@/config/scoring";
import { ScoreShapeIcon } from "@/components/ui";
import { VoiceToggleButton } from "@/components/a11y/VoiceToggleButton";
import type { MapPlaceMarker } from "@/components/map/LeafletMapCanvas";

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

const profileLabels: Record<ProfileApiCode, string> = {
  wheelchair: "Kursi roda",
  blind: "Tunanetra",
  deaf: "Tuli",
  elderly: "Lansia",
};

export function CinematicLanding() {
  const [profile, setProfile] =
    useState<ProfileApiCode>(DEFAULT_PROFILE_API);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [rawPlaces, setRawPlaces] = useState<MapPlaceMarker[]>([]);
  const [usingRealApi, setUsingRealApi] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [profileAnnouncement, setProfileAnnouncement] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/places?profile=${profile}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((json: { data?: MapPlaceMarker[] } | null) => {
        if (controller.signal.aborted) return;
        const apiPlaces = json?.data ?? [];
        if (apiPlaces.length > 0) {
          setUsingRealApi(true);
          setRawPlaces(apiPlaces);
          setSelectedId((prev) =>
            prev && apiPlaces.some((p) => p.id === prev)
              ? prev
              : (apiPlaces[0]?.id ?? null)
          );
          return;
        }
        return fetch("/mock/places.json", { signal: controller.signal })
          .then((res) => res.json())
          .then((mockJson: { data?: MapPlaceMarker[] }) => {
            if (!controller.signal.aborted) {
              setUsingRealApi(false);
              const list = mockJson.data ?? [];
              setRawPlaces(list);
              setSelectedId((prev) => prev ?? list[0]?.id ?? null);
            }
          });
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [profile]);

  useEffect(() => {
    const update = () => {
      const available =
        document.documentElement.scrollHeight - window.innerHeight;
      setScrollProgress(available > 0 ? (window.scrollY / available) * 100 : 0);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  useEffect(() => {
    const elements = document.querySelectorAll<HTMLElement>("[data-reveal]");
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) entry.target.classList.add("is-visible");
        });
      },
      { threshold: 0.16 }
    );
    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  const places = useMemo(() => {
    if (usingRealApi) return rawPlaces;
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
  }, [rawPlaces, profile, usingRealApi]);

  function handleProfileChange(next: ProfileApiCode) {
    setProfile(next);
    setProfileAnnouncement(
      `Menampilkan pratinjau untuk profil ${profileLabels[next].toLowerCase()}.`
    );
  }

  const mapSearchParams = new URLSearchParams({ profile });
  if (selectedCategory) {
    mapSearchParams.set("category", selectedCategory);
  }
  const mapExploreHref = `/map?${mapSearchParams.toString()}`;

  const selectedPlace =
    places.find((place) => place.id === selectedId) ?? places[0] ?? null;

  return (
    <div className="min-h-screen overflow-hidden bg-canvas text-ink">
      <div
        aria-hidden="true"
        className="fixed left-0 top-0 z-[70] h-1 bg-focus"
        style={{ width: `${scrollProgress}%` }}
      />
          <nav
            aria-label="Navigasi cepat beranda"
            className="relative z-30 mx-auto mt-4 flex w-[calc(100%-24px)] max-w-[1180px] items-center justify-between rounded-pill border border-line bg-surface/95 px-3 py-2 shadow-float backdrop-blur"
          >
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-control px-2 font-display text-base font-bold text-ink"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] bg-primary text-xs text-white">
                A
              </span>
              AksesKu
            </Link>
            <div className="hidden items-center gap-1 md:flex">
              <Link href="/" className="inline-flex min-h-11 items-center rounded-control px-3 text-sm font-bold text-primary">
                Beranda
              </Link>
              <Link href="/map" className="inline-flex min-h-11 items-center rounded-control px-3 text-sm text-ink-muted hover:bg-canvas">
                Peta
              </Link>
              <Link href="/places/new" className="inline-flex min-h-11 items-center rounded-control px-3 text-sm text-ink-muted hover:bg-canvas">
                Tambah lokasi
              </Link>
            </div>
            <div className="flex items-center gap-2">
              <VoiceToggleButton compact />
              <Link href="/login" className="hidden min-h-11 items-center rounded-control px-3 text-sm font-bold text-ink sm:inline-flex">
                Masuk
              </Link>
              <Link href="/register" className="inline-flex min-h-11 items-center rounded-[7px] bg-ink px-4 text-sm font-bold text-white">
                Gabung
              </Link>
            </div>
          </nav>

          <section className="px-4 pb-8 pt-14 text-center sm:px-8 sm:pt-16">
            <p className="mx-auto inline-flex min-h-8 items-center rounded-pill border border-line bg-surface px-3 text-xs font-bold text-primary">
              Peta aksesibilitas fasilitas publik
            </p>
            <h1 className="mx-auto mt-5 max-w-[850px] font-display text-[44px] font-bold leading-[0.96] tracking-[-0.035em] text-ink sm:text-[64px] lg:text-[76px]">
              Temukan tempat yang{" "}
              <span className="relative inline-block">
                lebih mudah
                <span className="absolute bottom-1 left-0 -z-10 h-3 w-full bg-focus/60" />
              </span>{" "}
              untukmu.
            </h1>
            <p className="mx-auto mt-5 max-w-[620px] text-base leading-7 text-ink-muted sm:text-lg">
              Bandingkan kondisi fasilitas berdasarkan kebutuhan kursi roda,
              tunanetra, tuli, atau lansia—langsung dari satu peta.
            </p>

            <div className="mx-auto mt-8 flex max-w-[820px] flex-col gap-2 rounded-[12px] border border-line bg-surface p-2 shadow-float sm:flex-row sm:items-center">
              <label className="flex min-h-12 flex-1 items-center border-b border-line px-3 text-left sm:border-b-0 sm:border-r">
                <span className="sr-only">Profil kebutuhan</span>
                <select
                  value={profile}
                  onChange={(event) =>
                    handleProfileChange(event.target.value as ProfileApiCode)
                  }
                  className="min-h-11 w-full rounded-control bg-transparent text-base font-bold text-ink"
                >
                  {PROFILES.map((item) => (
                    <option key={item.apiCode} value={item.apiCode}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex min-h-12 flex-1 items-center border-b border-line px-3 text-left sm:border-b-0 sm:border-r">
                <span className="sr-only">Jenis fasilitas</span>
                <select
                  value={selectedCategory}
                  onChange={(event) => setSelectedCategory(event.target.value)}
                  className="min-h-11 w-full rounded-control bg-transparent text-base text-ink"
                >
                  <option value="">Semua kategori fasilitas</option>
                  {INITIAL_PLACE_CATEGORIES.map((cat) => (
                    <option key={cat.slug} value={cat.slug}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </label>
              <Link
                href={mapExploreHref}
                className="inline-flex min-h-12 items-center justify-center rounded-[8px] bg-primary px-5 text-base font-bold text-white hover:bg-primary-hover sm:min-w-36"
              >
                Cari lokasi
              </Link>
            </div>
          </section>

          <section
            data-reveal
            className="reveal px-4 pb-12 sm:px-6 lg:px-10"
          >
            <div className="mx-auto max-w-[1180px]">
            <div className="relative h-[480px] overflow-hidden rounded-card border border-line bg-canvas shadow-float sm:h-[560px]">
              <div className="absolute inset-0">
                {places.length > 0 ? (
                  <LeafletMapCanvas
                    places={places}
                    selectedId={selectedId}
                    onSelectPlace={setSelectedId}
                  />
                ) : (
                  <div className="h-full bg-[url('/hero-1.jpg')] bg-cover bg-center opacity-45" />
                )}
              </div>
              <div className="pointer-events-none absolute inset-0 bg-white/10" />

              {selectedPlace && (
                <article
                  key={`${selectedPlace.id}-${profile}`}
                  className="landing-place-card absolute left-1/2 top-1/2 z-20 w-[240px] -translate-x-1/2 -translate-y-1/2 rounded-[12px] border border-line bg-surface p-2 shadow-float sm:left-auto sm:right-6 sm:top-6 sm:w-[280px] sm:translate-x-0 sm:translate-y-0"
                >
                  <div className="h-28 rounded-[8px] bg-primary-tint bg-[url('/hero-1.jpg')] bg-cover bg-center" />
                  <div className="px-1 pb-1 pt-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold leading-tight text-ink">
                          {selectedPlace.name}
                        </p>
                        <p className="mt-1 text-xs text-ink-muted">
                          {selectedPlace.category.name}
                        </p>
                      </div>
                      <span
                        className="inline-flex shrink-0 items-center gap-1 rounded-pill px-2.5 py-1 text-xs font-bold text-white"
                        style={{ backgroundColor: selectedPlace.color }}
                      >
                        <ScoreShapeIcon
                          icon={getScoreLabel(selectedPlace.score).icon}
                          size={13}
                        />
                        <span>
                          {selectedPlace.score !== null
                            ? Math.round(selectedPlace.score)
                            : "Belum ada"}
                        </span>
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-bold text-ink">
                      {selectedPlace.label}
                    </p>
                    <Link
                      href={
                        usingRealApi
                          ? `/places/${selectedPlace.id}?profile=${profile}`
                          : `/map?profile=${profile}`
                      }
                      className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-[6px] bg-ink text-sm font-bold text-white"
                    >
                      {usingRealApi ? "Lihat detail" : "Buka di peta"}
                    </Link>
                  </div>
                </article>
              )}

              <div
                role="radiogroup"
                aria-label="Pilih profil pratinjau peta"
                className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 gap-1.5 rounded-pill border border-line bg-surface p-1.5 shadow-float"
              >
                {PROFILES.map((item) => {
                  const isActive = profile === item.apiCode;
                  return (
                    <button
                      key={item.apiCode}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      onClick={() => handleProfileChange(item.apiCode)}
                      className={`min-h-11 rounded-pill px-3.5 text-sm font-bold ${
                        isActive
                          ? "bg-primary text-white"
                          : "text-ink hover:bg-canvas"
                      }`}
                    >
                      {profileLabels[item.apiCode]}
                    </button>
                  );
                })}
              </div>
              <p role="status" aria-live="polite" className="sr-only">
                {profileAnnouncement}
              </p>
            </div>
            </div>
          </section>

          <section className="grid grid-cols-2 gap-px border-y border-line bg-line sm:grid-cols-4">
            {[
              ["17", "kriteria penilaian"],
              ["4", "profil kebutuhan"],
              ["Dimoderasi", "alur kontribusi"],
              ["Bisa ditelusuri", "skor & bukti"],
            ].map(([value, label]) => (
              <div key={label} className="bg-canvas px-3 py-7 text-center">
                <p className="font-display text-2xl font-bold text-ink sm:text-3xl">
                  {value}
                </p>
                <p className="mt-1 text-xs text-ink-muted sm:text-sm">{label}</p>
              </div>
            ))}
          </section>

      <section className="bg-canvas px-5 py-24 sm:px-8 lg:px-16 lg:py-36">
        <div className="mx-auto max-w-[1180px]">
          <div
            data-reveal
            className="reveal grid gap-10 lg:grid-cols-[1fr_1fr] lg:items-end"
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
                Kenali sebelum berangkat
              </p>
              <h2 className="mt-4 max-w-xl font-display text-5xl font-bold leading-[0.96] tracking-tight text-ink sm:text-6xl">
                Satu fasilitas, kebutuhan yang berbeda.
              </h2>
            </div>
            <p className="max-w-xl text-base leading-8 text-ink-muted lg:justify-self-end">
              Kebutuhan kursi roda tidak sama dengan tunanetra atau tuli.
              AksesKu menimbang kriteria yang relevan dan tetap menampilkan data
              yang mendasarinya.
            </p>
          </div>

          <div className="mt-14 grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
            <div
              data-reveal
              className="reveal min-h-[460px] overflow-hidden rounded-card border border-line bg-primary-tint"
            >
              <div className="h-full min-h-[460px] bg-[url('/hero-1.jpg')] bg-cover bg-center">
                <div className="flex h-full min-h-[460px] items-end bg-gradient-to-t from-ink/75 to-transparent p-7">
                  <div className="text-white">
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-focus">
                      Contoh penilaian
                    </p>
                    <p className="mt-2 font-display text-3xl font-bold">
                      Fasilitas layanan kesehatan
                    </p>
                    <p className="mt-2 max-w-md text-sm leading-6 text-white/80">
                      Skor dapat ditelusuri ke kategori, item checklist,
                      kontributor, dan batas kelengkapan data.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid gap-4">
              {[
                ["01", "Pilih profil", "Ganti profil untuk melihat bobot fasilitas yang paling relevan."],
                ["02", "Telusuri fasilitas", "Baca kategori dan bukti dari penilaian yang sudah dimoderasi."],
                ["03", "Periksa batas data", "Kontributor, kelengkapan, dan pembaruan ditampilkan bersama skor."],
              ].map(([number, title, copy], index) => (
                <article
                  key={number}
                  data-reveal
                  className={`reveal reveal-delay-${index + 1} rounded-card border border-line bg-surface p-6`}
                >
                  <span className="text-xs font-bold text-primary">{number}</span>
                  <h3 className="mt-8 font-display text-2xl font-bold text-ink">
                    {title}
                  </h3>
                  <p className="mt-2 max-w-md text-sm leading-6 text-ink-muted">
                    {copy}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto grid max-w-[1180px] gap-14 px-5 py-24 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:px-10 lg:py-36">
          <div data-reveal className="reveal lg:sticky lg:top-28 lg:self-start">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
              Empat sudut pandang
            </p>
            <h2 className="mt-4 font-display text-5xl font-bold leading-[0.96] tracking-tight text-ink sm:text-6xl">
              Akses bukan pengalaman yang sama untuk semua orang.
            </h2>
            <p className="mt-5 max-w-lg text-base leading-8 text-ink-muted">
              Pilih profil untuk mengubah prioritas fasilitas yang ditimbang
              pada setiap lokasi.
            </p>
            <Link
              href="/map"
              className="mt-8 inline-flex min-h-12 items-center rounded-control bg-primary px-6 text-sm font-bold text-white"
            >
              Buka peta lengkap
            </Link>
          </div>

          <div className="divide-y divide-line border-y border-line">
            {[
              ["01", "Kursi roda", "Ramp, pintu, lift, toilet, ruang putar, dan parkir."],
              ["02", "Tunanetra", "Guiding block, penanda taktil, braille, suara, dan bantuan."],
              ["03", "Tuli", "Informasi visual, penanda jelas, dan dukungan komunikasi."],
              ["04", "Lansia", "Permukaan aman, handrail, kursi tunggu, dan lift."],
            ].map(([number, title, copy], index) => (
              <article
                key={number}
                data-reveal
                className={`reveal reveal-delay-${(index % 3) + 1} grid min-h-52 grid-cols-[44px_1fr] gap-5 py-8`}
              >
                <span className="pt-1 text-xs font-bold text-primary">{number}</span>
                <div>
                  <h3 className="font-display text-3xl font-bold text-ink">{title}</h3>
                  <p className="mt-3 max-w-xl text-base leading-7 text-ink-muted">{copy}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-ink text-white">
        <div className="mx-auto max-w-[1180px] px-5 py-24 sm:px-8 lg:px-10 lg:py-36">
          <div data-reveal className="reveal max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-focus">
              Dari pin sampai keputusan
            </p>
            <h2 className="mt-4 font-display text-5xl font-bold leading-[0.96] tracking-tight sm:text-7xl">
              Lihat, telusuri, lalu putuskan.
            </h2>
          </div>
          <div className="mt-16 grid gap-px border border-white/20 bg-white/20 md:grid-cols-3">
            {[
              ["Cari", "Temukan fasilitas berdasarkan nama, kategori, atau area peta."],
              ["Telusuri", "Buka skor, kategori prioritas, item checklist, dan pembaruan data."],
              ["Kontribusi", "Tambahkan penilaian yang akan diperiksa sebelum memengaruhi skor."],
            ].map(([title, copy], index) => (
              <article
                key={title}
                data-reveal
                className={`reveal reveal-delay-${(index % 3) + 1} min-h-72 bg-ink p-7 sm:p-9`}
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-pill border border-focus text-sm font-bold text-focus">
                  {index + 1}
                </span>
                <h3 className="mt-16 font-display text-3xl font-bold">{title}</h3>
                <p className="mt-3 leading-7 text-white/70">{copy}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-primary px-5 sm:px-8">
        <div
          data-reveal
          className="reveal mx-auto flex min-h-[620px] max-w-[1180px] flex-col items-center justify-center px-5 py-24 text-center text-white"
        >
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-focus">
            Mulai dari satu kunjungan
          </p>
          <h2 className="mt-4 max-w-4xl font-display text-5xl font-bold leading-[0.96] tracking-tight sm:text-7xl">
            Bantu petakan akses fasilitas publik.
          </h2>
          <p className="mt-5 max-w-2xl text-base leading-8 text-white/85">
            Jelajahi peta atau tambahkan penilaian yang akan diperiksa sebelum
            memengaruhi skor publik.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/map" className="inline-flex min-h-12 items-center rounded-control bg-surface px-6 text-sm font-bold text-primary">
              Jelajahi peta
            </Link>
            <Link href="/register" className="inline-flex min-h-12 items-center rounded-control border border-white px-6 text-sm font-bold text-white">
              Jadi kontributor
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
