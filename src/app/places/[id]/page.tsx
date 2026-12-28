import { notFound } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import {
  getMyPendingIssuesForPlace,
  getPlaceDetail,
} from "@/server/places/detail";
import { PlaceDetailClient } from "@/components/places/PlaceDetailClient";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ profile?: string }>;
};

export default async function PlaceDetailPage({
  params,
  searchParams,
}: PageProps) {
  const { id } = await params;
  const { profile } = await searchParams;

  const [detail, viewer] = await Promise.all([
    getPlaceDetail(id, profile),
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
