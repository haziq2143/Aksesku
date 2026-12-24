import {
  ISSUE_CATEGORY_BY_CODE,
  ISSUE_SEVERITY_BY_CODE,
  type IssueSeverityApiCode,
} from "@/config/issues";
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

export type MyIssueReportItem = {
  id: string;
  title: string;
  category_label: string;
  severity: IssueSeverityApiCode;
  severity_label: string;
  status: "pending" | "approved" | "rejected" | "resolved";
  duration_hours: number | null;
  expires_at: string | null;
  created_at: string;
  place: {
    id: string;
    name: string;
  };
};

/**
 * Mengambil riwayat kontribusi checklist, pengajuan lokasi, dan laporan hambatan milik user yang sedang login.
 * IDOR-safe: userId diambil mutlak dari requireUser(), tidak pernah dari input klien.
 */
export async function getMySubmissions(): Promise<{
  submissions: MySubmissionItem[];
  proposedPlaces: MyProposedPlaceItem[];
  issueReports: MyIssueReportItem[];
}> {
  const user = await requireUser();

  const [submissions, places, issueReports] = await Promise.all([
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
    prisma.issueReport.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        category: true,
        severity: true,
        status: true,
        durationHours: true,
        expiresAt: true,
        createdAt: true,
        place: {
          select: {
            id: true,
            name: true,
          },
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
    issueReports: issueReports.map((issue) => ({
      id: issue.id,
      title: issue.title,
      category_label: ISSUE_CATEGORY_BY_CODE[issue.category].label,
      severity: ISSUE_SEVERITY_BY_CODE[issue.severity].apiCode,
      severity_label: ISSUE_SEVERITY_BY_CODE[issue.severity].label,
      status: issue.status.toLowerCase() as MyIssueReportItem["status"],
      duration_hours: issue.durationHours,
      expires_at: issue.expiresAt ? issue.expiresAt.toISOString() : null,
      created_at: issue.createdAt.toISOString(),
      place: {
        id: issue.place.id,
        name: issue.place.name,
      },
    })),
  };
}
