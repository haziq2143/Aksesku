"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import {
  PROFILES,
  getScoreLabel,
  toDisplayScore,
  type ProfileApiCode,
  type ScoreLabelKey,
} from "@/config/scoring";
import {
  ChevronLeftIcon,
  DataQualityNote,
  ScoreBadge,
  ScoreShapeIcon,
  XIcon,
} from "@/components/ui";
import type { MapPlaceMarker } from "./LeafletMapCanvas";
import { CategoryIcon } from "./CategoryIcon";
import { getCategoryIconColor, getCategoryIconTint } from "./category-icons";

type PlaceQuickDetailProps = {
  place: MapPlaceMarker;
  profile: ProfileApiCode;
  onClose: () => void;
};

const HERO_TINT_BY_KEY: Record<ScoreLabelKey, string> = {
  very_accessible: "bg-score-very-tint border-score-very",
  fairly_accessible: "bg-score-fair-tint border-score-fair",
  limited: "bg-score-limited-tint border-score-limited",
  hard_to_access: "bg-score-hard-tint border-score-hard",
  unavailable: "bg-score-unavailable-tint border-score-unavailable border-dashed",
};

const HERO_ICON_BG: Record<ScoreLabelKey, string> = {
  very_accessible: "bg-score-very",
  fairly_accessible: "bg-score-fair",
  limited: "bg-score-limited",
  hard_to_access: "bg-score-hard",
  unavailable: "bg-score-unavailable",
};

export function PlaceQuickDetail({
  place,
  profile,
  onClose,
}: PlaceQuickDetailProps) {
  const token = getScoreLabel(place.score);
  const profileLabel =
    PROFILES.find((p) => p.apiCode === profile)?.name ?? "Kursi roda";
  const backButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    backButtonRef.current?.focus({ preventScroll: true });
  }, [place.id]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const roundedScore = toDisplayScore(place.score);

  return (
    <div
      role="region"
      aria-label={`Ringkasan ${place.name}`}
      className="flex h-full flex-col bg-surface"
    >
      {/* Header panel detail */}
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <button
          ref={backButtonRef}
          type="button"
          onClick={onClose}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-2.5 text-sm font-bold text-primary hover:bg-primary-tint"
        >
          <ChevronLeftIcon size={18} />
          <span>Kembali ke daftar</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label={`Tutup panel ringkasan ${place.name}`}
          className="inline-flex h-11 w-11 items-center justify-center rounded-control text-ink-muted hover:bg-canvas hover:text-ink"
        >
          <XIcon size={18} />
        </button>
      </div>

      {/* Isi ringkasan */}
      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-pill border border-line bg-canvas px-2.5 py-0.5 text-[13px] font-bold text-ink-muted">
            <span
              aria-hidden="true"
              className="inline-flex h-5 w-5 items-center justify-center rounded-full"
              style={{
                backgroundColor: getCategoryIconTint(place.category.slug),
                color: getCategoryIconColor(place.category.slug),
              }}
            >
              <CategoryIcon slug={place.category.slug} size={12} />
            </span>
            <span>{place.category.name}</span>
          </span>
          <h2 className="font-display text-[23px] font-bold leading-snug text-ink">
            {place.name}
          </h2>
          <p className="text-sm text-ink-muted">
            Profil aktif: <strong className="text-ink">{profileLabel}</strong>
          </p>
        </div>

        {/* Kartu skor besar */}
        <div
          className={`rounded-card border-2 p-4 ${HERO_TINT_BY_KEY[token.label_key]}`}
        >
          <div className="flex items-center gap-4">
            <div
              className={`flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-card text-white ${HERO_ICON_BG[token.label_key]}`}
            >
              <ScoreShapeIcon icon={token.icon} size={22} />
              {roundedScore !== null && (
                <span className="mt-0.5 font-display text-lg font-bold leading-none tabular-nums">
                  {roundedScore}
                </span>
              )}
            </div>
            <div className="min-w-0 space-y-1">
              <p className="font-display text-xl font-bold leading-tight text-ink">
                {token.label}
              </p>
              {roundedScore !== null ? (
                <p className="text-sm text-ink">
                  Skor <strong className="tabular-nums">{roundedScore}/100</strong> untuk{" "}
                  {profileLabel.toLowerCase()}
                </p>
              ) : (
                <p className="text-sm text-ink">
                  Belum ada checklist terverifikasi
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Indikator kualitas data jujur sesuai field marker GET /api/places */}
        {place.score === null ? (
          <DataQualityNote
            scoreAvailable={false}
            contributorCount={0}
            completeness={0}
            lastUpdated={null}
            dataLimited={true}
          />
        ) : (
          <div className="space-y-2 rounded-card border border-line bg-canvas p-3.5 text-sm text-ink-muted">
            <p className="font-bold text-ink">
              {place.contributor_count} kontributor terverifikasi
            </p>
            {place.data_limited && (
              <p>
                <strong className="text-ink">Data terbatas:</strong> skor masih
                bisa berubah setelah ada penilaian tambahan.
              </p>
            )}
          </div>
        )}

        <div className="rounded-card border border-line bg-canvas p-3.5 text-sm text-ink-muted">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-bold text-ink">Transparansi skor</span>
            <ScoreBadge score={place.score} variant="tint" size="sm" showNumber={false} />
          </div>
          <p className="max-w-prose">
            Skor ini dihitung dari checklist 17 kriteria yang diisi kontributor
            dan dimoderasi admin. Ini bukan sertifikasi resmi.
          </p>
        </div>
      </div>

      {/* Aksi bawah sticky */}
      <div className="flex flex-col gap-2.5 border-t border-line bg-surface p-4">
        <Link
          href={`/places/${place.id}?profile=${profile}`}
          data-voice-action="open_detail"
          className="inline-flex min-h-12 w-full items-center justify-center rounded-control bg-primary px-5 text-base font-bold text-white hover:bg-primary-hover"
        >
          Lihat rincian lengkap
        </Link>
        <Link
          href={`/places/${place.id}/contribute`}
          data-voice-action="contribute"
          className="inline-flex min-h-12 w-full items-center justify-center rounded-control border-2 border-primary bg-surface px-5 text-base font-bold text-primary hover:bg-primary-tint"
        >
          Nilai tempat ini
        </Link>
      </div>
    </div>
  );
}
