import { prisma } from "@/lib/prisma";
import { requireUser } from "@/server/auth";

export type MySubmissionItem = {
  id: string;
  status: "pending" | "approved" | "rejected" | "superseded";
  notes: string | null;
  created_at: string;
  answers_count: number;
  place: {
    id: string;
    name: string;
    category_name: string;
  };
};

export type MyProposedPlaceItem = {
  id: string;
  name: string;
  category_name: string;
  address: string | null;
  status: "pending" | "approved" | "rejected";
  created_at: string;
};

/**
 * Mengambil riwayat kontribusi checklist dan pengajuan lokasi milik user yang sedang login.
 * IDOR-safe: userId diambil mutlak dari requireUser(), tidak pernah dari input klien.
 */
export async function getMySubmissions(): Promise<{
  submissions: MySubmissionItem[];
  proposedPlaces: MyProposedPlaceItem[];
}> {
  const user = await requireUser();

  const [submissions, places] = await Promise.all([
    prisma.submission.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        notes: true,
        createdAt: true,
        place: {
          select: {
            id: true,
            name: true,
            category: {
              select: { name: true },
            },
          },
        },
        _count: {
          select: { answers: true },
        },
      },
    }),
    prisma.place.findMany({
      where: { createdById: user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        address: true,
        status: true,
        createdAt: true,
        category: {
          select: { name: true },
        },
      },
    }),
  ]);

  return {
    submissions: submissions.map((sub) => ({
      id: sub.id,
      status: sub.status.toLowerCase() as MySubmissionItem["status"],
      notes: sub.notes,
      created_at: sub.createdAt.toISOString(),
      answers_count: sub._count.answers,
      place: {
        id: sub.place.id,
        name: sub.place.name,
        category_name: sub.place.category.name,
      },
    })),
    proposedPlaces: places.map((place) => ({
      id: place.id,
      name: place.name,
      category_name: place.category.name,
      address: place.address,
      status: place.status.toLowerCase() as MyProposedPlaceItem["status"],
      created_at: place.createdAt.toISOString(),
    })),
  };
}
