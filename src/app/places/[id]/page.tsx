import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import {
  getMyPendingIssuesForPlace,
  getPlaceDetail,
} from "@/server/places/detail";
import { PlaceDetailClient } from "@/components/places/PlaceDetailClient";

const getCachedPlaceDetail = cache((id: string, profile?: string) =>
  getPlaceDetail(id, profile)
);

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ profile?: string }>;
};

export async function generateMetadata({
  params,
  searchParams,
}: PageProps): Promise<Metadata> {
  const { id } = await params;
  const { profile } = await searchParams;
  const detail = await getCachedPlaceDetail(id, profile).catch(() => null);
  if (!detail) {
    return {
      title: "Lokasi tidak ditemukan",
    };
  }

  const scoreText =
    detail.score.total !== null
      ? `Skor ${Math.round(detail.score.total)}/100 (${detail.score.label})`
      : "Belum ada penilaian";
  const description = `${detail.place.category.name} — ${scoreText}. Cek rincian 6 kategori aksesibilitas dan peringatan hambatan aktif di AksesKu.`;

  return {
    title: detail.place.name,
    description,
    openGraph: {
      title: `${detail.place.name} — AksesKu`,
      description,
      type: "article",
      locale: "id_ID",
    },
    twitter: {
      card: "summary",
      title: `${detail.place.name} — AksesKu`,
      description,
    },
  };
}

export default async function PlaceDetailPage({
  params,
  searchParams,
}: PageProps) {
  const { id } = await params;
  const { profile } = await searchParams;

  const [detail, viewer] = await Promise.all([
    getCachedPlaceDetail(id, profile),
    getCurrentUser().catch(() => null),
  ]);
  if (!detail) {
    notFound();
  }

  const myPendingIssues = viewer
    ? await getMyPendingIssuesForPlace(detail.place.id, viewer.id)
    : [];

  return (
    <PlaceDetailClient
      data={detail}
      isSignedIn={Boolean(viewer)}
      myPendingIssues={myPendingIssues}
    />
  );
}
