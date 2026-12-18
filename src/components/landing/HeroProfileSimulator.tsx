"use client";

import Link from "next/link";
import { useState } from "react";
import {
  PROFILES,
  getScoreLabel,
  type ProfileApiCode,
  type ScoreLabelKey,
} from "@/config/scoring";
import {
  CategoryBar,
  ChevronRightIcon,
  DataQualityNote,
  MapPinIcon,
  ProfileSwitcher,
  ScoreShapeIcon,
} from "@/components/ui";

type HighlightItem = {
  code: string;
  label: string;
  status: "yes" | "partial" | "no";
};

type ProfileSnapshot = {
  score: number;
  summary: string;
  categories: Array<{ code: string; name: string; score: number }>;
  highlights: HighlightItem[];
};

const DEMO_SNAPSHOTS: Record<ProfileApiCode, ProfileSnapshot> = {
  wheelchair: {
    score: 86,
    summary:
      "Ramp pintu utama landai, lift berfungsi, dan toilet aksesibel tersedia dengan ruang putar memadai.",
    categories: [
      { code: "A", name: "Akses masuk", score: 92 },
      { code: "C", name: "Toilet", score: 90 },
      { code: "B", name: "Pergerakan dalam bangunan", score: 85 },
    ],
    highlights: [
      { code: "A1", label: "Jalur tanpa tangga / ramp landai", status: "yes" },
      { code: "C1", label: "Toilet aksesibel & ruang putar", status: "yes" },
      { code: "E1", label: "Parkir khusus disabilitas", status: "partial" },
    ],
  },
  blind: {
    score: 54,
    summary:
      "Jalur fisik sudah rata, namun guiding block menerus (D1) belum ada dan tombol lift braille masih sebagian.",
    categories: [
      { code: "D", name: "Navigasi dan informasi", score: 42 },
      { code: "B", name: "Pergerakan dalam bangunan", score: 58 },
      { code: "F", name: "Layanan pendukung", score: 85 },
    ],
    highlights: [
      { code: "D1", label: "Guiding block menerus", status: "no" },
      { code: "B2", label: "Tombol lift taktil / suara", status: "partial" },
      { code: "F1", label: "Petugas siap membantu", status: "yes" },
    ],
  },
  deaf: {
    score: 72,
    summary:
      "Papan penunjuk arah cukup kontras, tetapi layar informasi antrean visual baru tersedia di loket utama.",
    categories: [
      { code: "D", name: "Navigasi dan informasi", score: 66 },
      { code: "F", name: "Layanan pendukung", score: 80 },
      { code: "A", name: "Akses masuk", score: 90 },
    ],
    highlights: [
      { code: "D3", label: "Informasi visual untuk layanan", status: "partial" },
      { code: "D2", label: "Penanda jelas dan kontras", status: "yes" },
      { code: "F1", label: "Petugas siap membantu", status: "yes" },
    ],
  },
  elderly: {
    score: 82,
    summary:
      "Permukaan lantai tidak licin, pegangan toilet kokoh, dan kursi tunggu tersedia dekat ruang layanan.",
    categories: [
      { code: "A", name: "Akses masuk", score: 90 },
      { code: "C", name: "Toilet", score: 86 },
      { code: "F", name: "Layanan pendukung", score: 85 },
    ],
    highlights: [
      { code: "A3", label: "Permukaan jalur rata & tidak licin", status: "yes" },
      { code: "C3", label: "Pegangan / handrail di toilet", status: "yes" },
      { code: "F2", label: "Kursi tunggu & kursi roda pinjaman", status: "yes" },
    ],
  },
};

const TINT_BOX_CLASS: Record<ScoreLabelKey, string> = {
  very_accessible: "border-score-very bg-score-very-tint",
  fairly_accessible: "border-score-fair bg-score-fair-tint",
  limited: "border-score-limited bg-score-limited-tint",
  hard_to_access: "border-score-hard bg-score-hard-tint",
  unavailable: "border-score-unavailable bg-score-unavailable-tint",
};

const SOLID_TILE_CLASS: Record<ScoreLabelKey, string> = {
  very_accessible: "bg-score-very",
  fairly_accessible: "bg-score-fair",
  limited: "bg-score-limited",
  hard_to_access: "bg-score-hard",
  unavailable: "bg-score-unavailable",
};

export function HeroProfileSimulator() {
  const [profile, setProfile] = useState<ProfileApiCode>("wheelchair");
  const snap = DEMO_SNAPSHOTS[profile];
  const token = getScoreLabel(snap.score);
  const profileName =
    PROFILES.find((p) => p.apiCode === profile)?.name ?? "Kursi roda";

  return (
    <div className="rounded-card border-2 border-line bg-surface p-5 shadow-float sm:p-6">
      {/* Header kartu simulasi */}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3.5">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-[13px] font-bold text-primary">
            <MapPinIcon size={14} />
            <span>Simulasi interaktif · Data contoh</span>
          </div>
          <h2 className="font-display text-xl font-bold leading-snug text-ink">
            Tempat Contoh 1 — Layanan Kesehatan
          </h2>
        </div>
        <span className="rounded-pill border border-line bg-canvas px-2.5 py-0.5 text-[12px] font-bold text-ink-muted">
          1 tempat, 4 skor
        </span>
      </div>

      {/* Pemilih profil interaktif */}
      <ProfileSwitcher
        value={profile}
        onChange={setProfile}
        compact={true}
        className="mb-4"
      />

      {/* Hasil skor profil aktif */}
      <div
        aria-live="polite"
        className={`mb-4 rounded-card border-2 p-4 transition-colors ${TINT_BOX_CLASS[token.label_key]}`}
      >
        <div className="flex items-start gap-3.5">
          <div
            className={`flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-card text-white ${SOLID_TILE_CLASS[token.label_key]}`}
          >
            <ScoreShapeIcon icon={token.icon} size={20} />
            <span className="mt-0.5 font-display text-2xl font-bold leading-none tabular-nums">
              {snap.score}
            </span>
          </div>
          <div className="min-w-0 space-y-1">
            <p className="font-display text-lg font-bold leading-tight text-ink">
              {token.label}
            </p>
            <p className="text-sm leading-snug text-ink">{snap.summary}</p>
          </div>
        </div>
      </div>

      {/* 3 kategori prioritas profil */}
      <div className="mb-4 space-y-2.5">
        {snap.categories.map((cat) => (
          <CategoryBar
            key={cat.code}
            code={cat.code}
            name={cat.name}
            score={cat.score}
          />
        ))}
      </div>

      {/* Cuplikan item checklist kunci */}
      <ul className="mb-4 grid gap-2 sm:grid-cols-3">
        {snap.highlights.map((item) => {
          const badgeStyle =
            item.status === "yes"
              ? "border-score-very bg-score-very-tint text-ink"
              : item.status === "partial"
                ? "border-score-limited bg-score-limited-tint text-ink"
                : "border-score-hard bg-score-hard-tint text-ink";
          const statusLabel =
            item.status === "yes"
              ? "Tersedia"
              : item.status === "partial"
                ? "Sebagian"
                : "Tidak ada";
          const shapeIcon =
            item.status === "yes"
              ? "circle-check"
              : item.status === "partial"
                ? "diamond-minus"
                : "square-x";

          return (
            <li
              key={item.code}
              className={`rounded-control border p-2.5 text-[13px] ${badgeStyle}`}
            >
              <div className="mb-1 flex items-center gap-1.5 font-bold">
                <ScoreShapeIcon icon={shapeIcon} size={14} className="shrink-0" />
                <span>{item.code}</span>
                <span className="ml-auto text-[12px]">{statusLabel}</span>
              </div>
              <p className="leading-snug text-ink">{item.label}</p>
            </li>
          );
        })}
      </ul>

      {/* Indikator kualitas data + tombol lanjut ke peta */}
      <div className="flex flex-col gap-3 border-t border-line pt-3.5 sm:flex-row sm:items-center sm:justify-between">
        <DataQualityNote
          scoreAvailable={true}
          contributorCount={5}
          completeness={0.88}
          lastUpdated="2026-12-16T09:00:00+07:00"
          dataLimited={false}
          showExplanation={false}
        />

        <Link
          href={`/map?profile=${profile}`}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-control bg-primary px-4 text-sm font-bold text-white hover:bg-primary-hover"
        >
          <span>Peta untuk {profileName.toLowerCase()}</span>
          <ChevronRightIcon size={16} />
        </Link>
      </div>
    </div>
  );
}
