"use client";

import { useEffect } from "react";
import L from "leaflet";
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";
import type { ChainOfBarriersResult } from "@/server/route/route-planner";

export type RouteOptionDto = {
  id: string;
  label: string;
  kind: "primary" | "alternative";
  geometry: Array<[number, number]>;
  routingMode: "osrm" | "direct";
  totalDistanceMeters: number;
  totalWalkMinutes: number;
  condition: "clear" | "caution" | "barrier";
  conditionLabel: string;
  alertCount: number;
  segments: ChainOfBarriersResult["segments"];
};

export type RouteMapData = ChainOfBarriersResult & {
  geometry: Array<[number, number]>;
  routingMode: "osrm" | "direct";
  routeOptions?: RouteOptionDto[];
};

function readCssToken(name: string): string {
  if (typeof window === "undefined") return "currentColor";
  return (
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() ||
    "currentColor"
  );
}

function createNumberedStopIcon(
  order: number,
  color: string,
  hasAlert: boolean
): L.DivIcon {
  const ring = hasAlert ? "var(--score-limited)" : "var(--surface)";
  return L.divIcon({
    className: "aksesku-pin-wrapper",
    html: `
      <div style="position:relative;display:flex;align-items:center;justify-content:center;width:42px;height:42px;">
        <svg width="40" height="40" viewBox="0 0 40 40" style="filter: drop-shadow(0 4px 8px color-mix(in srgb, var(--ink) 28%, transparent));">
          <circle cx="20" cy="20" r="16" style="fill: ${color}; stroke: ${ring};" stroke-width="3" />
          <text x="20" y="25" text-anchor="middle" style="fill: var(--surface);" font-family="system-ui, sans-serif" font-size="14" font-weight="800">${order}</text>
        </svg>
      </div>
    `,
    iconSize: [42, 42],
    iconAnchor: [21, 21],
  });
}

function createCorridorAlertIcon(severity: "critical" | "moderate"): L.DivIcon {
  const bg =
    severity === "critical" ? "var(--score-hard)" : "var(--score-limited)";
  return L.divIcon({
    className: "aksesku-pin-wrapper",
    html: `
      <div style="display:flex;align-items:center;justify-content:center;width:32px;height:32px;">
        <svg width="30" height="30" viewBox="0 0 32 32" style="filter: drop-shadow(0 3px 6px color-mix(in srgb, var(--ink) 32%, transparent));">
          <path d="M16 3L30 27H2L16 3Z" style="fill: ${bg}; stroke: var(--surface);" stroke-width="2.5" stroke-linejoin="round" />
          <text x="16" y="23" text-anchor="middle" style="fill: var(--surface);" font-family="system-ui, sans-serif" font-size="13" font-weight="800">!</text>
        </svg>
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

function FitRouteBounds({
  points,
}: {
  points: ReadonlyArray<[number, number]>;
}) {
  const map = useMap();

  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 15);
      return;
    }
    const bounds = L.latLngBounds(points.map(([lat, lng]) => [lat, lng]));
    map.fitBounds(bounds, { padding: [44, 44], maxZoom: 16 });
  }, [map, points]);

  return null;
}

export function RoutePlannerMap({
  routeData,
  selectedRouteId,
  onSelectRoute,
  fallbackStops,
}: {
  routeData: RouteMapData | null;
  selectedRouteId?: string;
  onSelectRoute?: (routeId: string) => void;
  fallbackStops: ReadonlyArray<{
    id: string;
    name: string;
    lat: number;
    lng: number;
    color?: string;
  }>;
}) {
  const options = routeData?.routeOptions ?? [];
  const activeOption =
    options.find((opt) => opt.id === selectedRouteId) ?? options[0] ?? null;

  const activeGeometry: Array<[number, number]> = activeOption
    ? activeOption.geometry
    : routeData?.geometry ?? [];
  const activeRoutingMode = activeOption?.routingMode ?? routeData?.routingMode ?? "osrm";
  const activeSegments = activeOption?.segments ?? routeData?.segments ?? [];

  const boundsPoints: Array<[number, number]> =
    activeGeometry.length > 0
      ? activeGeometry
      : fallbackStops.map((s) => [s.lat, s.lng]);

  const defaultCenter: [number, number] =
    boundsPoints[0] ?? [-6.0174, 106.0538];

  const hasBarrier = activeSegments.some((s) => s.status === "barrier");
  const hasCaution = activeSegments.some((s) => s.status === "caution");

  const primaryColor = readCssToken("--primary");
  const polylineColor = hasBarrier
    ? readCssToken("--score-hard")
    : hasCaution
      ? readCssToken("--score-limited")
      : primaryColor;

  return (
    <MapContainer
      center={defaultCenter}
      zoom={14}
      scrollWheelZoom={true}
      className="aksesku-map-container h-full w-full z-0"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />

      <FitRouteBounds points={boundsPoints} />

      {/* Jalur alternatif yang tidak aktif tampil tipis & dapat diklik untuk dipilih */}
      {options
        .filter((opt) => opt.id !== activeOption?.id && opt.geometry.length >= 2)
        .map((opt) => (
          <Polyline
            key={`opt-preview-${opt.id}`}
            positions={opt.geometry}
            pathOptions={{
              color: "#64748B",
              weight: 4,
              opacity: 0.45,
              dashArray: "7 8",
            }}
            eventHandlers={{
              click: () => onSelectRoute?.(opt.id),
            }}
          />
        ))}

      {/* Hanya 1 jalur rute yang sedang dipilih pengguna yang tampil tegas */}
      {activeGeometry.length >= 2 && (
        <Polyline
          key={`opt-active-${activeOption?.id ?? "primary"}`}
          positions={activeGeometry}
          pathOptions={{
            color: polylineColor,
            weight: 6,
            opacity: 0.95,
            dashArray: activeRoutingMode === "direct" ? "8 6" : undefined,
          }}
        />
      )}

      {routeData
        ? routeData.stops.map((stop) => (
            <Marker
              key={`${stop.order}-${stop.id}`}
              position={[stop.lat, stop.lng]}
              icon={createNumberedStopIcon(
                stop.order,
                stop.isOrigin ? "var(--map-user)" : stop.labelToken.color,
                stop.activeIssuesCount > 0
              )}
            >
              <Popup>
                <div className="space-y-1 text-sm">
                  <p className="font-bold">
                    Titik {stop.order}: {stop.name}
                  </p>
                  {stop.isOrigin ? (
                    <p className="text-ink-muted">
                      Titik awal perjalanan dari lokasi GPS Anda.
                    </p>
                  ) : (
                    <p>
                      Skor efektif:{" "}
                      <strong>
                        {stop.effectiveScore === null
                          ? "Belum tersedia"
                          : `${stop.effectiveScore}/100`}
                      </strong>{" "}
                      ({stop.labelToken.label})
                    </p>
                  )}
                </div>
              </Popup>
            </Marker>
          ))
        : fallbackStops.map((stop, idx) => (
            <Marker
              key={`${idx}-${stop.id}`}
              position={[stop.lat, stop.lng]}
              icon={createNumberedStopIcon(
                idx + 1,
                stop.color ?? primaryColor,
                false
              )}
            >
              <Popup>
                <p className="text-sm font-bold">
                  Titik {idx + 1}: {stop.name}
                </p>
              </Popup>
            </Marker>
          ))}

      {routeData?.corridorAlerts.map((alert) => (
        <Marker
          key={`corr-${alert.id}`}
          position={[alert.lat, alert.lng]}
          icon={createCorridorAlertIcon(alert.severity)}
        >
          <Popup>
            <div className="space-y-1 text-sm">
              <p className="font-bold text-score-hard">{alert.title}</p>
              <p>{alert.placeName}</p>
              <p className="text-xs">{alert.description}</p>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
