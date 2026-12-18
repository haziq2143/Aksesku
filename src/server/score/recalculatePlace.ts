import { SubmissionStatus, type Prisma, type PrismaClient } from "@prisma/client";
import { PROFILES } from "@/config/scoring";
import { prisma } from "@/lib/prisma";
import {
  calculatePlaceScores,
  type PlaceScoringResult,
  type ScoringSubmissionInput,
} from "./ScoreService";

type DbClient = PrismaClient | Prisma.TransactionClient;

/**
 * Mengambil seluruh submission APPROVED untuk satu Place, menghitung ulang
 * skor keempat profil melalui ScoreService, dan meng-upsert PlaceScore.
 *
 * Idempotent: memanggil berulang dengan data sama menghasilkan skor identik.
 * Menerima optional `tx` agar moderasi admin dapat menggabungkan perubahan status
 * submission + recalculatePlace dalam satu transaksi Prisma yang atomik.
 */
export async function recalculatePlace(
  placeId: string,
  db: DbClient = prisma
): Promise<PlaceScoringResult> {
  const [approvedSubmissions, dbProfiles] = await Promise.all([
    db.submission.findMany({
      where: {
        placeId,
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
    }),
    db.profile.findMany({
      select: {
        id: true,
        code: true,
      },
    }),
  ]);

  const scoringInputs: ScoringSubmissionInput[] = approvedSubmissions.map(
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

  const result = calculatePlaceScores(scoringInputs);
  const profileIdByCode = new Map(dbProfiles.map((p) => [p.code, p.id]));

  for (const profile of PROFILES) {
    const profileId = profileIdByCode.get(profile.code);
    if (!profileId) {
      throw new Error(
        `Profil '${profile.code}' belum ada di database. Jalankan npm run db:seed.`
      );
    }

    const computed = result.profiles[profile.code];

    await db.placeScore.upsert({
      where: {
        placeId_profileId: {
          placeId,
          profileId,
        },
      },
      update: {
        score: computed.score,
        completeness: computed.completeness,
        contributorCount: computed.contributorCount,
      },
      create: {
        placeId,
        profileId,
        score: computed.score,
        completeness: computed.completeness,
        contributorCount: computed.contributorCount,
      },
    });
  }

  return result;
}
