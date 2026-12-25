-- Tambahkan metadata AI Auto-Audit (Gemini Vision) ke Submission
ALTER TABLE "Submission"
  ADD COLUMN IF NOT EXISTS "aiAuditSummary" TEXT,
  ADD COLUMN IF NOT EXISTS "aiPhotoQuality" TEXT,
  ADD COLUMN IF NOT EXISTS "aiMatchScore" INTEGER,
  ADD COLUMN IF NOT EXISTS "aiMismatchFlags" JSONB;

-- Enum IssueReport (idempoten untuk lingkungan lokal maupun produksi baru)
DO $$ BEGIN
  CREATE TYPE "IssueCategory" AS ENUM (
    'GUIDING_BLOCK',
    'RAMP_OR_ACCESS',
    'ELEVATOR_OR_LIFT',
    'TOILET',
    'CROSSING_OR_PATH',
    'OTHER'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "IssueSeverity" AS ENUM ('CRITICAL', 'MODERATE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "IssueStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'RESOLVED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Tabel IssueReport (mendukung Temporary Alert 24-72 jam + moderasi admin)
CREATE TABLE IF NOT EXISTS "IssueReport" (
  "id" TEXT NOT NULL,
  "placeId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "category" "IssueCategory" NOT NULL,
  "severity" "IssueSeverity" NOT NULL DEFAULT 'MODERATE',
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "status" "IssueStatus" NOT NULL DEFAULT 'PENDING',
  "isTemporary" BOOLEAN NOT NULL DEFAULT true,
  "durationHours" INTEGER DEFAULT 48,
  "expiresAt" TIMESTAMP(3),
  "reviewedById" TEXT,
  "resolvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "IssueReport_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "IssueReport"
  ADD COLUMN IF NOT EXISTS "isTemporary" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "durationHours" INTEGER DEFAULT 48,
  ADD COLUMN IF NOT EXISTS "expiresAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "IssueReport_placeId_status_expiresAt_idx"
  ON "IssueReport"("placeId", "status", "expiresAt");
CREATE INDEX IF NOT EXISTS "IssueReport_status_createdAt_idx"
  ON "IssueReport"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "IssueReport_userId_createdAt_idx"
  ON "IssueReport"("userId", "createdAt");

DO $$ BEGIN
  ALTER TABLE "IssueReport"
    ADD CONSTRAINT "IssueReport_placeId_fkey"
    FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "IssueReport"
    ADD CONSTRAINT "IssueReport_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "IssueReport"
    ADD CONSTRAINT "IssueReport_reviewedById_fkey"
    FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
