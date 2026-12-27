import { jsPDF } from "jspdf";
import { CRITERIA, PROFILES } from "@/config/scoring";
import type { PlaceDetailData } from "@/server/places/detail-mapper";
import { runAccessibilitySimulation } from "./impact-simulator";

export type PdfReportInput = {
  data: PlaceDetailData;
  simulatedFixedCodes: readonly string[];
  recipientName?: string;
};

/**
 * Menghasilkan PDF Laporan Audit Aksesibilitas & Draf Surat Rekomendasi
 * untuk pengelola gedung / dinas terkait (client-side, zero-server overhead).
 */
export function generateAccessibilityReportPdf(input: PdfReportInput): void {
  const { data, simulatedFixedCodes } = input;
  const recipient =
    input.recipientName?.trim() ||
    `Pengelola ${data.place.name} / Dinas Sosial dan Pekerjaan Umum Setempat`;

  const simulation = runAccessibilitySimulation({
    itemConsensus: data.item_consensus,
    simulatedFixedCodes,
    activeProfile: data.profile,
    issuePenalty: data.score.issue_penalty,
  });

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const marginX = 16;
  const maxWidth = 178;
  let y = 18;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > 276) {
      doc.addPage();
      y = 18;
    }
  };

  // Header brand
  doc.setFillColor(14, 90, 107);
  doc.rect(0, 0, 210, 28, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("AKSESKU — LAPORAN AUDIT AKSESIBILITAS FASILITAS PUBLIK", marginX, 12);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  const dateStr = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
  doc.text(
    `Dihasilkan otomatis pada ${dateStr} | Data komunitas terverifikasi (bukan sertifikasi resmi)`,
    marginX,
    20
  );

  y = 38;
  doc.setTextColor(16, 34, 43);

  // Informasi fasilitas
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  const titleLines = doc.splitTextToSize(data.place.name, maxWidth) as string[];
  doc.text(titleLines, marginX, y);
  y += titleLines.length * 6.5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(
    `Kategori: ${data.place.category.name}   |   Koordinat: ${data.place.lat.toFixed(5)}, ${data.place.lng.toFixed(5)}`,
    marginX,
    y
  );
  y += 5.5;

  if (data.place.address) {
    const addrLines = doc.splitTextToSize(
      `Alamat: ${data.place.address}`,
      maxWidth
    ) as string[];
    doc.text(addrLines, marginX, y);
    y += addrLines.length * 5;
  }

  doc.text(
    `Kualitas data: ${data.score.contributor_count} kontributor, kelengkapan ${Math.round(
      data.score.completeness * 100
    )}% (${data.score.data_limited ? "Data terbatas" : "Memadai"})`,
    marginX,
    y
  );
  y += 8;

  // Ringkasan skor 4 profil (saat ini vs simulasi)
  ensureSpace(46);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("1. Ringkasan Skor 4 Profil dan Proyeksi Perbaikan", marginX, y);
  y += 6;

  doc.setFillColor(245, 248, 249);
  doc.rect(marginX, y, maxWidth, 8, "F");
  doc.setFontSize(9.5);
  doc.text("Profil Kebutuhan", marginX + 3, y + 5.5);
  doc.text("Skor Saat Ini", marginX + 68, y + 5.5);
  doc.text("Simulasi Perbaikan", marginX + 108, y + 5.5);
  doc.text("Kenaikan", marginX + 154, y + 5.5);
  y += 10;

  doc.setFont("helvetica", "normal");
  for (const row of simulation.profiles) {
    ensureSpace(8);
    const curStr = row.currentScore === null ? "Belum ada" : `${row.currentScore}/100`;
    const simStr =
      row.simulatedScore === null ? "Belum ada" : `${row.simulatedScore}/100`;
    const deltaStr =
      row.delta !== null && row.delta > 0 ? `+${row.delta} poin` : "—";

    doc.text(row.profileName, marginX + 3, y + 4);
    doc.text(curStr, marginX + 68, y + 4);
    doc.text(simStr, marginX + 108, y + 4);
    doc.text(deltaStr, marginX + 154, y + 4);
    doc.setDrawColor(220, 228, 232);
    doc.line(marginX, y + 6.5, marginX + maxWidth, y + 6.5);
    y += 7.5;
  }
  y += 5;

  // Kelemahan prioritas
  ensureSpace(35);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("2. Daftar Kelemahan dan Prioritas Perbaikan", marginX, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);

  const topProblems = simulation.candidates.slice(0, 6);
  if (topProblems.length === 0) {
    doc.text(
      "Seluruh kriteria checklist yang dinilai saat ini sudah memenuhi standar aksesibilitas.",
      marginX,
      y
    );
    y += 7;
  } else {
    for (const item of topProblems) {
      ensureSpace(12);
      const isCheckedSim = simulatedFixedCodes.includes(item.code);
      const line = `• [${item.code}] ${item.label} — Status: ${item.currentStatusLabel} (Estimasi dampak: +${item.estimatedGainForActiveProfile} poin${
        isCheckedSim ? " — DIPILIH DALAM SIMULASI" : ""
      })`;
      const wrapped = doc.splitTextToSize(line, maxWidth) as string[];
      doc.text(wrapped, marginX, y);
      y += wrapped.length * 4.8 + 1.5;
    }
  }
  y += 3;

  // Hambatan sementara aktif (bila ada)
  if (data.active_issues.length > 0) {
    ensureSpace(25);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("3. Laporan Hambatan Sementara yang Sedang Aktif", marginX, y);
    y += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);

    for (const issue of data.active_issues) {
      ensureSpace(14);
      const lines = doc.splitTextToSize(
        `• [${issue.severity_label}] ${issue.title}: ${issue.description}`,
        maxWidth
      ) as string[];
      doc.text(lines, marginX, y);
      y += lines.length * 4.8 + 1.5;
    }
    y += 3;
  }

  // Draf Surat Rekomendasi Advokasi
  ensureSpace(65);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  const letterSectionTitle =
    data.active_issues.length > 0
      ? "4. Draf Surat Rekomendasi Perbaikan Fasilitas Publik"
      : "3. Draf Surat Rekomendasi Perbaikan Fasilitas Publik";
  doc.text(letterSectionTitle, marginX, y);
  y += 6;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  const activeProfileName =
    PROFILES.find((p) => p.apiCode === data.profile)?.name ?? "Kursi roda";

  const selectedLabels = CRITERIA.filter((c) =>
    simulatedFixedCodes.includes(c.code)
  ).map((c) => `${c.code} (${c.label})`);

  const targetActionText =
    selectedLabels.length > 0
      ? selectedLabels.join("; ")
      : topProblems
          .slice(0, 3)
          .map((c) => `${c.code} (${c.label})`)
          .join("; ") || "pemeliharaan rutin fasilitas aksesibilitas";

  const letterParagraphs = [
    `Kepada Yth. ${recipient}`,
    `Perihal: Masukan Peningkatan Aksesibilitas di ${data.place.name}`,
    `Dengan hormat, berdasarkan pemantauan partisipatif warga melalui platform AksesKu pada ${dateStr}, skor aksesibilitas ${data.place.name} untuk profil ${activeProfileName} saat ini tercatat ${
      simulation.activeSummary.currentScore ?? "belum tersedia"
    }/100.`,
    `Untuk mewujudkan pelayanan publik yang inklusif bagi penyandang disabilitas dan lansia, kami merekomendasikan prioritas perbaikan berikut: ${targetActionText}.`,
    `Berdasarkan simulasi model AksesKu, perbaikan tersebut berpotensi meningkatkan skor aksesibilitas profil ${activeProfileName} menjadi ${
      simulation.activeSummary.simulatedScore ?? "—"
    }/100. Atas perhatian dan komitmen terhadap layanan publik yang ramah semua kalangan, kami ucapkan terima kasih.`,
  ];

  for (const para of letterParagraphs) {
    ensureSpace(14);
    const wrapped = doc.splitTextToSize(para, maxWidth) as string[];
    doc.text(wrapped, marginX, y);
    y += wrapped.length * 4.8 + 2.5;
  }

  // Footer halaman
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(90, 105, 114);
    doc.text(
      `AksesKu — Peta Aksesibilitas Fasilitas Publik | Halaman ${i} dari ${pageCount}`,
      marginX,
      288
    );
  }

  const safeSlug = data.place.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  doc.save(`laporan-aksesibilitas-${safeSlug || "fasilitas"}.pdf`);
}
