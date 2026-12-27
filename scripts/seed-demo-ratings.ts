import crypto from "node:crypto";
import {
  AnswerValue,
  PrismaClient,
  Role,
  SubmissionStatus,
} from "@prisma/client";
import { CRITERIA, PROFILES } from "../src/config/scoring";
import { hashPassword } from "../src/lib/password";
import {
  calculatePlaceScores,
  type ScoringSubmissionInput,
} from "../src/server/score/ScoreService";

/**
 * Seed penilaian dummy untuk keperluan demonstrasi lomba.
 *
 * - 70% tempat APPROVED diberi skor 4 profil (PlaceScore) hasil perhitungan nyata ScoreService.
 * - 30% tempat APPROVED dibiarkan belum dinilai (null / "?").
 * - Sekitar 6.000 tempat prioritas di kota/provinsi utama juga diberi Submission + 17
 *   SubmissionAnswer lengkap agar halaman /places/[id] menampilkan rincian A-F penuh,
 *   sambil menjaga ukuran database Neon tetap aman di bawah batas 512 MB.
 *
 * Semua kontribusi dummy ditandai notes "[DEMO_LOMBA]" dan memakai 2 akun penilai
 * demo khusus dengan password acak (tidak bisa dipakai login sembarangan).
 *
 * Jalankan:
 *   npx tsx scripts/seed-demo-ratings.ts
 *
 * Hapus seluruh data demo lomba bila kompetisi selesai:
 *   DELETE FROM "Submission" WHERE notes LIKE '[DEMO_LOMBA]%';
 *   DELETE FROM "PlaceScore" WHERE id LIKE 'dps_%';
 *   DELETE FROM "User" WHERE email IN ('demo.penilai1@aksesku.id', 'demo.penilai2@aksesku.id');
 */

try {
  process.loadEnvFile?.();
} catch {
  // Environment variables sudah tersedia di runtime
}

const prisma = new PrismaClient();

const DEMO_NOTE =
  "[DEMO_LOMBA] Penilaian simulasi untuk keperluan demonstrasi kompetisi.";
const FULL_CHECKLIST_TARGET = 6000;
const PLACE_SCORE_BATCH_PLACES = 500; // 500 * 4 = 2.000 baris PlaceScore per batch
const SUBMISSION_BATCH_PLACES = 150;
const DB_SAFETY_CEILING_BYTES = BigInt(420) * BigInt(1024) * BigInt(1024); // 420 MB ceiling for Neon 512 MB safety

const PRIORITY_PROVINCES = new Set([
  "banten",
  "dki-jakarta",
  "di-yogyakarta",
  "jawa-barat",
  "jawa-tengah",
  "jawa-timur",
  "bali",
  "sulawesi-selatan",
]);

function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function sqlLiteral(val: string | number | null): string {
  if (val === null) return "NULL";
  if (typeof val === "number") return Number.isFinite(val) ? String(val) : "NULL";
  return `'${val.replace(/'/g, "''")}'`;
}

function categoryBias(slug: string): number {
  switch (slug) {
    case "rumah-sakit":
      return 0.14;
    case "pusat-belanja":
      return 0.12;
    case "perpustakaan":
      return 0.1;
    case "stasiun":
      return 0.06;
    case "kampus":
      return 0.04;
    case "kantor-layanan":
      return 0.0;
    case "taman":
      return -0.02;
    case "tempat-ibadah":
      return -0.04;
    default:
      return 0.0;
  }
}

type Tier = "very" | "fair" | "limited" | "hard";

function pickTier(hash: number, slug: string): Tier {
  // Normalisasi 0..100 dengan sedikit bias positif untuk fasilitas modern
  const raw = (hash % 1000) / 10; // 0..99.9
  const adjusted = raw + categoryBias(slug) * 100;
  if (adjusted >= 72) return "very";
  if (adjusted >= 38) return "fair";
  if (adjusted >= 16) return "limited";
  return "hard";
}

function buildAnswersForContributor(
  placeId: string,
  tier: Tier,
  contributorIndex: number
): Array<{ criterionCode: string; value: AnswerValue }> {
  const baseProb =
    tier === "very"
      ? { yes: 0.78, partial: 0.16, no: 0.04 }
      : tier === "fair"
        ? { yes: 0.5, partial: 0.3, no: 0.15 }
        : tier === "limited"
          ? { yes: 0.25, partial: 0.32, no: 0.36 }
          : { yes: 0.09, partial: 0.19, no: 0.65 };

  // Variasikan kelengkapan per kategori agar skor 4 profil (kursi roda, tunanetra, tuli, lansia) berbeda nyata
  const catStrength: Record<string, number> = {
    A: ((fnv1a32(`${placeId}:catA`) % 30) - 15) / 100,
    B: ((fnv1a32(`${placeId}:catB`) % 30) - 15) / 100,
    C: ((fnv1a32(`${placeId}:catC`) % 30) - 15) / 100,
    D: ((fnv1a32(`${placeId}:catD`) % 34) - 17) / 100,
    E: ((fnv1a32(`${placeId}:catE`) % 28) - 14) / 100,
    F: ((fnv1a32(`${placeId}:catF`) % 28) - 14) / 100,
  };

  return CRITERIA.map((criterion) => {
    const r =
      (fnv1a32(`${placeId}:${contributorIndex}:${criterion.code}`) % 1000) /
      1000;
    const shift = catStrength[criterion.categoryCode] ?? 0;
    const yesCut = Math.max(0.05, Math.min(0.92, baseProb.yes + shift));
    const partialCut = Math.min(0.95, yesCut + baseProb.partial);
    const noCut = Math.min(0.98, partialCut + baseProb.no);

    let value: AnswerValue;
    if (r < yesCut) value = AnswerValue.YES;
    else if (r < partialCut) value = AnswerValue.PARTIAL;
    else if (r < noCut) value = AnswerValue.NO;
    else value = AnswerValue.UNKNOWN;

    return { criterionCode: criterion.code, value };
  });
}

async function getDbSizeBytes(): Promise<bigint> {
  const rows = await prisma.$queryRawUnsafe<Array<{ bytes: bigint }>>(
    `SELECT pg_database_size(current_database())::bigint AS bytes`
  );
  return BigInt(rows[0]?.bytes ?? 0);
}

async function ensureDemoContributors(): Promise<[string, string]> {
  const emails = [
    { email: "demo.penilai1@aksesku.id", name: "Demo Penilai 1" },
    { email: "demo.penilai2@aksesku.id", name: "Demo Penilai 2" },
  ] as const;

  const ids: string[] = [];
  for (const item of emails) {
    const existing = await prisma.user.findUnique({
      where: { email: item.email },
      select: { id: true },
    });
    if (existing) {
      ids.push(existing.id);
      continue;
    }
    const randomPass = crypto.randomBytes(24).toString("base64url");
    const passwordHash = await hashPassword(randomPass);
    const created = await prisma.user.create({
      data: {
        email: item.email,
        name: item.name,
        passwordHash,
        role: Role.CONTRIBUTOR,
        trustLevel: 2,
      },
      select: { id: true },
    });
    ids.push(created.id);
  }
  return [ids[0], ids[1]];
}

type PlaceRow = {
  id: string;
  categorySlug: string;
  provinceSlug: string | null;
};

async function main() {
  console.log("Memulai seed penilaian dummy 70/30 untuk demo lomba...");
  const startBytes = await getDbSizeBytes();
  console.log(
    `Ukuran database awal: ${(Number(startBytes) / 1024 / 1024).toFixed(1)} MB`
  );

  const [demoUser1Id, demoUser2Id] = await ensureDemoContributors();

  const [dbProfiles, dbCriteria] = await Promise.all([
    prisma.profile.findMany({ select: { id: true, code: true } }),
    prisma.criterion.findMany({ select: { id: true, code: true } }),
  ]);

  const profileIdByCode = new Map(dbProfiles.map((p) => [p.code, p.id]));
  const criterionIdByCode = new Map(dbCriteria.map((c) => [c.code, c.id]));

  for (const p of PROFILES) {
    if (!profileIdByCode.has(p.code)) {
      throw new Error(`Profil ${p.code} belum ada. Jalankan npm run db:seed.`);
    }
  }
  if (criterionIdByCode.size < CRITERIA.length) {
    throw new Error("Kriteria belum lengkap. Jalankan npm run db:seed.");
  }

  // Ambil daftar tempat APPROVED beserta kategori dan provinsi
  const allPlaces = await prisma.$queryRawUnsafe<PlaceRow[]>(`
    SELECT pl.id, c.slug AS "categorySlug", pl."provinceSlug"
    FROM "Place" pl
    JOIN "PlaceCategory" c ON c.id = pl."categoryId"
    WHERE pl.status = 'APPROVED'
    ORDER BY pl.id ASC
  `);

  console.log(`Total tempat APPROVED: ${allPlaces.length.toLocaleString("id-ID")}`);

  // Cek tempat yang sudah memiliki skor/kontribusi agar tidak menimpa data asli
  const existingScoredRows = await prisma.$queryRawUnsafe<Array<{ placeId: string }>>(`
    SELECT DISTINCT "placeId" FROM "PlaceScore" WHERE score IS NOT NULL
    UNION
    SELECT DISTINCT "placeId" FROM "Submission" WHERE status = 'APPROVED'
  `);
  const alreadyRatedIds = new Set(existingScoredRows.map((r) => r.placeId));

  // Bagi 70% rated / 30% unrated secara deterministik berdasarkan ID tempat
  const targetRated: PlaceRow[] = [];
  const fullChecklistCandidates: PlaceRow[] = [];
  let unratedCount = 0;

  for (const place of allPlaces) {
    const h = fnv1a32(place.id);
    const shouldRate = h % 100 < 70;
    if (!shouldRate) {
      unratedCount += 1;
      continue;
    }
    if (alreadyRatedIds.has(place.id)) {
      continue;
    }
    targetRated.push(place);
    if (
      place.provinceSlug &&
      PRIORITY_PROVINCES.has(place.provinceSlug) &&
      (place.categorySlug === "rumah-sakit" ||
        place.categorySlug === "stasiun" ||
        place.categorySlug === "perpustakaan" ||
        place.categorySlug === "pusat-belanja" ||
        place.categorySlug === "kampus" ||
        place.categorySlug === "kantor-layanan" ||
        place.categorySlug === "taman" ||
        place.categorySlug === "tempat-ibadah")
    ) {
      fullChecklistCandidates.push(place);
    }
  }

  console.log(
    `Target baru dinilai: ${targetRated.length.toLocaleString("id-ID")} | Tetap belum dinilai (~30%): ${unratedCount.toLocaleString("id-ID")} | Sudah punya skor: ${alreadyRatedIds.size.toLocaleString("id-ID")}`
  );

  // Pilih ~6.000 tempat prioritas secara merata lintas kategori & provinsi
  fullChecklistCandidates.sort((a, b) => {
    // Prioritaskan Banten & Jakarta & kategori vital lebih dulu dengan urutan hash deterministik
    const scoreA =
      (a.provinceSlug === "banten" ? 0 : a.provinceSlug === "dki-jakarta" ? 1 : a.provinceSlug === "di-yogyakarta" ? 2 : 3) * 10 +
      (a.categorySlug === "rumah-sakit" ? 0 : a.categorySlug === "stasiun" ? 1 : a.categorySlug === "perpustakaan" ? 2 : 3);
    const scoreB =
      (b.provinceSlug === "banten" ? 0 : b.provinceSlug === "dki-jakarta" ? 1 : b.provinceSlug === "di-yogyakarta" ? 2 : 3) * 10 +
      (b.categorySlug === "rumah-sakit" ? 0 : b.categorySlug === "stasiun" ? 1 : b.categorySlug === "perpustakaan" ? 2 : 3);
    if (scoreA !== scoreB) return scoreA - scoreB;
    return fnv1a32(`pick:${a.id}`) - fnv1a32(`pick:${b.id}`);
  });
  const selectedFullPlaces = fullChecklistCandidates.slice(0, FULL_CHECKLIST_TARGET);
  const fullChecklistSet = new Set(selectedFullPlaces.map((p) => p.id));

  const labelBuckets = {
    very: 0,
    fair: 0,
    limited: 0,
    hard: 0,
  };
  const nowIso = new Date().toISOString();

  // Langkah 1: Bulk insert PlaceScore untuk seluruh 70% tempat
  let scoreBatches = 0;
  for (let i = 0; i < targetRated.length; i += PLACE_SCORE_BATCH_PLACES) {
    const slice = targetRated.slice(i, i + PLACE_SCORE_BATCH_PLACES);
    const values: string[] = [];

    for (const place of slice) {
      const h = fnv1a32(`tier:${place.id}`);
      const tier = pickTier(h, place.categorySlug);
      const contributorCount = fnv1a32(`cnt:${place.id}`) % 100 < 72 ? 2 : 1;
      const submissions: ScoringSubmissionInput[] = [];

      for (let c = 0; c < contributorCount; c += 1) {
        submissions.push({
          id: `dsub_${place.id}_${c + 1}`,
          userId: c === 0 ? demoUser1Id : demoUser2Id,
          status: SubmissionStatus.APPROVED,
          createdAt: nowIso,
          userRole: Role.CONTRIBUTOR,
          userTrustLevel: 2,
          answers: buildAnswersForContributor(place.id, tier, c + 1),
        });
      }

      const computed = calculatePlaceScores(submissions);
      const wScore = computed.profiles.WHEELCHAIR.score;
      if (wScore !== null) {
        if (wScore >= 80) labelBuckets.very += 1;
        else if (wScore >= 60) labelBuckets.fair += 1;
        else if (wScore >= 40) labelBuckets.limited += 1;
        else labelBuckets.hard += 1;
      }

      for (const profile of PROFILES) {
        const profileId = profileIdByCode.get(profile.code)!;
        const pRes = computed.profiles[profile.code];
        const rowId = `dps_${place.id}_${profile.code}`;
        values.push(
          `(${sqlLiteral(rowId)}, ${sqlLiteral(place.id)}, ${sqlLiteral(profileId)}, ${sqlLiteral(pRes.score)}, ${sqlLiteral(pRes.completeness)}, ${sqlLiteral(pRes.contributorCount)}, ${sqlLiteral(nowIso)})`
        );
      }
    }

    if (values.length > 0) {
      await prisma.$executeRawUnsafe(`
        INSERT INTO "PlaceScore" ("id", "placeId", "profileId", "score", "completeness", "contributorCount", "updatedAt")
        VALUES ${values.join(",\n")}
        ON CONFLICT ("placeId", "profileId") DO NOTHING
      `);
    }

    scoreBatches += 1;
    if (scoreBatches % 25 === 0 || i + PLACE_SCORE_BATCH_PLACES >= targetRated.length) {
      const done = Math.min(targetRated.length, i + PLACE_SCORE_BATCH_PLACES);
      console.log(
        `  PlaceScore: ${done.toLocaleString("id-ID")} / ${targetRated.length.toLocaleString("id-ID")} tempat`
      );
    }
  }

  const afterScoreBytes = await getDbSizeBytes();
  console.log(
    `Ukuran database setelah PlaceScore: ${(Number(afterScoreBytes) / 1024 / 1024).toFixed(1)} MB`
  );

  // Langkah 2: Bulk insert Submission + 17 SubmissionAnswer untuk tempat prioritas
  if (afterScoreBytes >= DB_SAFETY_CEILING_BYTES) {
    console.log(
      "PERINGATAN: Ukuran DB sudah mendekati batas aman 420 MB, langkah checklist detail dilewati."
    );
  } else {
    let insertedFullPlaces = 0;
    for (let i = 0; i < selectedFullPlaces.length; i += SUBMISSION_BATCH_PLACES) {
      if (i > 0 && i % (SUBMISSION_BATCH_PLACES * 10) === 0) {
        const curBytes = await getDbSizeBytes();
        if (curBytes >= DB_SAFETY_CEILING_BYTES) {
          console.log(
            `Berhenti aman di ${(Number(curBytes) / 1024 / 1024).toFixed(1)} MB (${insertedFullPlaces} tempat checklist penuh).`
          );
          break;
        }
      }

      const slice = selectedFullPlaces.slice(i, i + SUBMISSION_BATCH_PLACES);
      const subValues: string[] = [];
      const ansValues: string[] = [];

      for (const place of slice) {
        if (!fullChecklistSet.has(place.id)) continue;
        const h = fnv1a32(`tier:${place.id}`);
        const tier = pickTier(h, place.categorySlug);
        const contributorCount = fnv1a32(`cnt:${place.id}`) % 100 < 72 ? 2 : 1;

        for (let c = 0; c < contributorCount; c += 1) {
          const subId = `dsub_${place.id}_${c + 1}`;
          const userId = c === 0 ? demoUser1Id : demoUser2Id;
          subValues.push(
            `(${sqlLiteral(subId)}, ${sqlLiteral(place.id)}, ${sqlLiteral(userId)}, 'APPROVED', ${sqlLiteral(DEMO_NOTE)}, ${sqlLiteral(nowIso)}, ${sqlLiteral(nowIso)})`
          );

          const answers = buildAnswersForContributor(place.id, tier, c + 1);
          for (const ans of answers) {
            const criterionId = criterionIdByCode.get(ans.criterionCode)!;
            const ansId = `dans_${place.id}_${c + 1}_${ans.criterionCode}`;
            ansValues.push(
              `(${sqlLiteral(ansId)}, ${sqlLiteral(subId)}, ${sqlLiteral(criterionId)}, ${sqlLiteral(ans.value)})`
            );
          }
        }
      }

      if (subValues.length > 0) {
        await prisma.$executeRawUnsafe(`
          INSERT INTO "Submission" ("id", "placeId", "userId", "status", "notes", "createdAt", "updatedAt")
          VALUES ${subValues.join(",\n")}
          ON CONFLICT DO NOTHING
        `);
      }

      if (ansValues.length > 0) {
        await prisma.$executeRawUnsafe(`
          INSERT INTO "SubmissionAnswer" ("id", "submissionId", "criterionId", "value")
          VALUES ${ansValues.join(",\n")}
          ON CONFLICT ("submissionId", "criterionId") DO NOTHING
        `);
      }

      insertedFullPlaces += slice.length;
      if (
        insertedFullPlaces % 1500 === 0 ||
        i + SUBMISSION_BATCH_PLACES >= selectedFullPlaces.length
      ) {
        console.log(
          `  Checklist 17 item: ${insertedFullPlaces.toLocaleString("id-ID")} / ${selectedFullPlaces.length.toLocaleString("id-ID")} tempat`
        );
      }
    }
  }

  const finalBytes = await getDbSizeBytes();
  console.log("Selesai! Distribusi label profil Kursi Roda (tempat baru dinilai):", labelBuckets);
  console.log(
    `Ukuran database akhir: ${(Number(finalBytes) / 1024 / 1024).toFixed(1)} MB`
  );
}

main()
  .catch((error) => {
    console.error("Gagal menjalankan seed-demo-ratings:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
