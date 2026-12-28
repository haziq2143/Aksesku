-- Add optional admin rejection / review notes on Submission, Place, and IssueReport.
ALTER TABLE "Place" ADD COLUMN IF NOT EXISTS "reviewNote" TEXT;
ALTER TABLE "Submission" ADD COLUMN IF NOT EXISTS "reviewNote" TEXT;
ALTER TABLE "IssueReport" ADD COLUMN IF NOT EXISTS "reviewNote" TEXT;
