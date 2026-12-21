/**
 * Geometri 8 ikon kategori fasilitas publik AksesKu (grid 24x24, live area 20x20).
 * Sumber tervalidasi oleh skill generate-icons (.icon-work/icons.json, 0 error / 0 warning).
 * Modul terpisah dari src/components/ui/Icons.tsx agar ikon eksisting tetap utuh.
 */

export type FacilityCategorySlug =
  | "rumah-sakit"
  | "stasiun"
  | "kampus"
  | "kantor-layanan"
  | "perpustakaan"
  | "taman"
  | "pusat-belanja"
  | "tempat-ibadah";

export const CATEGORY_ICON_ITEMS: readonly {
  slug: FacilityCategorySlug;
  label: string;
  color: string;
  tint: string;
}[] = [
  { slug: "rumah-sakit", label: "Rumah sakit / puskesmas", color: "#B91C1C", tint: "#FEE2E2" },
  { slug: "stasiun", label: "Stasiun / terminal / halte", color: "#1D4ED8", tint: "#DBEAFE" },
  { slug: "kampus", label: "Kampus / sekolah", color: "#4338CA", tint: "#E0E7FF" },
  { slug: "kantor-layanan", label: "Kantor layanan publik", color: "#0E5A6B", tint: "#E5F1F3" },
  { slug: "perpustakaan", label: "Perpustakaan", color: "#78350F", tint: "#FEF3C7" },
  { slug: "taman", label: "Taman / ruang terbuka", color: "#15803D", tint: "#DCFCE7" },
  { slug: "pusat-belanja", label: "Pasar / pusat belanja", color: "#9D174D", tint: "#FCE7F3" },
  { slug: "tempat-ibadah", label: "Tempat ibadah", color: "#0F766E", tint: "#CCFBF1" },
] as const;

const CATEGORY_COLOR_BY_SLUG: Record<FacilityCategorySlug, string> = {
  "rumah-sakit": "#B91C1C",
  stasiun: "#1D4ED8",
  kampus: "#4338CA",
  "kantor-layanan": "#0E5A6B",
  perpustakaan: "#78350F",
  taman: "#15803D",
  "pusat-belanja": "#9D174D",
  "tempat-ibadah": "#0F766E",
};

const CATEGORY_TINT_BY_SLUG: Record<FacilityCategorySlug, string> = {
  "rumah-sakit": "#FEE2E2",
  stasiun: "#DBEAFE",
  kampus: "#E0E7FF",
  "kantor-layanan": "#E5F1F3",
  perpustakaan: "#FEF3C7",
  taman: "#DCFCE7",
  "pusat-belanja": "#FCE7F3",
  "tempat-ibadah": "#CCFBF1",
};

export function getCategoryIconColor(slug?: string | null): string {
  if (isKnownCategorySlug(slug)) {
    return CATEGORY_COLOR_BY_SLUG[slug];
  }
  return "#455A64";
}

export function getCategoryIconTint(slug?: string | null): string {
  if (isKnownCategorySlug(slug)) {
    return CATEGORY_TINT_BY_SLUG[slug];
  }
  return "#E8EEF0";
}

const CATEGORY_ICON_PATHS: Record<FacilityCategorySlug, string> = {
  "rumah-sakit":
    `<rect x="4" y="4" width="16" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />` +
    `<path d="M12 8.2v7.6M8.2 12h7.6" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" />`,
  stasiun:
    `<rect x="5" y="3.5" width="14" height="13.5" rx="2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />` +
    `<path d="M5 11.5h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />` +
    `<circle cx="8.8" cy="14.3" r="0.95" fill="currentColor" />` +
    `<circle cx="15.2" cy="14.3" r="0.95" fill="currentColor" />` +
    `<path d="M8.2 17l-2.2 3.2M15.8 17l2.2 3.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />`,
  kampus:
    `<path d="M12 4.5L3 9l9 4.5L21 9l-9-4.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />` +
    `<path d="M6.5 11v4.8c0 1.4 2.5 2.7 5.5 2.7s5.5-1.3 5.5-2.7V11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />` +
    `<path d="M21 9v5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />`,
  "kantor-layanan":
    `<path d="M3.5 9.2L12 4l8.5 5.2H3.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />` +
    `<path d="M6.5 9.5v7.5M12 9.5v7.5M17.5 9.5v7.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />` +
    `<path d="M4 17h16M3 20h18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />`,
  perpustakaan:
    `<path d="M12 6.5c-1.8-1.4-4.2-2-7-2a1.5 1.5 0 0 0-1.5 1.5v11.5a1 1 0 0 0 1 1c2.8 0 5.5.5 7.5 1.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />` +
    `<path d="M12 6.5c1.8-1.4 4.2-2 7-2a1.5 1.5 0 0 1 1.5 1.5v11.5a1 1 0 0 1-1 1c-2.8 0-5.5.5-7.5 1.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />` +
    `<path d="M12 6.5v13.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />`,
  taman:
    `<path d="M12 3.5l-5.5 6.8h2.6l-3.6 5.2h13l-3.6-5.2h2.6L12 3.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />` +
    `<path d="M12 15.5v4.8M8 20.3h8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />`,
  "pusat-belanja":
    `<path d="M5 8.5h14l-1 10.2a1.8 1.8 0 0 1-1.8 1.6H7.8A1.8 1.8 0 0 1 6 18.7L5 8.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />` +
    `<path d="M8.8 8.5V7a3.2 3.2 0 0 1 6.4 0v1.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />` +
    `<circle cx="9.3" cy="12.6" r="0.9" fill="currentColor" />` +
    `<circle cx="14.7" cy="12.6" r="0.9" fill="currentColor" />`,
  "tempat-ibadah":
    `<path d="M12 3.5v2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />` +
    `<path d="M6 12.5c0-3.8 2.8-6 6-7 3.2 1 6 3.2 6 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />` +
    `<path d="M4 12.5h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />` +
    `<path d="M5.5 12.5v7.5h13v-7.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />` +
    `<path d="M10 20v-3.5a2 2 0 0 1 4 0V20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />`,
};

const FALLBACK_CATEGORY_PATH =
  `<rect x="5" y="4.5" width="14" height="15.5" rx="2" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />` +
  `<path d="M9.2 9h1.2M13.6 9h1.2M9.2 13h1.2M13.6 13h1.2M10.5 20v-3.5h3V20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />`;

export function isKnownCategorySlug(
  slug?: string | null
): slug is FacilityCategorySlug {
  if (!slug) return false;
  return Object.prototype.hasOwnProperty.call(CATEGORY_ICON_PATHS, slug);
}

/**
 * Mengembalikan markup SVG statis aman (tanpa interpolasi input pengguna)
 * untuk ikon kategori fasilitas di dalam pin peta Leaflet DivIcon.
 */
export function getCategoryIconSvgPaths(slug?: string | null): string {
  if (isKnownCategorySlug(slug)) {
    return CATEGORY_ICON_PATHS[slug];
  }
  return FALLBACK_CATEGORY_PATH;
}
