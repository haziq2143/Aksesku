import Link from "next/link";
import { Button, TextField } from "@/components/ui";

export default function LoginPage() {
  return (
    <div className="grid flex-1 lg:grid-cols-[0.85fr_1.15fr]">
      <aside className="hidden bg-[#17352c] px-12 py-16 text-white lg:flex lg:flex-col lg:justify-between">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-[#a9d3c1]">
            AksesKu
          </p>
          <h2 className="mt-5 max-w-md font-display text-5xl font-bold leading-[1.02] tracking-tight">
            Informasi akses yang bisa dipercaya.
          </h2>
        </div>
        <p className="max-w-sm text-sm leading-6 text-white/70">
          Masuk untuk mengisi penilaian, mengajukan lokasi, dan memantau kontribusi
          kamu.
        </p>
      </aside>
      <div className="flex items-center justify-center px-5 py-12 sm:px-8">
        <div className="w-full max-w-md">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-primary">
            Akun kontributor
          </p>
          <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-ink">
            Masuk ke AksesKu
          </h1>
          <p className="mt-3 text-base leading-7 text-ink-muted">
            Lanjutkan dari kontribusi dan penilaian kamu terakhir.
          </p>
          <form className="mt-8 space-y-5" aria-label="Form masuk">
            <TextField
              id="login-email"
              name="email"
              type="email"
              label="Email"
              autoComplete="email"
              placeholder="nama@contoh.id"
              required
            />
            <TextField
              id="login-password"
              name="password"
              type="password"
              label="Kata sandi"
              autoComplete="current-password"
              required
            />
            <Button type="submit" disabled className="w-full">
              Masuk (terhubung setelah form auth aktif)
            </Button>
          </form>
          <p className="mt-6 border-t border-line pt-5 text-sm text-ink-muted">
            Belum punya akun?{" "}
            <Link href="/register" className="font-bold text-primary underline underline-offset-4">
              Daftar sebagai kontributor
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
