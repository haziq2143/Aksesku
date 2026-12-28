import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AksesKu — Peta Aksesibilitas Fasilitas Publik",
    short_name: "AksesKu",
    description:
      "Cek skor aksesibilitas fasilitas publik, laporan hambatan sementara, rute ramah disabilitas, dan AI Scanner.",
    start_url: "/map",
    display: "standalone",
    background_color: "#F5F7F8",
    theme_color: "#0E5A6B",
    lang: "id",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
