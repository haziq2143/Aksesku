import { isKnownCategorySlug, type FacilityCategorySlug } from "./category-icons";

type CategoryIconProps = {
  slug?: string | null;
  size?: number;
  className?: string;
};

/**
 * Komponen React ikon kategori fasilitas (grid 24x24, stroke 2px round).
 * Terpisah dari src/components/ui/Icons.tsx agar seluruh ikon eksisting tidak diubah.
 */
export function CategoryIcon({
  slug,
  size = 16,
  className = "",
}: CategoryIconProps) {
  const safeSlug: FacilityCategorySlug | "fallback" = isKnownCategorySlug(slug)
    ? slug
    : "fallback";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {safeSlug === "rumah-sakit" && (
        <>
          <rect x="4" y="4" width="16" height="16" rx="3" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M12 8.2v7.6M8.2 12h7.6" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
        </>
      )}
      {safeSlug === "stasiun" && (
        <>
          <rect x="5" y="3.5" width="14" height="13.5" rx="2.5" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M5 11.5h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <circle cx="8.8" cy="14.3" r="0.95" fill="currentColor" />
          <circle cx="15.2" cy="14.3" r="0.95" fill="currentColor" />
          <path d="M8.2 17l-2.2 3.2M15.8 17l2.2 3.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {safeSlug === "kampus" && (
        <>
          <path d="M12 4.5L3 9l9 4.5L21 9l-9-4.5z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M6.5 11v4.8c0 1.4 2.5 2.7 5.5 2.7s5.5-1.3 5.5-2.7V11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M21 9v5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {safeSlug === "kantor-layanan" && (
        <>
          <path d="M3.5 9.2L12 4l8.5 5.2H3.5z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M6.5 9.5v7.5M12 9.5v7.5M17.5 9.5v7.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M4 17h16M3 20h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {safeSlug === "perpustakaan" && (
        <>
          <path d="M12 6.5c-1.8-1.4-4.2-2-7-2a1.5 1.5 0 0 0-1.5 1.5v11.5a1 1 0 0 0 1 1c2.8 0 5.5.5 7.5 1.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M12 6.5c1.8-1.4 4.2-2 7-2a1.5 1.5 0 0 1 1.5 1.5v11.5a1 1 0 0 1-1 1c-2.8 0-5.5.5-7.5 1.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M12 6.5v13.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {safeSlug === "taman" && (
        <>
          <path d="M12 3.5l-5.5 6.8h2.6l-3.6 5.2h13l-3.6-5.2h2.6L12 3.5z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M12 15.5v4.8M8 20.3h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {safeSlug === "pusat-belanja" && (
        <>
          <path d="M5 8.5h14l-1 10.2a1.8 1.8 0 0 1-1.8 1.6H7.8A1.8 1.8 0 0 1 6 18.7L5 8.5z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M8.8 8.5V7a3.2 3.2 0 0 1 6.4 0v1.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <circle cx="9.3" cy="12.6" r="0.9" fill="currentColor" />
          <circle cx="14.7" cy="12.6" r="0.9" fill="currentColor" />
        </>
      )}
      {safeSlug === "tempat-ibadah" && (
        <>
          <path d="M12 3.5v2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M6 12.5c0-3.8 2.8-6 6-7 3.2 1 6 3.2 6 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 12.5h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M5.5 12.5v7.5h13v-7.5" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M10 20v-3.5a2 2 0 0 1 4 0V20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {safeSlug === "fallback" && (
        <>
          <rect x="5" y="4.5" width="14" height="15.5" rx="2" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M9.2 9h1.2M13.6 9h1.2M9.2 13h1.2M13.6 13h1.2M10.5 20v-3.5h3V20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}
