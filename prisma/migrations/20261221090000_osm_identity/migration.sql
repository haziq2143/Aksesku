-- Identitas elemen OSM + provenance pada Place, catatan batch impor per wilayah,
-- dan indeks pencarian nama nasional (pg_trgm).

ALTER TABLE "Place"
  ADD COLUMN "osmType" TEXT,
  ADD COLUMN "osmId" TEXT,
  ADD COLUMN "osmSnapshotAt" TIMESTAMP(3),
  ADD COLUMN "provinceSlug" TEXT,
  ADD COLUMN "sourceUrl" TEXT,
  ADD COLUMN "verifiedBy" TEXT,
  ADD COLUMN "verifiedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Place_osmType_osmId_key" ON "Place"("osmType", "osmId");
CREATE INDEX "Place_status_categoryId_latitude_longitude_idx" ON "Place"("status", "categoryId", "latitude", "longitude");
CREATE INDEX "Place_status_provinceSlug_idx" ON "Place"("status", "provinceSlug");

CREATE TABLE "OsmImportBatch" (
  "id" TEXT NOT NULL,
  "regionSlug" TEXT NOT NULL,
  "regionName" TEXT NOT NULL,
  "relationId" INTEGER,
  "snapshotAt" TIMESTAMP(3),
  "fetchedAt" TIMESTAMP(3),
  "appliedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "totalElements" INTEGER NOT NULL,
  "eligibleCandidates" INTEGER NOT NULL,
  "csvRows" INTEGER NOT NULL,
  "createdCount" INTEGER NOT NULL DEFAULT 0,
  "updatedCount" INTEGER NOT NULL DEFAULT 0,
  "unchangedCount" INTEGER NOT NULL DEFAULT 0,
  "backfilledCount" INTEGER NOT NULL DEFAULT 0,
  "sourceFile" TEXT NOT NULL,
  CONSTRAINT "OsmImportBatch_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OsmImportBatch_regionSlug_snapshotAt_key" ON "OsmImportBatch"("regionSlug", "snapshotAt");
CREATE INDEX "OsmImportBatch_appliedAt_idx" ON "OsmImportBatch"("appliedAt");

-- Pencarian nama nasional (contains/ILIKE) memakai indeks trigram.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "Place_name_trgm_idx" ON "Place" USING gin ("name" gin_trgm_ops);
