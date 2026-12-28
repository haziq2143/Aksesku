import type { Metadata } from "next";
import { Atkinson_Hyperlegible, Bricolage_Grotesque } from "next/font/google";
import { getCurrentUser } from "@/server/auth";
import { SiteHeader, type HeaderUser } from "@/components/layout/SiteHeader";
import { BottomNavDock } from "@/components/layout/BottomNavDock";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { VoiceGuideProvider } from "@/components/a11y/VoiceGuideProvider";
import { GlobalVoiceControl } from "@/components/a11y/GlobalVoiceControl";
import "./globals.css";

const atkinson = Atkinson_Hyperlegible({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-atkinson",
  display: "swap",
});

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-bricolage",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://aksesku.vercel.app"
  ),
  title: {
    default: "AksesKu — Peta Aksesibilitas Fasilitas Publik",
    template: "%s | AksesKu",
  },
  description:
    "Platform peta aksesibilitas fasilitas publik berbasis checklist 17 kriteria terstandar untuk pengguna kursi roda, tunanetra, tuli, dan lansia.",
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: "AksesKu",
    title: "AksesKu — Peta Aksesibilitas Fasilitas Publik",
    description:
      "Cek skor aksesibilitas fasilitas publik, peringatan hambatan sementara, rute ramah disabilitas, dan AI Scanner sebelum berkunjung.",
  },
  twitter: {
    card: "summary_large_image",
    title: "AksesKu — Peta Aksesibilitas Fasilitas Publik",
    description:
      "Peta aksesibilitas fasilitas publik untuk kursi roda, tunanetra, tuli, dan lansia.",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let user: HeaderUser = null;
  try {
    const current = await getCurrentUser();
    if (current) {
      user = {
        id: current.id,
        name: current.name,
        role: current.role,
      };
    }
  } catch {
    user = null;
  }

  return (
    <html
      lang="id"
      className={`${atkinson.variable} ${bricolage.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-canvas text-ink">
        <VoiceGuideProvider>
          <a href="#main-content" className="skip-link">
            Lewati ke konten
          </a>
          <SiteHeader user={user} />
          <main id="main-content" tabIndex={-1} className="flex flex-1 flex-col outline-none">
            {children}
          </main>
          <SiteFooter
            isDev={process.env.NODE_ENV === "development"}
            isAdmin={user?.role === "ADMIN"}
          />
          <BottomNavDock user={user} />
          <GlobalVoiceControl />
        </VoiceGuideProvider>
      </body>
    </html>
  );
}
