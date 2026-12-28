import { DEFAULT_PROFILE_API, type ProfileApiCode } from "@/config/scoring";
import { getCurrentUser } from "@/server/auth";
import type { HeaderUser } from "@/components/layout/SiteHeader";
import { AccessibilityMapExplorer } from "@/components/map/AccessibilityMapExplorer";

type MapPageProps = {
  searchParams: Promise<{
    profile?: string;
    category?: string;
    province?: string;
    q?: string;
  }>;
};

const VALID_PROFILES = new Set<ProfileApiCode>([
  "wheelchair",
  "blind",
  "deaf",
  "elderly",
]);
const CATEGORY_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export default async function MapPage({ searchParams }: MapPageProps) {
  const {
    profile: rawProfile,
    category: rawCategory,
    province: rawProvince,
    q: rawQuery,
  } = await searchParams;
  const initialProfile: ProfileApiCode =
    rawProfile && VALID_PROFILES.has(rawProfile as ProfileApiCode)
      ? (rawProfile as ProfileApiCode)
      : DEFAULT_PROFILE_API;
  const initialCategory =
    rawCategory &&
    rawCategory.length <= 60 &&
    CATEGORY_SLUG_PATTERN.test(rawCategory)
      ? rawCategory
      : "";
  const initialProvince =
    rawProvince &&
    rawProvince.length <= 80 &&
    CATEGORY_SLUG_PATTERN.test(rawProvince)
      ? rawProvince
      : "";
  const initialQuery =
    typeof rawQuery === "string" ? rawQuery.trim().slice(0, 100) : "";

  let user: HeaderUser = null;
  try {
    const current = await getCurrentUser();
    if (current) {
      user = { id: current.id, name: current.name, role: current.role };
    }
  } catch {
    user = null;
  }

  return (
    <AccessibilityMapExplorer
      initialProfile={initialProfile}
      initialCategory={initialCategory}
      initialProvince={initialProvince}
      initialQuery={initialQuery}
      user={user}
    />
  );
}
