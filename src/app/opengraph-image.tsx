import { ImageResponse } from "next/og";

export const alt = "AksesKu — Peta Aksesibilitas Fasilitas Publik";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background:
            "linear-gradient(135deg, #0E5A6B 0%, #093B47 58%, #07262E 100%)",
          color: "#FFFFFF",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
          <div
            style={{
              width: "68px",
              height: "68px",
              borderRadius: "18px",
              background: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#0E5A6B",
              fontSize: "38px",
              fontWeight: 800,
            }}
          >
            A
          </div>
          <div
            style={{
              fontSize: "40px",
              fontWeight: 800,
              letterSpacing: "-0.02em",
            }}
          >
            AksesKu
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              fontSize: "62px",
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
              maxWidth: "960px",
            }}
          >
            Peta Aksesibilitas Fasilitas Publik Indonesia
          </div>
          <div
            style={{
              fontSize: "28px",
              color: "#CBE4EA",
              maxWidth: "880px",
              lineHeight: 1.35,
            }}
          >
            Skor 17 kriteria terstandar, peringatan hambatan sementara, rute
            ramah disabilitas, dan AI Scanner.
          </div>
        </div>

        <div style={{ display: "flex", gap: "16px" }}>
          {["Kursi roda", "Tunanetra", "Tuli", "Lansia"].map((label) => (
            <div
              key={label}
              style={{
                padding: "12px 24px",
                borderRadius: "999px",
                background: "rgba(255, 255, 255, 0.14)",
                border: "1.5px solid rgba(255, 255, 255, 0.28)",
                fontSize: "22px",
                fontWeight: 700,
                color: "#FFFFFF",
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size }
  );
}
