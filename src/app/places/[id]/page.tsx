import { DEFAULT_PROFILE_API, type ProfileApiCode } from "@/config/scoring";
import {
  PlaceDetailClient,
  type PlaceDetailPreviewData,
} from "@/components/places/PlaceDetailClient";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ profile?: string }>;
};

const VALID_PROFILES = new Set<ProfileApiCode>([
  "wheelchair",
  "blind",
  "deaf",
  "elderly",
]);

// TODO: ganti dengan getPlaceDetail(id, profile) dari src/server pada Hari 5 (feat/fe-integrate-places)
function buildDummyDetail(id: string): PlaceDetailPreviewData {
  const isUnavailable = id === "contoh-8";

  if (isUnavailable) {
    return {
      id,
      name: "Tempat Contoh 8 — Ruang Publik Baru",
      categoryName: "Tempat ibadah",
      address: "Jl. Contoh Akses No. 8 (Data Demonstrasi)",
      contributorCount: 0,
      completeness: 0,
      lastUpdated: null,
      dataLimited: true,
      isMock: true,
      scoresByProfile: {
        wheelchair: null,
        blind: null,
        deaf: null,
        elderly: null,
      },
      categoriesByProfile: {
        wheelchair: [
          { code: "A", name: "Akses masuk", score: null },
          { code: "B", name: "Pergerakan dalam bangunan", score: null },
          { code: "C", name: "Toilet", score: null },
          { code: "D", name: "Navigasi dan informasi", score: null },
          { code: "E", name: "Parkir dan drop-off", score: null },
          { code: "F", name: "Layanan pendukung", score: null },
        ],
        blind: [
          { code: "A", name: "Akses masuk", score: null },
          { code: "B", name: "Pergerakan dalam bangunan", score: null },
          { code: "C", name: "Toilet", score: null },
          { code: "D", name: "Navigasi dan informasi", score: null },
          { code: "E", name: "Parkir dan drop-off", score: null },
          { code: "F", name: "Layanan pendukung", score: null },
        ],
        deaf: [
          { code: "A", name: "Akses masuk", score: null },
          { code: "B", name: "Pergerakan dalam bangunan", score: null },
          { code: "C", name: "Toilet", score: null },
          { code: "D", name: "Navigasi dan informasi", score: null },
          { code: "E", name: "Parkir dan drop-off", score: null },
          { code: "F", name: "Layanan pendukung", score: null },
        ],
        elderly: [
          { code: "A", name: "Akses masuk", score: null },
          { code: "B", name: "Pergerakan dalam bangunan", score: null },
          { code: "C", name: "Toilet", score: null },
          { code: "D", name: "Navigasi dan informasi", score: null },
          { code: "E", name: "Parkir dan drop-off", score: null },
          { code: "F", name: "Layanan pendukung", score: null },
        ],
      },
      problemItems: [],
    };
  }

  return {
    id,
    name:
      id === "contoh-1"
        ? "Tempat Contoh 1 — Layanan Kesehatan"
        : `Tempat Contoh (${id})`,
    categoryName: "Rumah sakit dan puskesmas",
    address: "Jl. Contoh Akses No. 1 (Data Demonstrasi)",
    contributorCount: 5,
    completeness: 0.88,
    lastUpdated: "2026-12-16T09:00:00+07:00",
    dataLimited: false,
    isMock: true,
    scoresByProfile: {
      wheelchair: 86,
      blind: 67,
      deaf: 76,
      elderly: 82,
    },
    categoriesByProfile: {
      wheelchair: [
        { code: "A", name: "Akses masuk", score: 92 },
        { code: "B", name: "Pergerakan dalam bangunan", score: 85 },
        { code: "C", name: "Toilet", score: 90 },
        { code: "D", name: "Navigasi dan informasi", score: 50 },
        { code: "E", name: "Parkir dan drop-off", score: 80 },
        { code: "F", name: "Layanan pendukung", score: 85 },
      ],
      blind: [
        { code: "A", name: "Akses masuk", score: 82 },
        { code: "B", name: "Pergerakan dalam bangunan", score: 58 },
        { code: "C", name: "Toilet", score: 75 },
        { code: "D", name: "Navigasi dan informasi", score: 42 },
        { code: "E", name: "Parkir dan drop-off", score: 70 },
        { code: "F", name: "Layanan pendukung", score: 85 },
      ],
      deaf: [
        { code: "A", name: "Akses masuk", score: 90 },
        { code: "B", name: "Pergerakan dalam bangunan", score: 84 },
        { code: "C", name: "Toilet", score: 88 },
        { code: "D", name: "Navigasi dan informasi", score: 66 },
        { code: "E", name: "Parkir dan drop-off", score: 75 },
        { code: "F", name: "Layanan pendukung", score: 80 },
      ],
      elderly: [
        { code: "A", name: "Akses masuk", score: 90 },
        { code: "B", name: "Pergerakan dalam bangunan", score: 80 },
        { code: "C", name: "Toilet", score: 86 },
        { code: "D", name: "Navigasi dan informasi", score: 62 },
        { code: "E", name: "Parkir dan drop-off", score: 80 },
        { code: "F", name: "Layanan pendukung", score: 85 },
      ],
    },
    problemItems: [
      { code: "D1", label: "Guiding block menerus", severity: "no" },
      {
        code: "B2",
        label: "Tombol lift taktil/braille atau pengumuman suara",
        severity: "partial",
      },
      {
        code: "D3",
        label: "Informasi visual untuk layanan",
        severity: "partial",
      },
    ],
  };
}

export default async function PlaceDetailPage({
  params,
  searchParams,
}: PageProps) {
  const { id } = await params;
  const { profile: rawProfile } = await searchParams;
  const initialProfile: ProfileApiCode =
    rawProfile && VALID_PROFILES.has(rawProfile as ProfileApiCode)
      ? (rawProfile as ProfileApiCode)
      : DEFAULT_PROFILE_API;

  const data = buildDummyDetail(id);

  return <PlaceDetailClient data={data} initialProfile={initialProfile} />;
}
