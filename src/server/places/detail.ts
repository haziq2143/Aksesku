import { IssueStatus, SubmissionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/server/auth";
import type { ScoringSubmissionInput } from "@/server/score/ScoreService";
import {
  buildPlaceDetailData,
  canViewPlace,
  type ApprovedIssueRecord,
  type PlaceDetailData,
  type StoredPlaceScoreRecord,
} from "./detail-mapper";

export type {
  ActiveIssueDto,
  CategoryScoreDto,
  PlaceDetailData,
} from "./detail-mapper";

/**
 * Mengambil detail fasilitas publik dari PostgreSQL beserta skor per profil,
 * skor per kategori A–F (dengan answered_count/total_count), item bermasalah,
 * jumlah kontributor, kelengkapan, dan tanggal pembaruan terakhir.
 *
 * Mengembalikan null bila lokasi tidak ada atau berstatus non-APPROVED
 * bagi pengunjung selain pembuat lokasi / ADMIN.
 */
export async function getPlaceDetail(
  placeId: string,
  rawProfile?: string | null
): Promise<PlaceDetailData | null> {
  if (!placeId || placeId.trim().length === 0) {
    return null;
  }

  const now = new Date();
  const [place, viewer] = await Promise.all([
    prisma.place.findUnique({
      where: { id: placeId },
      select: {
        id: true,
        name: true,
        address: true,
        latitude: true,
        longitude: true,
        source: true,
        status: true,
        createdById: true,
        category: {
          select: {
            slug: true,
            name: true,
          },
        },
        submissions: {
          where: {
            status: SubmissionStatus.APPROVED,
          },
          select: {
            id: true,
            userId: true,
            status: true,
            createdAt: true,
            updatedAt: true,
            user: {
              select: {
                role: true,
                trustLevel: true,
              },
            },
            answers: {
              select: {
                value: true,
                criterion: {
                  select: {
                    code: true,
                  },
                },
              },
            },
          },
        },
        issueReports: {
          where: {
            status: IssueStatus.APPROVED,
            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            category: true,
            severity: true,
            title: true,
            description: true,
            isTemporary: true,
            durationHours: true,
            expiresAt: true,
            createdAt: true,
          },
        },
        scores: {
          select: {
            score: true,
            completeness: true,
            contributorCount: true,
            updatedAt: true,
            profile: {
              select: {
                code: true,
              },
            },
          },
        },
      },
    }),
    getCurrentUser().catch(() => null),
  ]);

  if (!place) {
    return null;
  }

  if (!canViewPlace(place, viewer)) {
    return null;
  }

  const approvedSubmissions: ScoringSubmissionInput[] = place.submissions.map(
    (sub) => ({
      id: sub.id,
      userId: sub.userId,
      status: sub.status,
      createdAt: sub.createdAt,
      updatedAt: sub.updatedAt,
      userRole: sub.user.role,
      userTrustLevel: sub.user.trustLevel,
      answers: sub.answers.map((ans) => ({
        criterionCode: ans.criterion.code,
        value: ans.value,
      })),
    })
  );

  const approvedIssues: ApprovedIssueRecord[] = place.issueReports.map(
    (issue) => ({
      id: issue.id,
      category: issue.category,
      severity: issue.severity,
      title: issue.title,
      description: issue.description,
      isTemporary: issue.isTemporary,
      durationHours: issue.durationHours,
      expiresAt: issue.expiresAt,
      createdAt: issue.createdAt,
    })
  );

  const storedScores: StoredPlaceScoreRecord[] = place.scores.map((s) => ({
    profileCode: s.profile.code,
    score: s.score,
    completeness: s.completeness,
    contributorCount: s.contributorCount,
    updatedAt: s.updatedAt,
  }));

  return buildPlaceDetailData(
    place,
    approvedSubmissions,
    rawProfile,
    approvedIssues,
    now,
    storedScores
  );
}
