"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import { Button, TextField, ToastAlert } from "@/components/ui";

type LoginFormProps = {
  callbackUrl: string;
  justRegistered: boolean;
  demoAdmin?: {
    email: string;
    password: string;
  } | null;
};

export function LoginForm({
  callbackUrl,
  justRegistered,
  demoAdmin = null,
}: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!email.trim() || !password) {
      setErrorMessage("Email dan kata sandi wajib diisi.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await signIn("credentials", {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
      });

      if (!result || result.error) {
        setErrorMessage(
          "Email atau kata sandi tidak cocok. Periksa kembali lalu coba lagi."
        );
        return;
      }

      router.push(callbackUrl);
      router.refresh();
    } catch {
      setErrorMessage("Gagal menghubungi server. Periksa koneksi lalu coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  const registerHref =
    callbackUrl && callbackUrl !== "/map"
      ? `/register?callbackUrl=${encodeURIComponent(callbackUrl)}`
      : "/register";

  return (
    <div className="auth-form space-y-4">
      {justRegistered && (
        <ToastAlert tone="success" title="Akun berhasil dibuat">
          Silakan masuk menggunakan email dan kata sandi yang baru kamu daftarkan.
        </ToastAlert>
      )}

      {errorMessage && (
        <ToastAlert
          tone="error"
          title="Gagal masuk"
          onClose={() => setErrorMessage(null)}
        >
          {errorMessage}
        </ToastAlert>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <TextField
          id="login-email"
          name="email"
          type="email"
          label="Email"
          autoComplete="email"
          placeholder="nama@contoh.id"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={submitting}
          required
        />

        <TextField
          id="login-password"
          name="password"
          type="password"
          label="Kata sandi"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={submitting}
          required
        />

        <Button
          type="submit"
          loading={submitting}
          loadingLabel="Memeriksa akun..."
          className="w-full rounded-pill lg:rounded-control"
        >
          Masuk
        </Button>
      </form>

      <div className="flex flex-wrap items-center justify-center gap-x-1 border-t border-line/80 pt-3 text-center text-sm text-ink-muted lg:justify-start lg:text-left">
        <span>Belum punya akun kontributor?</span>
        <Link
          href={registerHref}
          className="inline-flex min-h-11 items-center rounded-control px-1 font-bold text-primary underline underline-offset-2 hover:bg-primary-tint"
        >
          Daftar sekarang
        </Link>
      </div>

      {demoAdmin && (
        <aside
          aria-label="Akun demo juri"
          className="rounded-card border border-dashed border-primary/50 bg-primary-tint/55 p-3.5 text-left text-xs text-ink"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-bold text-primary">
                Akun demo lomba (Admin)
              </p>
              <p className="mt-1 break-all leading-relaxed text-ink">
                Email:{" "}
                <code className="rounded bg-surface px-1.5 py-0.5 font-bold text-ink">
                  {demoAdmin.email}
                </code>
              </p>
              <p className="mt-1 break-all leading-relaxed text-ink">
                Sandi:{" "}
                <code className="rounded bg-surface px-1.5 py-0.5 font-bold text-ink">
                  {demoAdmin.password}
                </code>
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEmail(demoAdmin.email);
                setPassword(demoAdmin.password);
                setErrorMessage(null);
              }}
              className="aksesku-press inline-flex min-h-11 shrink-0 items-center rounded-control border border-primary bg-surface px-3 text-xs font-bold text-primary hover:bg-primary hover:text-white"
            >
              Isi otomatis
            </button>
          </div>
          <p className="mt-2 text-xs leading-snug text-ink-muted">
            Khusus demonstrasi penilaian juri. Set <code className="font-bold">HIDE_DEMO_LOGIN=1</code> atau ganti kata sandi setelah demo selesai.
          </p>
        </aside>
      )}
    </div>
  );
}
