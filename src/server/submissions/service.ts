import {
  PlaceSource,
  PlaceStatus,
  Role,
  SubmissionStatus,
  type PrismaClient,
} from "@prisma/client";
import type { AnswerValue } from "@/config/scoring";
import { hashPassword } from "@/lib/password";
import {
  actionErr,
  actionOk,
  toFieldErrors,
  type ActionResult,
} from "@/server/action-result";
import type { SessionUser } from "@/server/auth-guards";
import { lockPlaceRow } from "@/server/place-lock";
import { recalculatePlace } from "@/server/score/recalculatePlace";
import {
  evaluateSubmissionAgainstAi,
  type ComputedSubmissionAiReport,
} from "@/server/ai/gemini-vision";
import {
  getPlaceProposalWindowStart,
  getSubmissionWindowStart,
  isPlaceProposalRateLimited,
  isSubmissionRateLimited,
} from "./rate-limit";
import {
  ANSWER_API_TO_PRISMA,
  proposePlaceSchema,
  registerUserSchema,
  submitChecklistSchema,
} from "./schemas";

// ============================================================================
// Repository interfaces (memungkinkan unit test bersih tanpa DB live)
// ============================================================================

export type RegisterUserRepo = {
  findUserByEmail(email: string): Promise<{ id: string } | null>;
  createContributor(data: {
    name: string;
    email: string;
    passwordHash: string;
  }): Promise<{ id: string }>;
};

export class SubmissionTargetUnavailableError extends Error {
  constructor(readonly reason: "not_found" | "not_approved") {
    super(
      reason === "not_found"
        ? "Lokasi tidak ditemukan."
        : "Lokasi tidak lagi berstatus disetujui."
    );
    this.name = "SubmissionTargetUnavailableError";
  }
}

export type SubmitChecklistRepo = {
  countRecentSubmissions(userId: string, since: Date): Promise<number>;
  findPlaceStatus(placeId: string): Promise<{ id: string; status: PlaceStatus } | null>;
  findActiveCriteriaByCodes(
    codes: string[]
  ): Promise<Array<{ id: string; code: string }>>;
  createSubmissionWithSupersede(params: {
    userId: string;
    placeId: string;
    notes: string | null;
    aiReport?: ComputedSubmissionAiReport | null;
    answers: Array<{ criterionId: string; value: AnswerValue }>;
  }): Promise<{ submissionId: string; supersededCount: number }>;
};

export type ProposePlaceRepo = {
  countRecentPlaceProposals(userId: string, since: Date): Promise<number>;
  findActiveCategoryById(categoryId: string): Promise<{ id: string } | null>;
  createPendingPlace(data: {
    name: string;
    categoryId: string;
    address: string | null;
    latitude: number;
    longitude: number;
    createdById: string;
  }): Promise<{ id: string }>;
};

export function createPrismaSubmissionRepos(db: PrismaClient): {
  registerRepo: RegisterUserRepo;
  checklistRepo: SubmitChecklistRepo;
  placeRepo: ProposePlaceRepo;
} {
  return {
    registerRepo: {
      findUserByEmail: (email) =>
        db.user.findUnique({ where: { email }, select: { id: true } }),
      createContributor: (data) =>
        db.user.create({
          data: {
            name: data.name,
            email: data.email,
            passwordHash: data.passwordHash,
            role: Role.CONTRIBUTOR,
            trustLevel: 1,
          },
          select: { id: true },
        }),
    },

    checklistRepo: {
      countRecentSubmissions: (userId, since) =>
        db.submission.count({
          where: {
            userId,
            createdAt: { gte: since },
          },
        }),
      findPlaceStatus: (placeId) =>
        db.place.findUnique({
          where: { id: placeId },
          select: { id: true, status: true },
        }),
      findActiveCriteriaByCodes: (codes) =>
        db.criterion.findMany({
          where: {
            code: { in: codes },
            isActive: true,
          },
          select: { id: true, code: true },
        }),
      createSubmissionWithSupersede: async ({
        userId,
        placeId,
        notes,
        aiReport,
        answers,
      }) => {
        // FR-09: 1 kontributor = 1 kontribusi aktif per lokasi dalam 1 transaksi Prisma.
        // Riwayat kontribusi lama tetap tersimpan sebagai SUPERSEDED (tidak dihapus).
        // Kunci baris Place menyerialkan permintaan tulis + recalculatePlace untuk
        // lokasi ini; partial unique index menjadi pengaman terakhir di PostgreSQL.
        return db.$transaction(async (tx) => {
          await lockPlaceRow(tx, placeId);

          const place = await tx.place.findUnique({
            where: { id: placeId },
            select: { status: true },
          });
          if (!place) {
            throw new SubmissionTargetUnavailableError("not_found");
          }
          if (place.status !== PlaceStatus.APPROVED) {
            throw new SubmissionTargetUnavailableError("not_approved");
          }

          const superseded = await tx.submission.updateMany({
            where: {
              userId,
              placeId,
              status: {
                in: [SubmissionStatus.PENDING, SubmissionStatus.APPROVED],
              },
            },
            data: {
              status: SubmissionStatus.SUPERSEDED,
            },
          });

          const created = await tx.submission.create({
            data: {
              userId,
              placeId,
              status: SubmissionStatus.PENDING,
              notes,
              ...(aiReport
                ? {
                    aiAuditSummary: aiReport.aiAuditSummary,
                    aiPhotoQuality: aiReport.aiPhotoQuality,
                    aiMatchScore: aiReport.aiMatchScore,
                    aiMismatchFlags: aiReport.aiMismatchFlags,
                  }
                : {}),
              answers: {
                create: answers.map((item) => ({
                  criterionId: item.criterionId,
                  value: item.value,
                })),
              },
            },
            select: { id: true },
          });

          // Submission APPROVED yang baru saja di-SUPERSEDED tidak boleh
          // tersisa di PlaceScore. Hitung ulang dalam transaksi yang sama agar
          // PlaceScore selalu = agregat submission berstatus APPROVED.
          if (superseded.count > 0) {
            await recalculatePlace(placeId, tx);
          }

          return {
            submissionId: created.id,
            supersededCount: superseded.count,
          };
        });
      },
    },

    placeRepo: {
      countRecentPlaceProposals: (userId, since) =>
        db.place.count({
          where: {
            createdById: userId,
            createdAt: { gte: since },
          },
        }),
      findActiveCategoryById: (categoryId) =>
        db.placeCategory.findFirst({
          where: {
            id: categoryId,
            isActive: true,
          },
          select: { id: true },
        }),
      createPendingPlace: (data) =>
        db.place.create({
          data: {
            name: data.name,
            categoryId: data.categoryId,
            address: data.address,
            latitude: data.latitude,
            longitude: data.longitude,
            source: PlaceSource.FIELD,
            status: PlaceStatus.PENDING,
            createdById: data.createdById,
          },
          select: { id: true },
        }),
    },
  };
}

// ============================================================================
// Service functions (100% sesuai docs/CONTRACT.md §5.2)
// ============================================================================

export async function registerUserService(
  rawInput: unknown,
  repo: RegisterUserRepo,
  hasher: (plain: string) => Promise<string> = hashPassword
): Promise<ActionResult<{ userId: string }>> {
  const parsed = registerUserSchema.safeParse(rawInput);
  if (!parsed.success) {
    return actionErr(
      "VALIDATION_ERROR",
      "Periksa kembali data pendaftaran.",
      toFieldErrors(parsed.error)
    );
  }

  const { name, email, password } = parsed.data;
  const existing = await repo.findUserByEmail(email);
  if (existing) {
    return actionErr("CONFLICT", "Email ini sudah terdaftar. Silakan masuk.", {
      email: ["Email ini sudah terdaftar."],
    });
  }

  const passwordHash = await hasher(password);
  const created = await repo.createContributor({
    name,
    email,
    passwordHash,
  });

  return actionOk(
    { userId: created.id },
    "Akun kontributor berhasil dibuat. Silakan masuk."
  );
}

export async function submitChecklistService(
  user: SessionUser | null,
  rawInput: unknown,
  repo: SubmitChecklistRepo,
  now: Date = new Date()
): Promise<
  ActionResult<{
    submissionId: string;
    status: "pending";
    supersededCount: number;
  }>
> {
  if (!user) {
    return actionErr(
      "UNAUTHORIZED",
      "Masuk terlebih dahulu untuk mengirim penilaian."
    );
  }

  const parsed = submitChecklistSchema.safeParse(rawInput);
  if (!parsed.success) {
    return actionErr(
      "VALIDATION_ERROR",
      "Periksa kembali jawaban checklist Anda.",
      toFieldErrors(parsed.error)
    );
  }

  const { placeId, answers, notes, aiAudit } = parsed.data;
  const aiReport = aiAudit
    ? evaluateSubmissionAgainstAi({
        photoQuality: aiAudit.photoQuality,
        qualityReason: aiAudit.qualityReason,
        authenticityWarning: aiAudit.authenticityWarning,
        hazard: aiAudit.hazard,
        detectedSummary: aiAudit.detectedSummary,
        aiSuggestions: aiAudit.suggestions,
        submittedAnswers: answers,
      })
    : null;

  // Rate limit per user (maks 10 submission / jam)
  const recentCount = await repo.countRecentSubmissions(
    user.id,
    getSubmissionWindowStart(now)
  );
  if (isSubmissionRateLimited(recentCount)) {
    return actionErr(
      "RATE_LIMITED",
      "Terlalu banyak pengiriman. Coba lagi dalam beberapa saat."
    );
  }

  // Tolak jika Place tidak ditemukan atau tidak berstatus APPROVED
  const place = await repo.findPlaceStatus(placeId);
  if (!place) {
    return actionErr("NOT_FOUND", "Lokasi tidak ditemukan.");
  }
  if (place.status !== PlaceStatus.APPROVED) {
    return actionErr(
      "CONFLICT",
      "Lokasi ini belum disetujui admin sehingga belum dapat dinilai."
    );
  }

  const submittedEntries = Object.entries(answers);
  const codes = submittedEntries.map(([code]) => code);
  const criteriaRows = await repo.findActiveCriteriaByCodes(codes);
  const criterionIdByCode = new Map(criteriaRows.map((c) => [c.code, c.id]));

  const missingCodes = codes.filter((code) => !criterionIdByCode.has(code));
  if (missingCodes.length > 0) {
    const fieldErrors: Record<string, string[]> = {};
    for (const code of missingCodes) {
      fieldErrors[`answers.${code}`] = [`Kriteria '${code}' tidak tersedia.`];
    }
    return actionErr(
      "VALIDATION_ERROR",
      "Terdapat kriteria checklist yang tidak dikenal.",
      fieldErrors
    );
  }

  const mappedAnswers = submittedEntries.map(([code, apiValue]) => ({
    criterionId: criterionIdByCode.get(code)!,
    value: ANSWER_API_TO_PRISMA[apiValue],
  }));

  let created: { submissionId: string; supersededCount: number };
  try {
    created = await repo.createSubmissionWithSupersede({
      userId: user.id,
      placeId: place.id,
      notes,
      aiReport,
      answers: mappedAnswers,
    });
  } catch (error) {
    if (error instanceof SubmissionTargetUnavailableError) {
      return error.reason === "not_found"
        ? actionErr("NOT_FOUND", "Lokasi tidak ditemukan.")
        : actionErr(
            "CONFLICT",
            "Lokasi ini belum disetujui admin sehingga belum dapat dinilai."
          );
    }
    throw error;
  }

  const successMessage =
    created.supersededCount > 0
      ? "Revisi penilaian terkirim. Penilaian lama sudah digantikan dan tidak dihitung dalam skor; penilaian baru akan memengaruhi skor setelah disetujui admin."
      : "Penilaian terkirim. Admin akan memeriksanya sebelum memengaruhi skor.";

  return actionOk(
    {
      submissionId: created.submissionId,
      status: "pending",
      supersededCount: created.supersededCount,
    },
    successMessage
  );
}

export async function proposePlaceService(
  user: SessionUser | null,
  rawInput: unknown,
  repo: ProposePlaceRepo,
  now: Date = new Date()
): Promise<ActionResult<{ placeId: string; status: "pending" }>> {
  if (!user) {
    return actionErr(
      "UNAUTHORIZED",
      "Masuk terlebih dahulu untuk mengajukan lokasi baru."
    );
  }

  const parsed = proposePlaceSchema.safeParse(rawInput);
  if (!parsed.success) {
    return actionErr(
      "VALIDATION_ERROR",
      "Periksa kembali data lokasi yang dikirim.",
      toFieldErrors(parsed.error)
    );
  }

  const { name, categoryId, address, lat, lng } = parsed.data;

  // Rate limit per user (maks 5 pengajuan lokasi / hari)
  const recentCount = await repo.countRecentPlaceProposals(
    user.id,
    getPlaceProposalWindowStart(now)
  );
  if (isPlaceProposalRateLimited(recentCount)) {
    return actionErr(
      "RATE_LIMITED",
      "Batas pengajuan lokasi harian tercapai. Coba lagi besok."
    );
  }

  const category = await repo.findActiveCategoryById(categoryId);
  if (!category) {
    return actionErr("VALIDATION_ERROR", "Kategori yang dipilih tidak valid.", {
      categoryId: ["Pilih kategori fasilitas yang tersedia."],
    });
  }

  // Keamanan mass-assignment: status=PENDING, source=FIELD, createdById dari session
  const created = await repo.createPendingPlace({
    name,
    categoryId: category.id,
    address,
    latitude: lat,
    longitude: lng,
    createdById: user.id,
  });

  return actionOk(
    {
      placeId: created.id,
      status: "pending",
    },
    "Pengajuan lokasi terkirim. Admin akan memeriksanya sebelum tampil di peta."
  );
}
