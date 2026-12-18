import Link from "next/link";
import { Button, TextField } from "@/components/ui";

export default function RegisterPage() {
  return (
    <div className="grid flex-1 lg:grid-cols-[0.85fr_1.15fr]">
      <aside className="hidden bg-primary px-12 py-16 text-white lg:flex lg:flex-col lg:justify-between">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-white/70">
            Kontribusi yang berdampak
          </p>
          <h2 className="mt-5 max-w-md font-display text-5xl font-bold leading-[1.02] tracking-tight">
            Satu penilaian dapat membantu banyak orang.
          </h2>
        </div>
        <p className="max-w-sm text-sm leading-6 text-white/75">
          Penilaianmu akan diperiksa terlebih dahulu sebelum memengaruhi skor
          publik.
        </p>
      </aside>
      <div className="flex items-center justify-center px-5 py-12 sm:px-8">
        <div className="w-full max-w-md">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-primary">
            Buat akun
          </p>
          <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-ink">
            Daftar kontributor
          </h1>
          <p className="mt-3 text-base leading-7 text-ink-muted">
            Bantu masyarakat memahami kondisi aksesibilitas fasilitas publik.
          </p>
          <form className="mt-8 space-y-5" aria-label="Form daftar akun">
            <TextField
              id="register-name"
              name="name"
              label="Nama lengkap"
              autoComplete="name"
              placeholder="Nama yang tampil di riwayat kontribusi"
              required
            />
            <TextField
              id="register-email"
              name="email"
              type="email"
              label="Email"
              autoComplete="email"
              placeholder="nama@contoh.id"
              required
            />
            <TextField
              id="register-password"
              name="password"
              type="password"
              label="Kata sandi"
              helpText="Minimal 8 karakter."
              autoComplete="new-password"
              required
            />
            <Button type="submit" disabled className="w-full">
              Daftar (terhubung ke registerUser)
            </Button>
          </form>
          <p className="mt-6 border-t border-line pt-5 text-sm text-ink-muted">
            Sudah punya akun?{" "}
            <Link href="/login" className="font-bold text-primary underline underline-offset-4">
              Masuk di sini
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
