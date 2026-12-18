# Panduan Deployment — AksesKu (Vercel + PostgreSQL)

Dokumen ini mencatat langkah deploy AksesKu ke Vercel dengan database PostgreSQL terkelola. Dokumen ini akan diperbarui kembali di Hari 8–9 setelah deploy produksi final terverifikasi.

---

## 1. Variabel Lingkungan (Environment Variables)

Atur variabel berikut di **Vercel Project Settings → Environment Variables** (untuk *Production* dan *Preview* sesuai kebutuhan). **Jangan pernah menyalin nilai rahasia ke repository atau chat.**

| Variabel | Wajib | Keterangan |
|---|---|---|
| `DATABASE_URL` | Ya | Connection string PostgreSQL untuk runtime aplikasi (gunakan pooled connection untuk serverless, mis. Neon/Supabase/Prisma Postgres pooler). |
| `DIRECT_URL` | Opsional* | Direct (non-pooled) connection string PostgreSQL jika provider memerlukannya saat menjalankan migrasi `prisma migrate deploy`. |
| `AUTH_SECRET` | Ya | Kunci acak minimal 32 byte untuk Auth.js (`openssl rand -base64 32` atau `npx auth secret`). **Wajib berbeda antara lokal dan produksi.** |
| `AUTH_URL` | Produksi | URL kanonis aplikasi produksi, mis. `https://aksesku.vercel.app` (diperlukan oleh Auth.js pada beberapa konfigurasi). |
| `SEED_ADMIN_EMAIL` | Saat seed | Email akun admin awal untuk `prisma db seed` (jangan pakai data pribadi sensitif). |
| `SEED_ADMIN_PASSWORD` | Saat seed | Password kuat untuk akun admin demo/produksi awal. |

---

## 2. Langkah Deploy Skeleton (Hari 1)

1. Push repository GitHub (branch `main`).
2. Hubungkan repository ke proyek baru di **Vercel** (Framework Preset: **Next.js**).
3. Set minimal `AUTH_SECRET` (dan `DATABASE_URL` jika database sudah siap) di Vercel Environment Variables.
4. Build command default: `npm run build` (setelah Prisma schema aktif, pastikan `postinstall` atau build command menjalankan `prisma generate && next build`).
5. Verifikasi halaman skeleton "AksesKu" dapat dibuka lewat URL Vercel tanpa error 500.

---

## 3. Migrasi & Seed Database Produksi (Hari 8–9)

Setelah database PostgreSQL produksi tersedia dan `prisma/schema.prisma` final:

1. **Jalankan migrasi produksi** (JANGAN jalankan `prisma migrate dev` atau `prisma migrate reset` di produksi):
   ```bash
   npx prisma migrate deploy
   ```
2. **Jalankan seed inti** (kategori, 4 profil, 17 kriteria, bobot profil, dan akun admin awal — idempotent):
   ```bash
   npm run db:seed
   ```
3. **Impor lokasi terverifikasi** (terpisah dari demo dummy):
   ```bash
   npx tsx scripts/import-seed-locations.ts
   ```
4. **Smoke test live:**
   - Buka `/`, cek peta + filter profil + pencarian.
   - Login sebagai kontributor → kirim checklist → pastikan status `PENDING` dan skor belum berubah.
   - Login sebagai admin → buka `/admin` → setujui kontribusi → pastikan skor di `/` dan `/places/[id]` langsung terbarui.
   - Pastikan tamu/non-admin ditolak saat mengakses `/admin`.

---

## 4. Rollback Dasar

- **Rollback kode di Vercel:** Buka *Deployments* di dashboard Vercel → pilih deployment stabil sebelumnya → klik **Promote to Production**.
- **Rollback migrasi database:** Hindari migrasi destruktif (`DROP COLUMN`/`DROP TABLE`) menjelang freeze. Jika migrasi terbaru bermasalah, buat migrasi baru yang membalikkan perubahan atau pulihkan snapshot dari provider PostgreSQL terkelola.
