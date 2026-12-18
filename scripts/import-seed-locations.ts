import path from "node:path";
import { PlaceSource, PlaceStatus, PrismaClient } from "@prisma/client";
import { validateSeedLocationsCsv } from "./validate-seed-locations";

/**
 * Mengimpor lokasi terverifikasi tim dari docs/seed-locations.csv ke PostgreSQL
 * sebagai Place APPROVED dengan source sesuai kolom CSV, TANPA membuat skor palsu.
 *
 * Pemakaian:
 *   npm run data:import                     (mengimpor baris nyata saja, melewati [CONTOH])
 *   npm run data:import -- --include-examples (ikut mengimpor baris [CONTOH] untuk uji lokal)
 *   npm run data:import -- --prune-demo     (hapus lokasi fiktif "Tempat Contoh" / "[CONTOH]" lama)
 */

try {
  process.loadEnvFile?.();
} catch {
  // Environment variables sudah disuntikkan
}

const prisma = new PrismaClient();

async function main() {
  const args = process.argv.slice(2);
  const includeExamples = args.includes("--include-examples");
  const pruneDemo = args.includes("--prune-demo");
  const customFile = args.find((a) => !a.startsWith("--"));
  const csvPath = path.resolve(
    process.cwd(),
    customFile ?? "docs/seed-locations.csv"
  );

  const report = validateSeedLocationsCsv(csvPath);
  for (const w of report.warnings) {
    console.warn(`⚠ ${w}`);
  }
  if (!report.ok) {
    for (const e of report.errors) {
      console.error(`✖ ${e}`);
    }
    throw new Error("Impor dibatalkan karena validasi CSV gagal.");
  }

  const targetRows = includeExamples
    ? report.rows
    : report.rows.filter((r) => !r.isExample);

  if (targetRows.length === 0) {
    console.log(
      "ℹ Tidak ada baris lokasi nyata untuk diimpor (isi docs/seed-locations.csv terlebih dahulu, atau pakai --include-examples untuk uji lokal)."
    );
    return;
  }

  const categories = await prisma.placeCategory.findMany({
    select: { id: true, slug: true },
  });
  const categoryIdBySlug = new Map(categories.map((c) => [c.slug, c.id]));

  let created = 0;
  let updated = 0;

  for (const row of targetRows) {
    const categoryId = categoryIdBySlug.get(row.category);
    if (!categoryId) {
      throw new Error(
        `Kategori '${row.category}' belum ada di database. Jalankan npm run db:seed dulu.`
      );
    }

    const existing =
      (await prisma.place.findFirst({
        where: { name: row.name },
        select: { id: true },
      })) ??
      (await prisma.place.findFirst({
        where: {
          source: row.source as PlaceSource,
          latitude: { gte: row.lat - 0.00001, lte: row.lat + 0.00001 },
          longitude: { gte: row.lng - 0.00001, lte: row.lng + 0.00001 },
        },
        select: { id: true },
      }));

    if (existing) {
      await prisma.place.update({
        where: { id: existing.id },
        data: {
          name: row.name,
          categoryId,
          address: row.address,
          latitude: row.lat,
          longitude: row.lng,
          source: row.source as PlaceSource,
          status: PlaceStatus.APPROVED,
        },
      });
      updated += 1;
    } else {
      await prisma.place.create({
        data: {
          name: row.name,
          categoryId,
          address: row.address,
          latitude: row.lat,
          longitude: row.lng,
          source: row.source as PlaceSource,
          status: PlaceStatus.APPROVED,
        },
      });
      created += 1;
    }
  }

  if (pruneDemo) {
    const deleted = await prisma.place.deleteMany({
      where: {
        source: PlaceSource.SEED,
        OR: [
          { name: { startsWith: "Tempat Contoh" } },
          { name: { contains: "[CONTOH]" } },
        ],
      },
    });
    console.log(
      `✔ Lokasi fiktif lama dibersihkan: ${deleted.count} lokasi demo dihapus.`
    );
  }

  console.log(
    `✔ Impor lokasi selesai: ${created} baru, ${updated} diperbarui (status=APPROVED, tanpa skor palsu).`
  );
}

main()
  .catch((error) => {
    console.error("Gagal mengimpor lokasi:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
