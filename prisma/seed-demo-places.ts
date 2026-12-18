import { PlaceSource, PlaceStatus, PrismaClient } from "@prisma/client";

/**
 * DemoPlaceSeeder terpisah dari seed inti (docs/PROMPTS.md Hari 2 BE).
 * Membuat 10 lokasi contoh FIKTIF ("Tempat Contoh 1".."Tempat Contoh 10")
 * dengan source=SEED, status=APPROVED, dan TANPA PlaceScore (tidak mengarang skor).
 * Aman dijalankan berulang kali (idempotent berdasarkan nama + source SEED).
 */

try {
  process.loadEnvFile?.();
} catch {
  // Environment variables sudah tersedia di environment
}

const prisma = new PrismaClient();

// Titik acuan contoh di sekitar Indramayu (bukan klaim fasilitas nyata)
const DEMO_PLACES = [
  {
    name: "Tempat Contoh 1",
    categorySlug: "rumah-sakit",
    address: "Jl. Contoh Akses No. 1 (Data Demonstrasi)",
    latitude: -6.3274,
    longitude: 108.3249,
  },
  {
    name: "Tempat Contoh 2",
    categorySlug: "kampus",
    address: "Jl. Contoh Akses No. 2 (Data Demonstrasi)",
    latitude: -6.3318,
    longitude: 108.3185,
  },
  {
    name: "Tempat Contoh 3",
    categorySlug: "stasiun",
    address: "Jl. Contoh Akses No. 3 (Data Demonstrasi)",
    latitude: -6.3231,
    longitude: 108.3312,
  },
  {
    name: "Tempat Contoh 4",
    categorySlug: "kantor-layanan",
    address: "Jl. Contoh Akses No. 4 (Data Demonstrasi)",
    latitude: -6.3295,
    longitude: 108.3284,
  },
  {
    name: "Tempat Contoh 5",
    categorySlug: "perpustakaan",
    address: "Jl. Contoh Akses No. 5 (Data Demonstrasi)",
    latitude: -6.3252,
    longitude: 108.3211,
  },
  {
    name: "Tempat Contoh 6",
    categorySlug: "taman",
    address: "Jl. Contoh Akses No. 6 (Data Demonstrasi)",
    latitude: -6.3341,
    longitude: 108.3267,
  },
  {
    name: "Tempat Contoh 7",
    categorySlug: "pusat-belanja",
    address: "Jl. Contoh Akses No. 7 (Data Demonstrasi)",
    latitude: -6.3214,
    longitude: 108.3238,
  },
  {
    name: "Tempat Contoh 8",
    categorySlug: "tempat-ibadah",
    address: "Jl. Contoh Akses No. 8 (Data Demonstrasi)",
    latitude: -6.3286,
    longitude: 108.3341,
  },
  {
    name: "Tempat Contoh 9",
    categorySlug: "rumah-sakit",
    address: "Jl. Contoh Akses No. 9 (Data Demonstrasi)",
    latitude: -6.3362,
    longitude: 108.3204,
  },
  {
    name: "Tempat Contoh 10",
    categorySlug: "kantor-layanan",
    address: "Jl. Contoh Akses No. 10 (Data Demonstrasi)",
    latitude: -6.3198,
    longitude: 108.3296,
  },
] as const;

export async function seedDemoPlaces(client: PrismaClient = prisma) {
  const categories = await client.placeCategory.findMany({
    select: { id: true, slug: true },
  });
  const categoryBySlug = new Map(categories.map((c) => [c.slug, c.id]));

  if (categoryBySlug.size === 0) {
    throw new Error(
      "Kategori belum tersedia. Jalankan `npm run db:seed` terlebih dahulu."
    );
  }

  let createdCount = 0;
  let updatedCount = 0;

  for (const demo of DEMO_PLACES) {
    const categoryId = categoryBySlug.get(demo.categorySlug);
    if (!categoryId) {
      throw new Error(`Kategori dengan slug '${demo.categorySlug}' tidak ada.`);
    }

    const existing = await client.place.findFirst({
      where: {
        name: demo.name,
        source: PlaceSource.SEED,
      },
      select: { id: true },
    });

    if (existing) {
      await client.place.update({
        where: { id: existing.id },
        data: {
          categoryId,
          address: demo.address,
          latitude: demo.latitude,
          longitude: demo.longitude,
          status: PlaceStatus.APPROVED,
        },
      });
      updatedCount += 1;
    } else {
      await client.place.create({
        data: {
          name: demo.name,
          categoryId,
          address: demo.address,
          latitude: demo.latitude,
          longitude: demo.longitude,
          source: PlaceSource.SEED,
          status: PlaceStatus.APPROVED,
        },
      });
      createdCount += 1;
    }
  }

  console.log(
    `✔ DemoPlaceSeeder selesai: ${createdCount} baru, ${updatedCount} diperbarui (source=SEED, status=APPROVED, tanpa skor palsu).`
  );
}

const isDirectRun = process.argv[1]?.endsWith("seed-demo-places.ts");
if (isDirectRun) {
  seedDemoPlaces(prisma)
    .catch((error) => {
      console.error("Gagal menjalankan DemoPlaceSeeder:", error);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
