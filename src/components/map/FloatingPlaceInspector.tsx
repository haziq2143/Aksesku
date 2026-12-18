"use client";

import Link from "next/link";
import { useEffect } from "react";
import {
  PROFILES,
  getScoreLabel,
  roundScore,
  type ProfileApiCode,
  type ScoreLabelKey,
} from "@/config/scoring";
import {
  ChevronRightIcon,
  HourglassIcon,
  MapPinIcon,
  ScoreShapeIcon,
  XIcon,
} from "@/components/ui";
import { ReadAloudButton } from "@/components/a11y/ReadAloudButton";
import type { MapPlaceMarker } from "./LeafletMapCanvas";

const SOLID_BG: Record<ScoreLabelKey, string> = {
  very_accessible: "bg-score-very",
  fairly_accessible: "bg-score-fair",
  limited: "bg-score-limited",
  hard_to_access: "bg-score-hard",
  unavailable: "bg-score-unavailable",
};

type FloatingPlaceInspectorProps = {
  place: MapPlaceMarker;
  profile: ProfileApiCode;
  onClose: () => void;
};

/**
 * 2 kartu mengambang di kanan atas kanvas peta (desktop).
 * Menampilkan data nyata dari marker GET /api/places tanpa mengarang isi checklist.
 */
export function FloatingPlaceInspector({
  place,
  profile,
  onClose,
}: FloatingPlaceInspectorProps) {
  const token = getScoreLabel(place.score);
  const rounded = place.score === null ? null : Math.round(roundScore(place.score));
  const profileName =
    PROFILES.find((p) => p.apiCode === profile)?.name ?? "Kursi roda";

  const spokenSummary =
    rounded === null
      ? `${place.name}, kategori ${place.category.name}. Untuk profil ${profileName.toLowerCase()}, data penilaian belum tersedia. Klik tombol Nilai tempat untuk menjadi kontributor pertama.`
      : `${place.name}, kategori ${place.category.name}. Untuk profil ${profileName.toLowerCase()}, skor ${rounded} dari 100, kategori ${token.label}. Berdasarkan ${place.contributor_count} kontributor terverifikasi.${place.data_limited ? " Perhatian, data masih terbatas." : ""} Buka tombol Lihat rincian untuk informasi lengkap.`;

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <aside
      aria-label={`Rincian cepat ${place.name}`}
      className="pointer-events-auto hidden w-[328px] flex-col gap-3 lg:flex"
    >
      {/* KARTU ATAS: Identitas lokasi, skor, kualitas data, & aksi */}
      <div className="rounded-card border border-line bg-surface p-4 shadow-float">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-13 w-13 shrink-0 flex-col items-center justify-center rounded-card text-white ${SOLID_BG[token.label_key]}`}
          >
            <ScoreShapeIcon icon={token.icon} size={18} />
            <span className="mt-0.5 font-display text-base font-bold leading-none tabular-nums">
              {rounded === null ? "—" : rounded}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-[17px] font-bold leading-snug text-ink">
              {place.name}
            </h2>
            <p className="truncate text-[13px] text-ink-muted">
              {place.category.name}
            </p>
            <p className="mt-0.5 text-[13px] font-bold text-ink">
              {token.label} · {profileName}
            </p>
          </div>
        </div>

        <div className="mt-3 space-y-2 border-t border-line pt-3">
          <div className="flex items-center gap-2 text-[13px] text-ink-muted">
            <MapPinIcon size={14} className="shrink-0 text-primary" />
            <span className="tabular-nums">
              {place.lat.toFixed(4)}, {place.lng.toFixed(4)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-muted">
            <span>{place.contributor_count} kontributor terverifikasi</span>
            {place.data_limited && (
              <span className="inline-flex items-center gap-1 rounded-pill border border-dashed border-ink-muted bg-canvas px-2 py-0.5 text-[12px] font-bold text-ink">
                <HourglassIcon size={12} />
                <span>Data terbatas</span>
              </span>
            )}
          </div>
        </div>

        <div className="mt-3.5 space-y-2">
          <ReadAloudButton
            text={spokenSummary}
            label="Bacakan ringkasan"
            className="w-full"
          />
          <div className="grid grid-cols-2 gap-2">
            <Link
              href={`/places/${place.id}?profile=${profile}`}
              className="inline-flex min-h-11 items-center justify-center rounded-control bg-primary px-3 text-sm font-bold text-white hover:bg-primary-hover"
            >
              Lihat rincian
            </Link>
            <Link
              href={`/places/${place.id}/contribute`}
              className="inline-flex min-h-11 items-center justify-center rounded-control border-2 border-primary bg-surface px-3 text-sm font-bold text-primary hover:bg-primary-tint"
            >
              Nilai tempat
            </Link>
          </div>
        </div>
      </div>

      {/* KARTU BAWAH: Status data & akses cepat rincian 17 kriteria */}
      <div className="rounded-card border border-line bg-surface p-4 shadow-float">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-ink">
              Status penilaian
            </h3>
            <p className="text-[12px] text-ink-muted">
              Profil aktif: {profileName}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <kbd className="rounded-control border border-line bg-canvas px-1.5 py-0.5 text-[11px] font-bold text-ink-muted">
              esc
            </kbd>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panel rincian tempat"
              className="inline-flex h-9 w-9 items-center justify-center rounded-control text-ink-muted hover:bg-canvas hover:text-ink"
            >
              <XIcon size={16} />
            </button>
          </div>
        </div>

        {place.score === null ? (
          <div className="rounded-control border border-dashed border-line-strong bg-canvas p-3 text-sm text-ink-muted">
            Belum ada penilaian disetujui untuk lokasi ini. Klik{" "}
            <strong className="text-ink">Nilai tempat</strong> untuk mengirim
            checklist 17 kriteria pertama.
          </div>
        ) : (
          <div className="space-y-2 rounded-control border border-line bg-canvas p-3 text-sm text-ink-muted">
            <p className="text-ink">
              Skor profil <strong className="font-bold">{profileName}</strong>:{" "}
              <strong className="font-display tabular-nums">
                {rounded}/100
              </strong>{" "}
              ({token.label}).
            </p>
            <p>
              Buka halaman rincian untuk memeriksa skor per kategori A–F,
              kelengkapan tiap kategori, dan daftar item yang perlu
              diperhatikan.
            </p>
          </div>
        )}

        <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
          <span className="text-[11px] text-ink-muted">
            Bukan sertifikasi resmi
          </span>
          <Link
            href={`/places/${place.id}?profile=${profile}`}
            className="inline-flex items-center gap-0.5 text-[13px] font-bold text-primary hover:underline"
          >
            <span>Rincian 17 kriteria</span>
            <ChevronRightIcon size={14} />
          </Link>
        </div>
      </div>
    </aside>
  );
}
