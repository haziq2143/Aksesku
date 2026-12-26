"use client";

import L from "leaflet";
import { MapContainer, Marker, TileLayer, useMapEvents } from "react-leaflet";

type LocationPickerMapProps = {
  lat: number | null;
  lng: number | null;
  onPick: (coords: { lat: number; lng: number }) => void;
};

const DEFAULT_CENTER: [number, number] = [-6.3274, 108.3258];

const PICKER_ICON = L.divIcon({
  className: "aksesku-pin-wrapper",
  html: `
    <div style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;">
      <svg width="38" height="38" viewBox="0 0 44 44" style="filter: drop-shadow(0 3px 6px color-mix(in srgb, var(--ink) 30%, transparent));">
        <circle cx="22" cy="22" r="18" style="fill: var(--primary); stroke: var(--surface);" stroke-width="3" />
        <circle cx="22" cy="22" r="6" style="fill: var(--focus);" />
      </svg>
    </div>
  `,
  iconSize: [44, 44],
  iconAnchor: [22, 22],
});

function ClickHandler({
  onPick,
}: {
  onPick: (coords: { lat: number; lng: number }) => void;
}) {
  useMapEvents({
    click(event) {
      onPick({
        lat: Number(event.latlng.lat.toFixed(6)),
        lng: Number(event.latlng.lng.toFixed(6)),
      });
    },
  });
  return null;
}

export function LocationPickerMap({
  lat,
  lng,
  onPick,
}: LocationPickerMapProps) {
  const center: [number, number] =
    lat !== null && lng !== null ? [lat, lng] : DEFAULT_CENTER;

  return (
    <MapContainer
      center={center}
      zoom={15}
      scrollWheelZoom={true}
      className="aksesku-map-container h-full w-full z-0"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
      <ClickHandler onPick={onPick} />
      {lat !== null && lng !== null && (
        <Marker position={[lat, lng]} icon={PICKER_ICON} />
      )}
    </MapContainer>
  );
}
