import { toDisplayScore, type ScoreLabelKey } from "@/config/scoring";

export type PinPlace = {
  name: string;
  score: number | null;
  label: string;
  label_key: ScoreLabelKey;
  color: string;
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

/**
 * Menghasilkan SVG marker geometris unik per label skor (docs/DESIGN.md §2.2 & §4).
 * Setiap label punya bentuk berbeda + warna solid AA + tepi putih 2.5px + angka skor.
 * Nama tempat berasal dari input pengguna, jadi wajib di-escape sebelum masuk HTML.
 */
export function buildPinHtml(place: PinPlace, isSelected: boolean): string {
  const displayScore = toDisplayScore(place.score);
  const displayValue = displayScore === null ? "?" : String(displayScore);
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
    <div class="aksesku-pin-btn" data-selected="${isSelected ? "true" : "false"}" title="${escapeHtml(place.name)} — ${escapeHtml(place.label)}">
      <svg width="${size}" height="${size}" viewBox="0 0 44 44" style="filter: drop-shadow(0 4px 8px rgba(16,34,43,0.24)); overflow: visible;">
        ${focusRing}
        ${shapeSvg}
        <text x="22" y="${textY}" text-anchor="middle" fill="#FFFFFF" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="800">${displayValue}</text>
      </svg>
    </div>
  `;
}
