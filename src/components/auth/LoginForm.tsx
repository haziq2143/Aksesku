"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import { Button, TextField, ToastAlert } from "@/components/ui";

type LoginFormProps = {
  callbackUrl: string;
  justRegistered: boolean;
};

export function LoginForm({ callbackUrl, justRegistered }: LoginFormProps) {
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
    </div>
  );
}
