-- FR-09: paling banyak satu Submission aktif (PENDING atau APPROVED)
-- untuk setiap pasangan (userId, placeId). Riwayat REJECTED/SUPERSEDED tetap
-- tersimpan tanpa batas; indeks parsial ini menjadi pengaman terakhir bila
-- dua permintaan tulis berjalan bersamaan.
CREATE UNIQUE INDEX "Submission_userId_placeId_active_key"
ON "Submission"("userId", "placeId")
WHERE "status" IN ('PENDING', 'APPROVED');
