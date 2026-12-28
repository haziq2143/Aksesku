import { IssueStatus, PlaceStatus, SubmissionStatus, type Prisma } from "@prisma/client";
import { CONTRIBUTOR_WEIGHTS } from "@/config/scoring";

export const TRUSTED_APPROVAL_THRESHOLD = 5;

export type TrustProgress = {
  trustLevel: number;
  approvedCount: number;
  threshold: number;
  isTrusted: boolean;
};

/**
 * Menaikkan trustLevel kontributor ke minTrustLevel (default: 2) secara otomatis
 * setelah jumlah kontribusi yang disetujui (checklist + lokasi + laporan hambatan)
 * mencapai TRUSTED_APPROVAL_THRESHOLD.
 */
export async function maybePromoteContributorTrustLevel(
  tx: Prisma.TransactionClient,
  userId: string
): Promise<boolean> {
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: { trustLevel: true },
  });
  if (!user || user.trustLevel >= CONTRIBUTOR_WEIGHTS.minTrustLevel) {
    return false;
  }

  const [approvedSubmissions, approvedPlaces, approvedIssues] = await Promise.all([
    tx.submission.count({
      where: { userId, status: SubmissionStatus.APPROVED },
    }),
    tx.place.count({
      where: { createdById: userId, status: PlaceStatus.APPROVED },
    }),
    tx.issueReport.count({
      where: {
        userId,
        status: { in: [IssueStatus.APPROVED, IssueStatus.RESOLVED] },
      },
    }),
  ]);

  const totalApproved = approvedSubmissions + approvedPlaces + approvedIssues;
  if (totalApproved < TRUSTED_APPROVAL_THRESHOLD) {
    return false;
  }

  await tx.user.update({
    where: { id: userId },
    data: { trustLevel: CONTRIBUTOR_WEIGHTS.minTrustLevel },
  });

  return true;
}
