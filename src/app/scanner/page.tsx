import type { Metadata } from "next";
import { LiveBarrierScanner } from "@/components/scanner/LiveBarrierScanner";
import type { ProfileApiCode } from "@/config/scoring";
import type { ArScanMode } from "@/lib/localDetector";

export const metadata: Metadata = {
  title: "Live AR Barrier Scanner & Crosswalk Assist — AksesKu",
  description:
    "Pemindai hambatan aksesibilitas dan asisten penyeberangan berbasis radar objek lokal + Gemini Vision dengan audio spasial.",
};

export const dynamic = "force-dynamic";

const VALID_PROFILES = new Set<ProfileApiCode>([
  "wheelchair",
  "blind",
  "deaf",
  "elderly",
]);

export default async function ScannerPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const rawProfile = typeof sp.profile === "string" ? sp.profile.toLowerCase() : "";
  const rawMode = typeof sp.mode === "string" ? sp.mode.toLowerCase() : "";

  const initialProfile: ProfileApiCode = VALID_PROFILES.has(
    rawProfile as ProfileApiCode
  )
    ? (rawProfile as ProfileApiCode)
    : "wheelchair";

  const initialMode: ArScanMode =
    rawMode === "crosswalk" ? "crosswalk" : "barrier";

  return (
    <LiveBarrierScanner
      initialProfile={initialProfile}
      initialMode={initialMode}
    />
  );
}
