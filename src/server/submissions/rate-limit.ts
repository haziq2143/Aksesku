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

const aiAuditBuckets = new Map<string, number[]>();
const MAX_AI_AUDIT_BUCKETS = 2000;

export type AiAuditRateLimitResult = {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
};

/**
 * Sliding-window rate limiter per user untuk /api/ai/audit-photo
 * (maks. 15 permintaan/jam per instance agar kuota Gemini tidak habis di-spam).
 */
export function checkAiAuditRateLimit(
  userId: string,
  nowMs: number = Date.now()
): AiAuditRateLimitResult {
  const windowStart = nowMs - RATE_LIMITS.aiAuditWindowMs;
  const recent = (aiAuditBuckets.get(userId) ?? []).filter((ts) => ts > windowStart);

  if (recent.length >= RATE_LIMITS.maxAiAuditsPerHour) {
    const oldest = recent[0] ?? nowMs;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + RATE_LIMITS.aiAuditWindowMs - nowMs) / 1000)
    );
    aiAuditBuckets.set(userId, recent);
    return { allowed: false, retryAfterSeconds, remaining: 0 };
  }

  recent.push(nowMs);
  aiAuditBuckets.set(userId, recent);

  if (aiAuditBuckets.size > MAX_AI_AUDIT_BUCKETS) {
    for (const [key, timestamps] of aiAuditBuckets) {
      const pruned = timestamps.filter((ts) => ts > windowStart);
      if (pruned.length === 0) {
        aiAuditBuckets.delete(key);
      } else {
        aiAuditBuckets.set(key, pruned);
      }
    }
  }

  return {
    allowed: true,
    retryAfterSeconds: 0,
    remaining: Math.max(0, RATE_LIMITS.maxAiAuditsPerHour - recent.length),
  };
}
