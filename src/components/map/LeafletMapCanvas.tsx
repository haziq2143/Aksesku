"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  Circle,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { toDisplayScore } from "@/config/scoring";
import type { HeatmapZoneCell } from "@/lib/blindspot-heatmap";
import {
  isMapCluster,
  type MapAutoFit,
  type MapCluster,
  type MapItem,
  type MapPlaceMarker,
} from "./map-types";
import {
  DEFAULT_MAP_ZOOM,
  INDONESIA_LATLNG_BOUNDS,
  formatClampedBbox,
} from "./map-bbox";
import {
  buildClusterPinHtml,
  buildPinHtml,
  formatClusterAriaLabel,
} from "./pin-html";
import { declutterMapItems } from "./map-declutter";

export type { MapCluster, MapItem, MapPlaceMarker } from "./map-types";
export { isMapCluster } from "./map-types";

type UserLocation = {
  lat: number;
  lng: number;
  accuracy: number;
};

export type MapFocusBounds = {
  key: string;
  bounds: L.LatLngBoundsLiteral;
};

type LeafletMapCanvasProps = {
  places: MapItem[];
  selectedId: string | null;
  onSelectPlace: (id: string) => void;
  onBoundsChange?: (bbox: string, zoom: number) => void;
  autoFit?: MapAutoFit | null;
  focusBounds?: MapFocusBounds | null;
  showFloatingZoom?: boolean;
  controlsBottomClass?: string;
  showHeatmap?: boolean;
  heatmapZones?: readonly HeatmapZoneCell[];
};

// Tampilan awal seluruh Indonesia (bukan satu kota), lalu auto-fit bounds.
const DEFAULT_CENTER: [number, number] = [-2.5, 118];
const DEFAULT_ZOOM = DEFAULT_MAP_ZOOM;
const INDONESIA_BOUNDS: L.LatLngBoundsLiteral = INDONESIA_LATLNG_BOUNDS;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function getMarkerAriaLabel(place: MapPlaceMarker): string {
  const displayScore = toDisplayScore(place.score);
  return `${place.name}, ${place.category.name}, ${place.label}${
    displayScore !== null ? `, skor ${displayScore} dari 100` : ""
  }`;
}

function createPinIcon(
  place: MapPlaceMarker,
  isSelected: boolean,
  showLabel: boolean
): L.DivIcon {
  const isCompactPoi = place.label_key === "unavailable" && !isSelected;
  return L.divIcon({
    className: "aksesku-pin-wrapper",
    html: buildPinHtml(
      {
        name: place.name,
        score: place.score,
        label: place.label,
        label_key: place.label_key,
        color: place.color,
        categorySlug: place.category?.slug,
        showLabel,
      },
      isSelected
    ),
    iconSize: isCompactPoi
      ? [32, 32]
      : isSelected
        ? [52, 56]
        : [46, 50],
    iconAnchor: isCompactPoi
      ? [15, 17]
      : isSelected
        ? [23, 52]
        : [20, 47],
  });
}

type AccessibleMarkerProps = {
  position: L.LatLngExpression;
  icon: L.DivIcon;
  title: string;
  ariaLabel: string;
  elementId: string;
  zIndexOffset: number;
  role: "button" | "img";
  ariaPressed?: boolean;
  datasetKey?: string;
  datasetValue?: string;
  onActivate?: () => void;
};

function AccessibleMarker({
  position,
  icon,
  title,
  ariaLabel,
  elementId,
  zIndexOffset,
  role,
  ariaPressed,
  datasetKey,
  datasetValue,
  onActivate,
}: AccessibleMarkerProps) {
  const markerRef = useRef<L.Marker | null>(null);
  const onActivateRef = useRef(onActivate);

  useEffect(() => {
    onActivateRef.current = onActivate;
  }, [onActivate]);

  useEffect(() => {
    const marker = markerRef.current;
    if (!marker) return;
    const element = marker.getElement();
    if (!element) return;

    element.id = elementId;
    element.setAttribute("role", role);
    element.setAttribute("aria-label", ariaLabel);
    if (ariaPressed === undefined) {
      element.removeAttribute("aria-pressed");
    } else {
      element.setAttribute("aria-pressed", String(ariaPressed));
    }
    if (datasetKey && datasetValue) {
      element.dataset[datasetKey] = datasetValue;
    }

    if (role !== "button") return;

    element.tabIndex = 0;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " " || event.key === "Spacebar") {
        event.preventDefault();
        event.stopPropagation();
        onActivateRef.current?.();
      }
    };
    element.addEventListener("keydown", handleKeyDown);
    return () => {
      element.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    ariaLabel,
    ariaPressed,
    datasetKey,
    datasetValue,
    elementId,
    icon,
    role,
  ]);

  return (
    <Marker
      ref={markerRef}
      position={position}
      icon={icon}
      zIndexOffset={zIndexOffset}
      title={title}
      alt={ariaLabel}
      keyboard={false}
      eventHandlers={{
        click: () => onActivateRef.current?.(),
      }}
    />
  );
}

function emitCurrentBounds(
  map: L.Map,
  onBoundsChange?: (bbox: string, zoom: number) => void
) {
  if (!onBoundsChange) return;
  const b = map.getBounds();
  const bbox = formatClampedBbox({
    west: b.getWest(),
    south: b.getSouth(),
    east: b.getEast(),
    north: b.getNorth(),
  });
  onBoundsChange(bbox, map.getZoom());
}

function MapBehaviorController({
  selectedPlace,
  onBoundsChange,
  onZoomChange,
  autoFit,
  focusBounds,
}: {
  selectedPlace: MapPlaceMarker | null;
  onBoundsChange?: (bbox: string, zoom: number) => void;
  onZoomChange: (zoom: number) => void;
  autoFit?: MapAutoFit | null;
  focusBounds?: MapFocusBounds | null;
}) {
  const map = useMap();
  const initialFitDoneRef = useRef(false);
  const lastAutoFitKeyRef = useRef<string | null>(null);
  const lastCenteredPlaceIdRef = useRef<string | null>(null);
  const lastFocusBoundsKeyRef = useRef<string | null>(null);

  // Fit seluruh Indonesia sekali saat peta siap + laporkan viewport awal.
  useEffect(() => {
    if (initialFitDoneRef.current) return;
    initialFitDoneRef.current = true;
    map.fitBounds(INDONESIA_BOUNDS, {
      padding: [16, 16],
      maxZoom: 6,
      animate: false,
    });
    onZoomChange(map.getZoom());
    emitCurrentBounds(map, onBoundsChange);
  }, [map, onBoundsChange, onZoomChange]);

  useEffect(() => {
    if (!selectedPlace) {
      lastCenteredPlaceIdRef.current = null;
      return;
    }
    // Hanya pusatkan peta saat ID tempat berubah agar user tetap bebas zoom out / geser peta.
    if (lastCenteredPlaceIdRef.current === selectedPlace.id) return;
    lastCenteredPlaceIdRef.current = selectedPlace.id;
    const reduced = prefersReducedMotion();
    map.setView(
      [selectedPlace.lat, selectedPlace.lng],
      Math.max(map.getZoom(), 15),
      {
        animate: !reduced,
        duration: reduced ? 0 : 0.35,
      }
    );
  }, [map, selectedPlace]);

  // Fit ke hasil pencarian nasional saat kata kunci/filter berubah.
  useEffect(() => {
    if (!autoFit || autoFit.places.length === 0) return;
    if (lastAutoFitKeyRef.current === autoFit.key) return;
    lastAutoFitKeyRef.current = autoFit.key;
    const reduced = prefersReducedMotion();
    const bounds = L.latLngBounds(
      autoFit.places.map((place) => [place.lat, place.lng] as [number, number])
    );
    map.fitBounds(bounds, {
      padding: [48, 48],
      maxZoom: 13,
      animate: !reduced,
      duration: reduced ? 0 : 0.35,
    });
  }, [map, autoFit]);

  // Fit ke bbox provinsi yang dipilih sekali per perubahan provinsi.
  useEffect(() => {
    if (!focusBounds) {
      lastFocusBoundsKeyRef.current = null;
      return;
    }
    if (lastFocusBoundsKeyRef.current === focusBounds.key) return;
    lastFocusBoundsKeyRef.current = focusBounds.key;
    const reduced = prefersReducedMotion();
    map.fitBounds(focusBounds.bounds, {
      padding: [32, 32],
      maxZoom: 12,
      animate: !reduced,
      duration: reduced ? 0 : 0.4,
    });
  }, [map, focusBounds]);

  useMapEvents({
    zoomend() {
      onZoomChange(map.getZoom());
    },
    moveend() {
      emitCurrentBounds(map, onBoundsChange);
    },
  });

  return null;
}

function ClusterMarker({ cluster }: { cluster: MapCluster }) {
  const map = useMap();
  const icon = useMemo(
    () =>
      L.divIcon({
        className: "aksesku-cluster-wrapper",
        html: buildClusterPinHtml(cluster.count),
        iconSize: [48, 48],
        iconAnchor: [24, 24],
      }),
    [cluster.count]
  );
  const countLabel = cluster.count.toLocaleString("id-ID");
  const clusterAriaLabel = formatClusterAriaLabel(cluster.count);
  const activateCluster = useCallback(() => {
    const nextZoom = Math.min(map.getZoom() + 2, 17);
    const reduced = prefersReducedMotion();
    map.setView([cluster.lat, cluster.lng], nextZoom, {
      animate: !reduced,
      duration: reduced ? 0 : 0.35,
    });
  }, [cluster.lat, cluster.lng, map]);

  return (
    <AccessibleMarker
      position={[cluster.lat, cluster.lng]}
      icon={icon}
      zIndexOffset={100}
      title={`${countLabel} tempat di area ini, aktifkan untuk memperbesar`}
      ariaLabel={clusterAriaLabel}
      elementId={`map-${cluster.id}`}
      role="button"
      datasetKey="clusterId"
      datasetValue={cluster.id}
      onActivate={activateCluster}
    />
  );
}

function readCssToken(name: string): string {
  if (typeof window === "undefined") return "";
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/**
 * Pin lokasi GPS pengguna memakai token --map-user, kontras 6,70:1 di putih,
 * tanpa animasi loop agar aman bagi prefers-reduced-motion.
 */
function buildUserLocationPinHtml(): string {
  return `
    <div class="aksesku-gps-pin" title="Lokasi GPS Anda saat ini">
      <svg aria-hidden="true" width="28" height="28" viewBox="0 0 28 28" style="filter: drop-shadow(0 2px 6px color-mix(in srgb, var(--ink) 32%, transparent)); overflow: visible;">
        <circle cx="14" cy="14" r="10.5" style="fill: var(--map-user); fill-opacity: 0.22" />
        <circle cx="14" cy="14" r="7" style="fill: var(--surface)" />
        <circle cx="14" cy="14" r="4.8" style="fill: var(--map-user)" />
      </svg>
    </div>
  `;
}

function UserLocationMarker({ location }: { location: UserLocation }) {
  const icon = useMemo(
    () =>
      L.divIcon({
        className: "aksesku-pin-wrapper",
        html: buildUserLocationPinHtml(),
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      }),
    []
  );
  const userColor = useMemo(() => readCssToken("--map-user"), []);

  const accuracyMeters = Number.isFinite(location.accuracy)
    ? Math.max(10, Math.min(location.accuracy, 2000))
    : 50;

  return (
    <>
      <Circle
        center={[location.lat, location.lng]}
        radius={accuracyMeters}
        pathOptions={{
          color: userColor || undefined,
          weight: 1.5,
          opacity: 0.45,
          fillColor: userColor || undefined,
          fillOpacity: 0.1,
        }}
        interactive={false}
      />
      <AccessibleMarker
        position={[location.lat, location.lng]}
        icon={icon}
        zIndexOffset={600}
        title="Lokasi GPS Anda saat ini"
        ariaLabel={`Lokasi GPS Anda saat ini, akurasi sekitar ${Math.round(accuracyMeters)} meter`}
        elementId="map-user-gps-marker"
        role="img"
      />
    </>
  );
}

/**
 * Kontrol zoom, recenter, dan tombol lokasi GPS mengambang di kanan bawah peta.
 * Izin GPS diminta saat pengguna menekan tombol (atau otomatis senyap jika izin
 * browser sudah "granted" sebelumnya) agar ramah privasi dan aksesibilitas.
 */
function FloatingZoomControls({
  zoom,
  onLocationFound,
  hasLocation,
  controlsBottomClass = "!bottom-[98px] !right-2 sm:!right-3 lg:!bottom-7 lg:!right-4",
}: {
  zoom: number;
  onLocationFound: (loc: UserLocation) => void;
  hasLocation: boolean;
  controlsBottomClass?: string;
}) {
  const map = useMap();
  const zoomPercent = Math.round((zoom / DEFAULT_ZOOM) * 100);
  const [locating, setLocating] = useState(false);
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);

  const requestLocation = useCallback(
    (centerOnMap: boolean) => {
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        if (centerOnMap) {
          setGpsMessage("Browser ini tidak mendukung akses GPS.");
        }
        return;
      }
      if (centerOnMap) {
        setLocating(true);
        setGpsMessage(null);
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const next: UserLocation = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          };
          onLocationFound(next);
          if (centerOnMap) {
            setLocating(false);
            const reduced = prefersReducedMotion();
            map.setView([next.lat, next.lng], Math.max(map.getZoom(), 15), {
              animate: !reduced,
              duration: reduced ? 0 : 0.35,
            });
            setGpsMessage(
              `Pin GPS aktif (akurasi ±${Math.round(next.accuracy)} m).`
            );
          }
        },
        (err) => {
          if (!centerOnMap) return;
          setLocating(false);
          if (err.code === err.PERMISSION_DENIED) {
            setGpsMessage(
              "Izin lokasi ditolak. Aktifkan izin lokasi di browser untuk menampilkan pin GPS Anda."
            );
          } else if (err.code === err.TIMEOUT) {
            setGpsMessage("Waktu pencarian GPS habis. Coba lagi.");
          } else {
            setGpsMessage("Lokasi GPS tidak dapat dideteksi saat ini.");
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 60000,
        }
      );
    },
    [map, onLocationFound]
  );

  // Jika izin GPS sudah pernah diberikan, tampilkan pin tanpa mengganggu fokus peta.
  useEffect(() => {
    if (
      typeof navigator === "undefined" ||
      !navigator.permissions ||
      !navigator.geolocation
    ) {
      return;
    }
    let cancelled = false;
    navigator.permissions
      .query({ name: "geolocation" })
      .then((status) => {
        if (!cancelled && status.state === "granted") {
          requestLocation(false);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [requestLocation]);

  function handleRecenter() {
    const reduced = prefersReducedMotion();
    map.fitBounds(INDONESIA_BOUNDS, {
      padding: [16, 16],
      maxZoom: 6,
      animate: !reduced,
      duration: reduced ? 0 : 0.35,
    });
  }

  return (
    <div
      role="group"
      aria-label="Kontrol lokasi dan zoom peta"
      className={`leaflet-bottom leaflet-right pointer-events-none z-[400] flex flex-col items-end gap-2 ${controlsBottomClass}`}
    >
      {gpsMessage && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto flex max-w-[280px] items-start gap-2 rounded-card border border-line bg-surface px-3 py-2 text-xs font-bold text-ink shadow-float"
        >
          <span className="leading-snug">{gpsMessage}</span>
          <button
            type="button"
            onClick={() => setGpsMessage(null)}
            aria-label="Tutup pesan lokasi GPS"
            className="-my-2 -mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-ink-muted hover:bg-canvas hover:text-ink"
          >
            ×
          </button>
        </div>
      )}

      <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          data-voice-action="locate_me"
          onClick={() => requestLocation(true)}
          disabled={locating}
          aria-label={
            locating
              ? "Mencari lokasi GPS saya saat ini"
              : "Lokasi saya, tampilkan lokasi GPS saat ini"
          }
          title="Lokasi GPS saya"
          aria-pressed={hasLocation}
          className={`inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-card border px-2.5 text-xs font-bold shadow-float disabled:cursor-not-allowed disabled:opacity-70 sm:px-3 ${
            hasLocation
              ? "border-map-user bg-map-user-tint text-map-user"
              : "border-line bg-surface text-ink hover:bg-primary-tint hover:text-primary"
          }`}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M12 2.5C7.9 2.5 4.5 5.9 4.5 10c0 5.1 6.1 9.9 7 10.6a.8.8 0 0 0 1 0c.9-.7 7-5.5 7-10.6 0-4.1-3.4-7.5-7.5-7.5Z"
              stroke="currentColor"
              strokeWidth="2"
            />
            <circle cx="12" cy="10" r="2.6" fill="currentColor" />
          </svg>
          <span className="hidden sm:inline">
            {locating ? "Mencari…" : "Lokasi saya"}
          </span>
        </button>

        <button
          type="button"
          onClick={handleRecenter}
          aria-label="Pusatkan ulang peta ke Indonesia"
          title="Pusatkan ulang peta ke Indonesia"
          className="inline-flex h-11 w-11 items-center justify-center rounded-card border border-line bg-surface text-ink shadow-float hover:bg-primary-tint hover:text-primary"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="3.5" stroke="currentColor" strokeWidth="2" />
            <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>

        <div className="inline-flex items-center rounded-card border border-line bg-surface p-0.5 shadow-float">
          <button
            type="button"
            onClick={() => map.zoomOut(1, { animate: !prefersReducedMotion() })}
            aria-label="Perkecil peta"
            className="inline-flex h-11 w-11 items-center justify-center rounded-control text-lg font-bold text-ink hover:bg-canvas"
          >
            −
          </button>
          <span
            aria-label={`Tingkat perbesaran ${zoomPercent} persen`}
            className="hidden min-w-[44px] text-center text-xs font-bold text-ink tabular-nums min-[400px]:inline"
          >
            {zoomPercent}%
          </span>
          <button
            type="button"
            onClick={() => map.zoomIn(1, { animate: !prefersReducedMotion() })}
            aria-label="Perbesar peta"
            className="inline-flex h-11 w-11 items-center justify-center rounded-control text-lg font-bold text-ink hover:bg-canvas"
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
  autoFit,
  focusBounds,
  showFloatingZoom = true,
  controlsBottomClass,
  showHeatmap = false,
  heatmapZones = [],
}: LeafletMapCanvasProps) {
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);

  const selectedPlace = useMemo(
    () =>
      places.find(
        (item): item is MapPlaceMarker =>
          !isMapCluster(item) && item.id === selectedId
      ) ?? null,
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
      {/* Tile resmi OpenStreetMap (warna natural lembut via CSS agar air, taman, jalan jelas) */}
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />

      <MapBehaviorController
        selectedPlace={selectedPlace}
        onBoundsChange={onBoundsChange}
        onZoomChange={setZoom}
        autoFit={autoFit}
        focusBounds={focusBounds}
      />

      {showFloatingZoom && (
        <FloatingZoomControls
          zoom={zoom}
          onLocationFound={setUserLocation}
          hasLocation={userLocation !== null}
          controlsBottomClass={controlsBottomClass}
        />
      )}

      {userLocation && <UserLocationMarker location={userLocation} />}

      {showHeatmap &&
        heatmapZones.map((zone) => (
          <Circle
            key={zone.id}
            center={[zone.lat, zone.lng]}
            radius={zone.radiusMeters}
            pathOptions={{
              color: zone.color,
              weight: zone.dashed ? 2.5 : 2,
              opacity: 0.85,
              fillColor: zone.color,
              fillOpacity: zone.fillOpacity,
              dashArray: zone.dashed ? "8 6" : undefined,
            }}
          >
            <Popup>
              <div className="space-y-1 text-sm">
                <p className="font-bold text-ink">{zone.label}</p>
                <p className="text-xs text-ink-muted">{zone.description}</p>
              </div>
            </Popup>
          </Circle>
        ))}

      <DeclutteredMarkersLayer
        places={places}
        selectedId={selectedId}
        onSelectPlace={onSelectPlace}
      />
    </MapContainer>
  );
}

function DeclutteredMarkersLayer({
  places,
  selectedId,
  onSelectPlace,
}: {
  places: MapItem[];
  selectedId: string | null;
  onSelectPlace: (id: string) => void;
}) {
  const map = useMap();
  const [viewportVersion, setViewportVersion] = useState(0);

  useMapEvents({
    zoomend() {
      setViewportVersion((v) => v + 1);
    },
    moveend() {
      setViewportVersion((v) => v + 1);
    },
  });

  const { visibleItems, showLabels } = useMemo(
    () => {
      void viewportVersion;
      return declutterMapItems({
        items: places,
        zoom: map.getZoom(),
        selectedId,
        project: (lat, lng) => {
          const pt = map.latLngToContainerPoint([lat, lng]);
          return { x: pt.x, y: pt.y };
        },
      });
    },
    [map, places, selectedId, viewportVersion]
  );

  return (
    <>
      {visibleItems.map((item) => {
        if (isMapCluster(item)) {
          return (
            <ClusterMarker
              key={`${item.id}-${item.count}`}
              cluster={item}
            />
          );
        }

        const place = item;
        const isSelected = place.id === selectedId;
        const markerLabel = getMarkerAriaLabel(place);
        const isCompactPoi = place.label_key === "unavailable" && !isSelected;

        return (
          <AccessibleMarker
            key={place.id}
            position={[place.lat, place.lng]}
            icon={createPinIcon(place, isSelected, showLabels)}
            zIndexOffset={
              isSelected ? 500 : place.score !== null ? 250 : isCompactPoi ? 10 : 100
            }
            title={`${place.name} (${place.category.name}) - ${place.label}`}
            ariaLabel={markerLabel}
            elementId={`map-marker-${place.id}`}
            role="button"
            ariaPressed={isSelected}
            datasetKey="placeId"
            datasetValue={place.id}
            onActivate={() => onSelectPlace(place.id)}
          />
        );
      })}
    </>
  );
}
