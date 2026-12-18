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
  DataQualityNote,
  MapPinIcon,
  ScoreShapeIcon,
  XIcon,
} from "@/components/ui";
import type { MapPlaceMarker } from "./LeafletMapCanvas";

const SOLID_BG: Record<ScoreLabelKey, string> = {
  very_accessible: "bg-score-very",
  fairly_accessible: "bg-score-fair",
  limited: "bg-score-limited",
  hard_to_access: "bg-score-hard",
  unavailable: "bg-score-unavailable",
};

type TimelineItem = {
  code: string;
  title: string;
  status: "yes" | "partial" | "no";
  detail: string;
};

// Cuplikan item checklist per profil untuk pratinjau kartu inspector (TODO: ganti dari getPlaceDetail)
const INSPECTOR_ITEMS: Record<ProfileApiCode, TimelineItem[]> = {
  wheelchair: [
    { code: "A1", title: "Jalur tanpa tangga / ramp", status: "yes", detail: "Ramp landai di pintu utama" },
    { code: "B1", title: "Lift / layanan lantai dasar", status: "yes", detail: "Akses datar ke ruang layanan" },
    { code: "C1", title: "Toilet aksesibel & ruang putar", status: "partial", detail: "Tersedia, ruang putar agak sempit" },
  ],
  blind: [
    { code: "D1", title: "Guiding block menerus", status: "no", detail: "Belum tersedia dari area luar" },
    { code: "B2", title: "Tombol lift taktil / suara", status: "partial", detail: "Huruf timbul ada, tanpa suara" },
    { code: "F1", title: "Petugas siap membantu", status: "yes", detail: "Petugas di meja depan aktif" },
  ],
  deaf: [
    { code: "D3", title: "Informasi visual layanan", status: "partial", detail: "Layar antrean ada di loket utama" },
    { code: "D2", title: "Penanda jelas & kontras", status: "yes", detail: "Papan arah mudah dibaca" },
    { code: "F1", title: "Dukungan komunikasi petugas", status: "yes", detail: "Tersedia bantuan tertulis" },
  ],
  elderly: [
    { code: "A3", title: "Permukaan jalur rata & aman", status: "yes", detail: "Lantai tidak licin" },
    { code: "C3", title: "Pegangan / handrail toilet", status: "yes", detail: "Handrail terpasang kokoh" },
    { code: "F2", title: "Kursi tunggu & kursi roda", status: "yes", detail: "Kursi tunggu memadai" },
  ],
};

type FloatingPlaceInspectorProps = {
  place: MapPlaceMarker;
  profile: ProfileApiCode;
  onClose: () => void;
};

/**
 * 2 kartu mengambang di kanan atas kanvas peta (desktop), meniru pola kartu
 * ringkasan + kartu rincian bertombol `esc` & `×` dari referensi workspace.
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
  const checklistPreview = INSPECTOR_ITEMS[profile];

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

          <DataQualityNote
            scoreAvailable={place.score !== null}
            contributorCount={place.contributor_count}
            completeness={place.score === null ? 0 : place.data_limited ? 0.35 : 0.88}
            lastUpdated={place.score === null ? null : "2026-12-16T09:00:00+07:00"}
            dataLimited={place.data_limited}
            showExplanation={false}
          />
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-2">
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

      {/* KARTU BAWAH: Rincian checklist profil (dengan tombol esc & x) */}
      <div className="rounded-card border border-line bg-surface p-4 shadow-float">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-ink">
              Sorotan checklist
            </h3>
            <p className="text-[12px] text-ink-muted">
              Prioritas profil {profileName.toLowerCase()}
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
            <strong className="text-ink">Nilai tempat</strong> untuk menjadi
            kontributor pertama.
          </div>
        ) : (
          <ol className="relative ml-2 space-y-3 border-l-2 border-line pl-4">
            {checklistPreview.map((item) => {
              const dotClass =
                item.status === "yes"
                  ? "bg-score-very"
                  : item.status === "partial"
                    ? "bg-score-limited"
                    : "bg-score-hard";
              const statusText =
                item.status === "yes"
                  ? "Tersedia"
                  : item.status === "partial"
                    ? "Sebagian"
                    : "Tidak ada";

              return (
                <li key={item.code} className="relative">
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[22px] top-1 h-2.5 w-2.5 rounded-full ring-2 ring-surface ${dotClass}`}
                  />
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-sm font-bold leading-snug text-ink">
                      <span className="mr-1 text-primary">{item.code}</span>
                      {item.title}
                    </p>
                    <span className="shrink-0 text-[12px] font-bold text-ink-muted">
                      {statusText}
                    </span>
                  </div>
                  <p className="text-[12px] text-ink-muted">{item.detail}</p>
                </li>
              );
            })}
          </ol>
        )}

        <div className="mt-3.5 flex items-center justify-between border-t border-line pt-3">
          <span className="text-[11px] text-ink-muted">
            Bukan sertifikasi resmi
          </span>
          <Link
            href={`/places/${place.id}?profile=${profile}`}
            className="inline-flex items-center gap-0.5 text-[13px] font-bold text-primary hover:underline"
          >
            <span>Semua 17 item</span>
            <ChevronRightIcon size={14} />
          </Link>
        </div>
      </div>
    </aside>
  );
}
