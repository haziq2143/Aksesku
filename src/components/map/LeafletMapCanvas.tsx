"use client";

import { useEffect, useMemo, useState } from "react";
import L from "leaflet";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import type { ScoreLabelKey } from "@/config/scoring";

export type MapPlaceMarker = {
  id: string;
  name: string;
  category: {
    slug: string;
    name: string;
  };
  lat: number;
  lng: number;
  score: number | null;
  label_key: ScoreLabelKey;
  label: string;
  color: string;
  icon: string;
  data_limited: boolean;
  contributor_count: number;
};

type LeafletMapCanvasProps = {
  places: MapPlaceMarker[];
  selectedId: string | null;
  onSelectPlace: (id: string) => void;
  onBoundsChange?: (bbox: string) => void;
  showFloatingZoom?: boolean;
};

const DEFAULT_CENTER: [number, number] = [-6.3274, 108.3258];
const DEFAULT_ZOOM = 15;

/**
 * Menghasilkan SVG marker geometris unik per label skor (docs/DESIGN.md §2.2 & §4).
 * Setiap label punya bentuk berbeda + warna solid AA + tepi putih 2.5px + angka skor.
 */
function buildPinHtml(place: MapPlaceMarker, isSelected: boolean): string {
  const displayValue =
    place.score === null ? "?" : String(Math.round(place.score));
  const strokeOuter = isSelected ? "#10222B" : "#FFFFFF";
  const outerWidth = isSelected ? 3.5 : 2.5;
  const size = isSelected ? 46 : 38;
  const fill = place.color;

  let shapeSvg = "";
  switch (place.label_key) {
    case "very_accessible":
      shapeSvg = `<circle cx="22" cy="22" r="17" fill="${fill}" stroke="${strokeOuter}" stroke-width="${outerWidth}" />`;
      break;
    case "fairly_accessible":
      shapeSvg = `<path d="M22 4.5L39.5 36.5H4.5L22 4.5Z" fill="${fill}" stroke="${strokeOuter}" stroke-width="${outerWidth}" stroke-linejoin="round" />`;
      break;
    case "limited":
      shapeSvg = `<path d="M22 3.5L40.5 22L22 40.5L3.5 22L22 3.5Z" fill="${fill}" stroke="${strokeOuter}" stroke-width="${outerWidth}" stroke-linejoin="round" />`;
      break;
    case "hard_to_access":
      shapeSvg = `<rect x="5" y="5" width="34" height="34" rx="5" fill="${fill}" stroke="${strokeOuter}" stroke-width="${outerWidth}" />`;
      break;
    case "unavailable":
      shapeSvg = `<circle cx="22" cy="22" r="16.5" fill="${fill}" stroke="${strokeOuter}" stroke-width="${outerWidth}" stroke-dasharray="4 2.5" />`;
      break;
  }

  const textY = place.label_key === "fairly_accessible" ? 30 : 26;
  const focusRing = isSelected
    ? `<circle cx="22" cy="22" r="21.5" fill="none" stroke="#FFB703" stroke-width="2.5" />`
    : "";

  return `
    <div class="aksesku-pin-btn" data-selected="${isSelected ? "true" : "false"}" title="${place.name.replace(/"/g, "&quot;")} — ${place.label}">
      <svg width="${size}" height="${size}" viewBox="0 0 44 44" style="filter: drop-shadow(0 4px 8px rgba(16,34,43,0.24)); overflow: visible;">
        ${focusRing}
        ${shapeSvg}
        <text x="22" y="${textY}" text-anchor="middle" fill="#FFFFFF" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="800">${displayValue}</text>
      </svg>
    </div>
  `;
}

function createPinIcon(place: MapPlaceMarker, isSelected: boolean): L.DivIcon {
  return L.divIcon({
    className: "aksesku-pin-wrapper",
    html: buildPinHtml(place, isSelected),
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
}

function MapBehaviorController({
  selectedPlace,
  onBoundsChange,
  onZoomChange,
}: {
  selectedPlace: MapPlaceMarker | null;
  onBoundsChange?: (bbox: string) => void;
  onZoomChange: (zoom: number) => void;
}) {
  const map = useMap();

  useEffect(() => {
    if (!selectedPlace) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    map.setView(
      [selectedPlace.lat, selectedPlace.lng],
      Math.max(map.getZoom(), 15),
      {
        animate: !prefersReduced,
        duration: prefersReduced ? 0 : 0.35,
      }
    );
  }, [map, selectedPlace]);

  useMapEvents({
    zoomend() {
      onZoomChange(map.getZoom());
    },
    moveend() {
      if (!onBoundsChange) return;
      const b = map.getBounds();
      const bbox = [
        b.getWest().toFixed(5),
        b.getSouth().toFixed(5),
        b.getEast().toFixed(5),
        b.getNorth().toFixed(5),
      ].join(",");
      onBoundsChange(bbox);
    },
  });

  return null;
}

/**
 * Kontrol zoom & recenter mengambang di kanan bawah peta
 * (meniru pill kontrol bersih pada referensi workspace peta).
 */
function FloatingZoomControls({ zoom }: { zoom: number }) {
  const map = useMap();
  const zoomPercent = Math.round((zoom / DEFAULT_ZOOM) * 100);

  function handleRecenter() {
    map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
  }

  return (
    <div className="leaflet-bottom leaflet-right pointer-events-none !bottom-7 !right-4 z-[400] hidden lg:block">
      <div className="pointer-events-auto flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleRecenter}
          aria-label="Pusatkan ulang peta"
          title="Pusatkan ulang peta"
          className="inline-flex h-11 w-11 items-center justify-center rounded-card border border-line bg-surface text-ink shadow-float hover:bg-primary-tint hover:text-primary"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="3.5" stroke="currentColor" strokeWidth="2" />
            <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>

        <div className="inline-flex h-11 items-center rounded-card border border-line bg-surface px-1 shadow-float">
          <button
            type="button"
            onClick={() => map.zoomOut()}
            aria-label="Perkecil peta"
            className="inline-flex h-9 w-9 items-center justify-center rounded-control text-lg font-bold text-ink hover:bg-canvas"
          >
            −
          </button>
          <span
            aria-label={`Tingkat perbesaran ${zoomPercent} persen`}
            className="min-w-[52px] text-center text-[13px] font-bold text-ink tabular-nums"
          >
            {zoomPercent}%
          </span>
          <button
            type="button"
            onClick={() => map.zoomIn()}
            aria-label="Perbesar peta"
            className="inline-flex h-9 w-9 items-center justify-center rounded-control text-lg font-bold text-ink hover:bg-canvas"
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}

export function LeafletMapCanvas({
  places,
  selectedId,
  onSelectPlace,
  onBoundsChange,
  showFloatingZoom = true,
}: LeafletMapCanvasProps) {
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);

  const selectedPlace = useMemo(
    () => places.find((p) => p.id === selectedId) ?? null,
    [places, selectedId]
  );

  return (
    <MapContainer
      center={DEFAULT_CENTER}
      zoom={DEFAULT_ZOOM}
      scrollWheelZoom={true}
      zoomControl={!showFloatingZoom}
      className="aksesku-map-container h-full w-full z-0"
    >
      {/* Tile resmi OpenStreetMap (gratis tanpa API key, diredam halus via CSS agar pin menonjol) */}
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />

      <MapBehaviorController
        selectedPlace={selectedPlace}
        onBoundsChange={onBoundsChange}
        onZoomChange={setZoom}
      />

      {showFloatingZoom && <FloatingZoomControls zoom={zoom} />}

      {places.map((place) => {
        const isSelected = place.id === selectedId;
        return (
          <Marker
            key={`${place.id}-${place.label_key}-${place.score ?? "null"}-${isSelected ? "1" : "0"}`}
            position={[place.lat, place.lng]}
            icon={createPinIcon(place, isSelected)}
            zIndexOffset={isSelected ? 500 : 0}
            title={`${place.name} — ${place.label}`}
            alt={`${place.name}, ${place.label}${place.score !== null ? `, skor ${Math.round(place.score)}` : ""}`}
            eventHandlers={{
              click: () => onSelectPlace(place.id),
            }}
          />
        );
      })}
    </MapContainer>
  );
}
