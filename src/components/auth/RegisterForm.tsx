"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { registerUser } from "@/actions/auth";
import { Button, TextField, ToastAlert } from "@/components/ui";

type RegisterFormProps = {
  callbackUrl: string;
};

export function RegisterForm({ callbackUrl }: RegisterFormProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      const result = await registerUser({ name, email, password });

      if (!result.ok) {
        setFormError(result.error.message);
        setFieldErrors(result.error.fieldErrors ?? {});
        return;
      }

      const nextParams = new URLSearchParams({ registered: "1" });
      if (callbackUrl && callbackUrl !== "/map") {
        nextParams.set("callbackUrl", callbackUrl);
      }
      router.push(`/login?${nextParams.toString()}`);
    } catch {
      setFormError("Terjadi gangguan koneksi. Silakan coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  const loginHref =
    callbackUrl && callbackUrl !== "/map"
      ? `/login?callbackUrl=${encodeURIComponent(callbackUrl)}`
      : "/login";

  return (
    <div className="auth-form space-y-4">
      {formError && (
        <ToastAlert
          tone="error"
          title="Pendaftaran belum berhasil"
          onClose={() => setFormError(null)}
        >
          {formError}
        </ToastAlert>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <TextField
          id="register-name"
          name="name"
          label="Nama lengkap"
          autoComplete="name"
          placeholder="Nama yang tampil di riwayat kontribusi"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={fieldErrors.name?.[0]}
          disabled={submitting}
          required
        />

        <TextField
          id="register-email"
          name="email"
          type="email"
          label="Email"
          autoComplete="email"
          placeholder="nama@contoh.id"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email?.[0]}
          disabled={submitting}
          required
        />

        <TextField
          id="register-password"
          name="password"
          type="password"
          label="Kata sandi"
          helpText="Minimal 8 karakter; maksimal 72 byte (gunakan karakter ASCII atau lebih pendek)."
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password?.[0]}
          disabled={submitting}
          required
        />

        <Button
          type="submit"
          loading={submitting}
          loadingLabel="Membuat akun..."
          className="w-full rounded-pill lg:rounded-control"
        >
          Daftar sebagai kontributor
        </Button>
      </form>

      <div className="flex flex-wrap items-center justify-center gap-x-1 border-t border-line/80 pt-3 text-center text-sm text-ink-muted lg:justify-start lg:text-left">
        <span>Sudah punya akun?</span>
        <Link
          href={loginHref}
          className="inline-flex min-h-11 items-center rounded-control px-1 font-bold text-primary underline underline-offset-2 hover:bg-primary-tint"
        >
          Masuk di sini
        </Link>
      </div>
    </div>
  );
}
