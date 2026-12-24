/**
 * Konfigurasi rate limit sesuai docs/CONTRACT.md §8:
 * - Maksimal 10 submission checklist per user per jam.
 * - Maksimal 5 pengajuan lokasi baru per user per hari.
 *
 * Menggunakan hitungan langsung dari PostgreSQL (bukan Map in-memory)
 * agar aman di deployment serverless multi-instance (Vercel).
 */

export const RATE_LIMITS = {
  maxSubmissionsPerHour: 10,
  submissionWindowMs: 60 * 60 * 1000,
  maxPlaceProposalsPerDay: 5,
  placeProposalWindowMs: 24 * 60 * 60 * 1000,
  maxIssueReportsPerDay: 10,
  issueReportWindowMs: 24 * 60 * 60 * 1000,
  maxAiAuditsPerHour: 15,
  aiAuditWindowMs: 60 * 60 * 1000,
} as const;

export function getSubmissionWindowStart(now: Date = new Date()): Date {
  return new Date(now.getTime() - RATE_LIMITS.submissionWindowMs);
}

export function getPlaceProposalWindowStart(now: Date = new Date()): Date {
  return new Date(now.getTime() - RATE_LIMITS.placeProposalWindowMs);
}

export function getIssueReportWindowStart(now: Date = new Date()): Date {
  return new Date(now.getTime() - RATE_LIMITS.issueReportWindowMs);
}

export function isSubmissionRateLimited(recentSubmissionCount: number): boolean {
  return recentSubmissionCount >= RATE_LIMITS.maxSubmissionsPerHour;
}

export function isPlaceProposalRateLimited(recentProposalCount: number): boolean {
  return recentProposalCount >= RATE_LIMITS.maxPlaceProposalsPerDay;
}

export function isIssueReportRateLimited(recentIssueCount: number): boolean {
  return recentIssueCount >= RATE_LIMITS.maxIssueReportsPerDay;
}
