"use client";

import { useEffect } from "react";
import { Button, EmptyState, LinkButton } from "@/components/ui";
import { PageShell } from "@/components/layout/PageShell";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("App error boundary:", error);
  }, [error]);

  return (
    <PageShell width="reading">
      <div className="py-10">
        <EmptyState
          title="Terjadi gangguan sementara"
          description="Maaf, halaman ini gagal dimuat. Periksa koneksi internetmu atau coba muat ulang beberapa saat lagi."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Button type="button" onClick={reset}>
                Coba lagi
              </Button>
              <LinkButton href="/map" variant="secondary">
                Kembali ke peta
              </LinkButton>
            </div>
          }
        />
      </div>
    </PageShell>
  );
}
