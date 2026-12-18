"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_PROFILE_API,
  getScoreLabel,
  type ProfileApiCode,
} from "@/config/scoring";
import {
  ChevronRightIcon,
  PlaceListItem,
  ProfileSwitcher,
} from "@/components/ui";
import type { MapPlaceMarker } from "@/components/map/LeafletMapCanvas";

const LeafletMapCanvas = dynamic(
  () =>
    import("@/components/map/LeafletMapCanvas").then((mod) => ({
      default: mod.LeafletMapCanvas,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-canvas text-sm font-bold text-ink-muted">
        Memuat pratinjau peta…
      </div>
    ),
  }
);

const PREVIEW_OFFSETS: Record<string, Record<ProfileApiCode, number>> = {
  "contoh-1": { wheelchair: 0, blind: -19, deaf: -10, elderly: -4 },
  "contoh-2": { wheelchair: 0, blind: 15, deaf: 12, elderly: 6 },
  "contoh-3": { wheelchair: 0, blind: -12, deaf: 28, elderly: 5 },
  "contoh-4": { wheelchair: 0, blind: 24, deaf: 32, elderly: 16 },
  "contoh-5": { wheelchair: 0, blind: 6, deaf: -18, elderly: 4 },
  "contoh-6": { wheelchair: 0, blind: -26, deaf: 18, elderly: 14 },
  "contoh-7": { wheelchair: 0, blind: -16, deaf: -8, elderly: 12 },
};

export function LandingMapPreview() {
  const [profile, setProfile] = useState<ProfileApiCode>(DEFAULT_PROFILE_API);
  const [rawPlaces, setRawPlaces] = useState<MapPlaceMarker[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>("contoh-1");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/mock/places.json", { signal: controller.signal })
      .then((res) => res.json())
      .then((json: { data?: MapPlaceMarker[] }) => {
        if (!controller.signal.aborted) {
          setRawPlaces(json.data ?? []);
        }
      })
      .catch(() => {
        // Diamkan bila aborted
      });
    return () => controller.abort();
  }, []);

  const places = useMemo(() => {
    return rawPlaces
      .map((place) => {
        if (place.score === null) return place;
        const offset = PREVIEW_OFFSETS[place.id]?.[profile] ?? 0;
        const adjusted = Math.max(5, Math.min(98, place.score + offset));
        const token = getScoreLabel(adjusted);
        return {
          ...place,
          score: adjusted,
          label_key: token.label_key,
          label: token.label,
          color: token.color,
          icon: token.icon,
        };
      })
      .sort((a, b) => {
        if (a.score === null) return 1;
        if (b.score === null) return -1;
        return b.score - a.score;
      });
  }, [rawPlaces, profile]);

  const selectedPlace = places.find((p) => p.id === selectedId) ?? places[0] ?? null;

  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface shadow-float">
      {/* Bar kontrol atas pratinjau peta */}
      <div className="flex flex-col gap-3 border-b border-line bg-surface p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex-1 lg:max-w-lg">
          <ProfileSwitcher
            value={profile}
            onChange={setProfile}
            compact={true}
            showHeading={false}
          />
        </div>
        <Link
          href={`/map?profile=${profile}`}
          className="inline-flex min-h-12 shrink-0 items-center justify-center gap-1.5 rounded-control bg-primary px-5 text-base font-bold text-white hover:bg-primary-hover"
        >
          <span>Buka peta layar penuh</span>
          <ChevronRightIcon size={18} />
        </Link>
      </div>

      {/* Peta + daftar cuplikan */}
      <div className="grid lg:grid-cols-[1fr_380px]">
        <div className="h-[340px] w-full border-b border-line lg:h-[420px] lg:border-b-0 lg:border-r">
          <LeafletMapCanvas
            places={places}
            selectedId={selectedId}
            onSelectPlace={setSelectedId}
          />
        </div>

        <div className="flex max-h-[420px] flex-col bg-surface">
          <div className="flex items-center justify-between border-b border-line bg-canvas px-4 py-2.5 text-[13px] font-bold text-ink-muted">
            <span>Klik tempat untuk memusatkan peta</span>
            <span className="text-primary">{places.length} contoh</span>
          </div>

          <div className="flex-1 overflow-y-auto">
            <ul>
              {places.slice(0, 5).map((place) => (
                <li key={place.id}>
                  <PlaceListItem
                    id={place.id}
                    name={place.name}
                    categoryName={place.category.name}
                    score={place.score}
                    dataLimited={place.data_limited}
                    contributorCount={place.contributor_count}
                    selected={place.id === selectedPlace?.id}
                    onSelect={setSelectedId}
                  />
                </li>
              ))}
            </ul>
          </div>

          {selectedPlace && (
            <div className="border-t border-line bg-canvas p-3">
              <Link
                href={`/places/${selectedPlace.id}?profile=${profile}`}
                className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-control border-2 border-primary bg-surface px-4 text-sm font-bold text-primary hover:bg-primary-tint"
              >
                <span>Lihat rincian {selectedPlace.name.split(" — ")[0]}</span>
                <ChevronRightIcon size={16} />
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
