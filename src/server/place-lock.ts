import type { Prisma } from "@prisma/client";

/**
 * Mengunci baris Place untuk sisa transaksi. Semua operasi yang mengubah
 * submission atau menghitung ulang PlaceScore untuk Place yang sama wajib
 * memanggil ini lebih dulu agar penulisan berjalan berurutan dan skor tidak
 * dihitung dari snapshot yang basi.
 */
export async function lockPlaceRow(
  tx: Prisma.TransactionClient,
  placeId: string
): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "Place" WHERE "id" = ${placeId} FOR UPDATE`;
}
