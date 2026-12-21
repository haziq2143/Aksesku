import { PrismaClient, Role } from "@prisma/client";
import {
  CRITERIA,
  INITIAL_PLACE_CATEGORIES,
  PROFILES,
  getCriterionMultiplier,
} from "../src/config/scoring";
import { hashPassword } from "../src/lib/password";
import { registerUserSchema } from "../src/server/submissions/schemas";

// Muat .env lokal bila dijalankan langsung via tsx (aman di produksi/CI jika .env tidak ada)
try {
  process.loadEnvFile?.();
} catch {
  // Environment variables sudah disuntikkan oleh Prisma CLI atau platform hosting
}

const prisma = new PrismaClient();

async function seedCategories() {
  for (const cat of INITIAL_PLACE_CATEGORIES) {
    await prisma.placeCategory.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, isActive: true },
      create: { slug: cat.slug, name: cat.name, isActive: true },
    });
  }
  console.log(`✔ Seed kategori: ${INITIAL_PLACE_CATEGORIES.length} kategori`);
}

async function seedProfiles() {
  const profileMap = new Map<string, string>();

  for (const profile of PROFILES) {
    const record = await prisma.profile.upsert({
      where: { code: profile.code },
      update: { name: profile.name, sortOrder: profile.sortOrder },
      create: {
        code: profile.code,
        name: profile.name,
        sortOrder: profile.sortOrder,
      },
    });
    profileMap.set(profile.code, record.id);
  }

  console.log(`✔ Seed profil: ${PROFILES.length} profil`);
  return profileMap;
}

async function seedCriteriaAndWeights(profileMap: Map<string, string>) {
  let weightCount = 0;

  for (const item of CRITERIA) {
    const criterion = await prisma.criterion.upsert({
      where: { code: item.code },
      update: {
        categoryCode: item.categoryCode,
        categoryName: item.categoryName,
        label: item.label,
        baseWeight: item.baseWeight,
        helpText: item.helpText,
        sortOrder: item.sortOrder,
        isActive: true,
      },
      create: {
        code: item.code,
        categoryCode: item.categoryCode,
        categoryName: item.categoryName,
        label: item.label,
        baseWeight: item.baseWeight,
        helpText: item.helpText,
        sortOrder: item.sortOrder,
        isActive: true,
      },
    });

    for (const profile of PROFILES) {
      const profileId = profileMap.get(profile.code);
      if (!profileId) {
        throw new Error(`Profile ID tidak ditemukan untuk ${profile.code}`);
      }

      const multiplier = getCriterionMultiplier(
        item.code,
        item.categoryCode,
        profile.code
      );

      await prisma.criterionProfileWeight.upsert({
        where: {
          criterionId_profileId: {
            criterionId: criterion.id,
            profileId,
          },
        },
        update: { multiplier },
        create: {
          criterionId: criterion.id,
          profileId,
          multiplier,
        },
      });
      weightCount += 1;
    }
  }

  console.log(
    `✔ Seed kriteria: ${CRITERIA.length} kriteria, ${weightCount} bobot profil`
  );
}

async function seedAdminAccount() {
  const rawEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const rawPassword = process.env.SEED_ADMIN_PASSWORD?.trim();

  if (!rawEmail || !rawPassword) {
    console.log(
      "ℹ SEED_ADMIN_EMAIL atau SEED_ADMIN_PASSWORD belum diisi di .env; seed akun admin dilewati."
    );
    return;
  }

  // Samakan batas validasi dengan pendaftaran kontributor (termasuk batas
  // bcrypt 72 byte) agar kredensial seed tidak diam-diam terpotong.
  const parsed = registerUserSchema.safeParse({
    name: "Admin AksesKu",
    email: rawEmail,
    password: rawPassword,
  });
  if (!parsed.success) {
    const messages = [
      ...new Set(parsed.error.issues.map((issue) => issue.message)),
    ];
    throw new Error(
      `SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD tidak valid: ${messages.join(" ")}`
    );
  }

  const passwordHash = await hashPassword(parsed.data.password);

  await prisma.user.upsert({
    where: { email: parsed.data.email },
    update: {
      role: Role.ADMIN,
      trustLevel: 2,
      passwordHash,
    },
    create: {
      name: "Admin AksesKu",
      email: parsed.data.email,
      passwordHash,
      role: Role.ADMIN,
      trustLevel: 2,
    },
  });

  console.log("✔ Seed akun admin awal siap (kredensial tidak ditampilkan).");
}

async function main() {
  await seedCategories();
  const profileMap = await seedProfiles();
  await seedCriteriaAndWeights(profileMap);
  await seedAdminAccount();
}

main()
  .catch((error) => {
    console.error("Gagal menjalankan seed inti:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
