import { toDisplayScore, type ScoreLabelKey } from "@/config/scoring";
import {
  getCategoryIconColor,
  getCategoryIconSvgPaths,
} from "./category-icons";

export type PinPlace = {
  name: string;
  score: number | null;
  label: string;
  label_key: ScoreLabelKey;
  color: string;
  categorySlug?: string | null;
  /** Tampilkan nama singkat di samping pin (zoom dekat ala Google Maps). */
  showLabel?: boolean;
};

/** Escape teks sebelum disisipkan ke atribut/HTML Leaflet DivIcon. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function truncateMapLabel(name: string, maxChars = 24): string {
  const clean = name.trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars - 1).trimEnd()}…`;
}

/**
 * Label ringkas jumlah tempat untuk pin cluster (mis. 950, 2,4rb, 1,2jt).
 * Angka dibulatkan agar tetap muat di dalam lingkaran pin.
 */
export function formatClusterCount(count: number): string {
  const safe = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  if (safe >= 1_000_000) {
    const value = (safe / 1_000_000)
      .toFixed(1)
      .replace(/\.0$/, "")
      .replace(".", ",");
    return `${value}jt`;
  }
  if (safe >= 1_000) {
    const value = (safe / 1_000)
      .toFixed(1)
      .replace(/\.0$/, "")
      .replace(".", ",");
    return `${value}rb`;
  }
  return String(safe);
}

/**
 * Nama aksesibel pin cluster yang selalu diawali teks ringkas yang tampak
 * (mis. "94,5rb") agar selaras WCAG 2.5.3 Label in Name.
 */
export function formatClusterAriaLabel(count: number): string {
  const safe = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  const shortLabel = formatClusterCount(safe);
  const exactLabel = safe.toLocaleString("id-ID");

  if (shortLabel !== exactLabel) {
    return `${shortLabel} (${exactLabel} tempat di area ini). Aktifkan untuk memperbesar peta.`;
  }
  return `${exactLabel} tempat di area ini. Aktifkan untuk memperbesar peta.`;
}

/** Pin cluster jumlah tempat (klik untuk memperbesar peta). */
export function buildClusterPinHtml(count: number): string {
  const label = escapeHtml(formatClusterCount(count));
  const fontSize = label.length >= 5 ? 11 : label.length >= 4 ? 12 : 14;
  const title = `${escapeHtml(count.toLocaleString("id-ID"))} tempat`;

  return `
    <div class="aksesku-cluster-btn" title="${title}">
      <svg aria-hidden="true" width="48" height="48" viewBox="0 0 48 48" style="filter: drop-shadow(0 4px 10px rgba(16,34,43,0.28)); overflow: visible;">
        <circle cx="24" cy="24" r="20.5" fill="#0e5a6b" stroke="#FFFFFF" stroke-width="3" />
        <circle cx="24" cy="24" r="15.5" fill="none" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="1.5" />
        <text x="24" y="29" text-anchor="middle" fill="#FFFFFF" font-family="system-ui, -apple-system, sans-serif" font-size="${fontSize}" font-weight="800">${label}</text>
      </svg>
    </div>
  `;
}

const VALID_HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function safeHexColor(color: string): string {
  return VALID_HEX_COLOR.test(color) ? color : "#455A64";
}

/**
 * Lencana sudut status aksesibilitas (selaras dengan legenda Gambar 2).
 * Setiap label punya bentuk geometris berbeda + warna solid AA + angka skor / "?".
 */
function buildStatusBadgeSvg(
  labelKey: ScoreLabelKey,
  fill: string,
  displayValue: string
): string {
  switch (labelKey) {
    case "very_accessible":
      return `
        <circle cx="35.5" cy="11.5" r="9.5" fill="${fill}" stroke="#FFFFFF" stroke-width="2" />
        <text x="35.5" y="14.9" text-anchor="middle" fill="#FFFFFF" font-family="system-ui, -apple-system, sans-serif" font-size="9.5" font-weight="800">${displayValue}</text>
      `;
    case "fairly_accessible":
      return `
        <path d="M35.5 1.5L46 19.5H25L35.5 1.5Z" fill="${fill}" stroke="#FFFFFF" stroke-width="2" stroke-linejoin="round" />
        <text x="35.5" y="16.5" text-anchor="middle" fill="#FFFFFF" font-family="system-ui, -apple-system, sans-serif" font-size="9" font-weight="800">${displayValue}</text>
      `;
    case "limited":
      return `
        <path d="M35.5 1L46.5 12L35.5 23L24.5 12L35.5 1Z" fill="${fill}" stroke="#FFFFFF" stroke-width="2" stroke-linejoin="round" />
        <text x="35.5" y="15.3" text-anchor="middle" fill="#FFFFFF" font-family="system-ui, -apple-system, sans-serif" font-size="9" font-weight="800">${displayValue}</text>
      `;
    case "hard_to_access":
      return `
        <rect x="26" y="2" width="19" height="19" rx="3.5" fill="${fill}" stroke="#FFFFFF" stroke-width="2" />
        <text x="35.5" y="14.9" text-anchor="middle" fill="#FFFFFF" font-family="system-ui, -apple-system, sans-serif" font-size="9.5" font-weight="800">${displayValue}</text>
      `;
    case "unavailable":
      return `
        <circle cx="36" cy="11" r="7.5" fill="${fill}" stroke="#FFFFFF" stroke-width="1.8" stroke-dasharray="2.8 1.8" />
        <text x="36" y="14.2" text-anchor="middle" fill="#FFFFFF" font-family="system-ui, -apple-system, sans-serif" font-size="9.2" font-weight="800">${displayValue}</text>
      `;
  }
}

/**
 * Menghasilkan pin peta AksesKu:
 * - Tempat **belum dinilai** (tidak terpilih): lingkaran solid berwarna kategori
 *   dengan ikon putih ala Google Maps + indikator kecil "?" di sudut agar peta
 *   tetap lega, berwarna, dan tidak menjadi dinding abu-abu.
 * - Tempat **sudah dinilai** atau **sedang terpilih**: pin rounded-square berekor
 *   gaya landing page dengan lencana bentuk & warna status AA + angka skor.
 * - Seluruh input teks pengguna wajib di-escape sebelum disisipkan ke HTML.
 */
export function buildPinHtml(place: PinPlace, isSelected: boolean): string {
  const displayScore = toDisplayScore(place.score);
  const displayValue = displayScore === null ? "?" : String(displayScore);
  const statusFill = safeHexColor(place.color);
  const categoryColor = getCategoryIconColor(place.categorySlug);
  const isUnrated = place.label_key === "unavailable";
  const categoryIconSvg = getCategoryIconSvgPaths(place.categorySlug);
  const safeTitle = `${escapeHtml(place.name)} - ${escapeHtml(place.label)}`;

  const labelHtml =
    place.showLabel && !isSelected
      ? `<span class="aksesku-poi-label" style="color:${isUnrated ? categoryColor : "#10222B"}">${escapeHtml(truncateMapLabel(place.name))}</span>`
      : "";

  // Mode POI ringkas ala Google Maps untuk lokasi belum dinilai (tidak terpilih)
  if (isUnrated && !isSelected) {
    return `
      <div class="aksesku-poi-wrap" title="${safeTitle}">
        <div class="aksesku-pin-btn aksesku-poi-dot" data-selected="false">
          <svg aria-hidden="true" width="32" height="32" viewBox="0 0 32 32" style="filter: drop-shadow(0 2px 5px rgba(16,34,43,0.24)); overflow: visible;">
            <circle cx="15" cy="17" r="12.5" fill="${categoryColor}" stroke="#FFFFFF" stroke-width="2.2" />
            <g transform="translate(6.6, 8.6) scale(0.7)" style="color: #FFFFFF;">
              ${categoryIconSvg}
            </g>
            <circle cx="25.2" cy="7.2" r="5.6" fill="#455A64" stroke="#FFFFFF" stroke-width="1.5" />
            <text x="25.2" y="9.8" text-anchor="middle" fill="#FFFFFF" font-family="system-ui, -apple-system, sans-serif" font-size="7.6" font-weight="800">${displayValue}</text>
          </svg>
        </div>
        ${labelHtml}
      </div>
    `;
  }

  // Mode pin utama ala landing page (tempat berskor atau sedang dipilih)
  const width = isSelected ? 52 : 46;
  const height = isSelected ? 56 : 50;
  const pinBodyPath =
    "M12 10h18a8 8 0 0 1 8 8v15a8 8 0 0 1-8 8h-4.6L21 47l-4.4-6H12a8 8 0 0 1-8-8V18a8 8 0 0 1 8-8Z";

  const bodyFill = isUnrated ? categoryColor : statusFill;
  const bodyStroke = isSelected ? "#10222B" : "#FFFFFF";
  const bodyStrokeWidth = isSelected ? 3.2 : 2.5;

  const selectedOuterHalo = isSelected
    ? `<path d="${pinBodyPath}" fill="none" stroke="#FFB703" stroke-width="6.5" stroke-linejoin="round" />`
    : "";

  const statusBadgeSvg = buildStatusBadgeSvg(
    place.label_key,
    statusFill,
    displayValue
  );

  return `
    <div class="aksesku-poi-wrap" title="${safeTitle}">
      <div class="aksesku-pin-btn" data-selected="${isSelected ? "true" : "false"}">
        <svg aria-hidden="true" width="${width}" height="${height}" viewBox="0 0 48 50" style="filter: drop-shadow(0 4px 8px rgba(16,34,43,0.24)); overflow: visible;">
          ${selectedOuterHalo}
          <path d="${pinBodyPath}" fill="${bodyFill}" stroke="${bodyStroke}" stroke-width="${bodyStrokeWidth}" stroke-linejoin="round" />
          <g transform="translate(11.5, 16) scale(0.79)" style="color: #FFFFFF;">
            ${categoryIconSvg}
          </g>
          ${statusBadgeSvg}
        </svg>
      </div>
      ${labelHtml}
    </div>
  `;
}
