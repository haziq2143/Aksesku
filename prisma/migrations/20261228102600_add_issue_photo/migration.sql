-- Add optional compressed image data URL (JPEG/PNG/WEBP) for issue report evidence.
ALTER TABLE "IssueReport" ADD COLUMN IF NOT EXISTS "photoDataUrl" TEXT;
