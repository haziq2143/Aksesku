import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AksesKu — Peta Aksesibilitas Fasilitas Publik",
  description:
    "Platform peta aksesibilitas fasilitas publik berbasis checklist terstandar untuk pengguna kursi roda, tunanetra, tuli, dan lansia.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full bg-[#F5F8F9] text-[#10222B]">{children}</body>
    </html>
  );
}
