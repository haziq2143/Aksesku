import { jsPDF } from "jspdf";
import { CRITERIA, PROFILES } from "@/config/scoring";
import type { PlaceDetailData } from "@/server/places/detail-mapper";
import { runAccessibilitySimulation } from "./impact-simulator";

export type PdfReportInput = {
  data: PlaceDetailData;
  simulatedFixedCodes: readonly string[];
  recipientName?: string;
};

const ROMAN_MONTHS = [
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
] as const;

function buildLetterNumber(placeId: string, now: Date): string {
  const shortRef = placeId.replace(/[^a-zA-Z0-9]/g, "").slice(-4).toUpperCase() || "0001";
  const romanMonth = ROMAN_MONTHS[now.getMonth()] ?? "I";
  return `${shortRef}/AKSESKU-REK/${romanMonth}/${now.getFullYear()}`;
}

function drawKeyValueRow(
  doc: jsPDF,
  params: {
    label: string;
    value: string;
    labelX: number;
    colonX: number;
    valueX: number;
    valueMaxWidth: number;
    y: number;
    lineHeight?: number;
  }
): number {
  const lineHeight = params.lineHeight ?? 5.2;
  doc.setFont("times", "normal");
  doc.text(params.label, params.labelX, params.y);
  doc.text(":", params.colonX, params.y);
  const lines = doc.splitTextToSize(
    params.value,
    params.valueMaxWidth
  ) as string[];
  doc.text(lines, params.valueX, params.y);
  return params.y + Math.max(1, lines.length) * lineHeight + 1;
}

const AKSESKU_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 64 64">
  <rect x="0" y="0" width="64" height="64" rx="16" fill="#0E5A6B" />
  <path d="M32 10.5c-9.9 0-17.8 7.8-17.8 17.5 0 11.1 13.7 21.8 16.5 23.9a2.1 2.1 0 0 0 2.6 0c2.8-2.1 16.5-12.8 16.5-23.9 0-9.7-7.9-17.5-17.8-17.5Z" fill="#FFFFFF" />
  <path d="M22.2 33.8L34.6 22.8c1.1-.9 2.7-.9 3.7.1" fill="none" stroke="#0E5A6B" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round" />
  <path d="M21.8 34.2h20.4" fill="none" stroke="#0E5A6B" stroke-width="4.4" stroke-linecap="round" />
  <path d="M35.6 24.4l4.6 9.6" fill="none" stroke="#0E5A6B" stroke-width="4.2" stroke-linecap="round" />
  <circle cx="38.2" cy="21.4" r="3.6" fill="#FFB703" />
</svg>`;

let cachedLogoPngDataUrl: string | null = null;

async function loadAksesKuLogoPng(): Promise<string | null> {
  if (cachedLogoPngDataUrl) return cachedLogoPngDataUrl;
  if (typeof window === "undefined" || typeof Image === "undefined") {
    return null;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, 256, 256);
        const pngUrl = canvas.toDataURL("image/png");
        cachedLogoPngDataUrl = pngUrl;
        resolve(pngUrl);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      AKSESKU_LOGO_SVG
    )}`;
  });
}

function drawLetterhead(
  doc: jsPDF,
  marginX: number,
  contentWidth: number,
  logoPngDataUrl: string | null
): number {
  // Logo resmi AksesKu di kiri kop surat
  const logoX = marginX;
  const logoY = 13;
  if (logoPngDataUrl) {
    doc.addImage(logoPngDataUrl, "PNG", logoX, logoY, 17, 17);
  } else {
    doc.setFillColor(14, 90, 107);
    doc.roundedRect(logoX, logoY, 17, 17, 4, 4, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("times", "bold");
    doc.setFontSize(18);
    doc.text("A", logoX + 8.5, logoY + 12, { align: "center" });
  }

  // Nama lembaga / platform & alamat web
  const textCenterX = marginX + 17 + (contentWidth - 17) / 2;
  doc.setTextColor(15, 23, 32);
  doc.setFont("times", "bold");
  doc.setFontSize(17);
  doc.text("AKSESKU", textCenterX, 18.5, { align: "center" });

  doc.setFont("times", "bold");
  doc.setFontSize(10.5);
  doc.text(
    "PLATFORM PETA AKSESIBILITAS FASILITAS PUBLIK INDONESIA",
    textCenterX,
    23.5,
    { align: "center" }
  );

  doc.setFont("times", "italic");
  doc.setFontSize(9);
  doc.setTextColor(55, 65, 75);
  doc.text(
    "Laman Resmi: https://aksesku.vercel.app  |  Data Pemantauan Partisipatif Terverifikasi",
    textCenterX,
    28.5,
    { align: "center" }
  );

  // Garis ganda kop surat (format surat resmi Indonesia)
  doc.setDrawColor(20, 20, 20);
  doc.setLineWidth(0.9);
  doc.line(marginX, 33, marginX + contentWidth, 33);
  doc.setLineWidth(0.25);
  doc.line(marginX, 34.4, marginX + contentWidth, 34.4);

  doc.setTextColor(20, 20, 20);
  return 43;
}

/**
 * Menghasilkan PDF Surat Resmi Rekomendasi Peningkatan Aksesibilitas beserta
 * Lampiran Rincian Hasil Pemantauan (format surat dinas Indonesia, Times serif).
 */
export async function generateAccessibilityReportPdf(
  input: PdfReportInput
): Promise<void> {
  const { data, simulatedFixedCodes } = input;
  const now = new Date();
  const logoPngDataUrl = await loadAksesKuLogoPng();
  const recipient =
    input.recipientName?.trim() ||
    `Pengelola ${data.place.name}\nDinas Sosial dan Pekerjaan Umum Setempat`;

  const simulation = runAccessibilitySimulation({
    itemConsensus: data.item_consensus,
    simulatedFixedCodes,
    activeProfile: data.profile,
    issuePenalty: data.score.issue_penalty,
  });

  const activeProfileName =
    PROFILES.find((p) => p.apiCode === data.profile)?.name ?? "Kursi roda";

  const topProblems = simulation.candidates.slice(0, 8);
  const selectedLabels = CRITERIA.filter((c) =>
    simulatedFixedCodes.includes(c.code)
  ).map((c) => `${c.code} (${c.label})`);
  const priorityRecommendationText =
    selectedLabels.length > 0
      ? selectedLabels.join("; ")
      : topProblems
          .slice(0, 4)
          .map((c) => `${c.code} (${c.label})`)
          .join("; ") || "Pemeliharaan berkala seluruh sarana aksesibilitas yang tersedia";

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = 210;
  const marginX = 22;
  const contentWidth = pageWidth - marginX * 2; // 166 mm
  const letterNumber = buildLetterNumber(data.place.id, now);
  const dateStr = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);

  // =========================================================================
  // HALAMAN 1: SURAT RESMI REKOMENDASI (format kop surat Indonesia)
  // =========================================================================
  let y = drawLetterhead(doc, marginX, contentWidth, logoPngDataUrl);

  // Tanggal rata kanan
  doc.setFont("times", "normal");
  doc.setFontSize(11);
  doc.text(`Indonesia, ${dateStr}`, marginX + contentWidth, y, {
    align: "right",
  });
  y += 6;

  // Nomor, Lampiran, Hal (titik dua sejajar)
  const metaColonX = marginX + 24;
  const metaValueX = marginX + 28;
  const metaValueWidth = contentWidth - 28;

  y = drawKeyValueRow(doc, {
    label: "Nomor",
    value: letterNumber,
    labelX: marginX,
    colonX: metaColonX,
    valueX: metaValueX,
    valueMaxWidth: metaValueWidth,
    y,
    lineHeight: 5.2,
  });
  y = drawKeyValueRow(doc, {
    label: "Lampiran",
    value: "1 (satu) berkas rincian hasil pemantauan aksesibilitas",
    labelX: marginX,
    colonX: metaColonX,
    valueX: metaValueX,
    valueMaxWidth: metaValueWidth,
    y,
    lineHeight: 5.2,
  });
  y = drawKeyValueRow(doc, {
    label: "Hal",
    value: `Rekomendasi Peningkatan Aksesibilitas Fasilitas Publik\n${data.place.name}`,
    labelX: marginX,
    colonX: metaColonX,
    valueX: metaValueX,
    valueMaxWidth: metaValueWidth,
    y,
    lineHeight: 5.2,
  });

  y += 5;

  // Blok Kepada Yth.
  const addrLines = recipient.split(/\r?\n/).filter((l) => l.trim().length > 0);
  doc.setFont("times", "normal");
  doc.setFontSize(11);
  doc.text("Kepada", marginX + 28, y);
  y += 5.2;
  addrLines.forEach((line, idx) => {
    const prefix = idx === 0 ? "Yth. " : "";
    const wrapped = doc.splitTextToSize(
      `${prefix}${line.trim()}`,
      contentWidth - 28
    ) as string[];
    doc.text(wrapped, marginX + 28, y);
    y += wrapped.length * 5.2;
  });
  doc.text("Di", marginX + 28, y);
  y += 5.2;
  doc.text("Tempat", marginX + 28, y);
  y += 10;

  // Paragraf pembuka formal
  doc.setFont("times", "normal");
  doc.setFontSize(11);
  const openingPara =
    "Dengan hormat, kami dari Tim Pengelola Platform AksesKu dengan ini menyampaikan hasil pemantauan partisipatif warga serta rekomendasi peningkatan aksesibilitas terhadap fasilitas publik yang kami rangkum sebagai berikut:";
  const openingLines = doc.splitTextToSize(openingPara, contentWidth) as string[];
  doc.text(openingLines, marginX, y);
  y += openingLines.length * 5.5 + 4;

  // Blok rincian identitas & hasil (titik dua sejajar seperti contoh surat)
  const detailColonX = marginX + 44;
  const detailValueX = marginX + 48;
  const detailValueWidth = contentWidth - 48;

  const currentScoreText =
    simulation.activeSummary.currentScore === null
      ? "Belum tersedia (menunggu penilaian checklist)"
      : `${simulation.activeSummary.currentScore}/100 (${data.score.label})`;
  const projectedScoreText =
    simulation.activeSummary.simulatedScore === null
      ? "Belum dapat diproyeksikan"
      : `${simulation.activeSummary.simulatedScore}/100${
          simulation.activeSummary.delta && simulation.activeSummary.delta > 0
            ? ` (potensi kenaikan +${simulation.activeSummary.delta} poin)`
            : ""
        }`;

  y = drawKeyValueRow(doc, {
    label: "Nama Fasilitas",
    value: data.place.name,
    labelX: marginX,
    colonX: detailColonX,
    valueX: detailValueX,
    valueMaxWidth: detailValueWidth,
    y,
    lineHeight: 5.4,
  });
  y = drawKeyValueRow(doc, {
    label: "Kategori Fasilitas",
    value: data.place.category.name,
    labelX: marginX,
    colonX: detailColonX,
    valueX: detailValueX,
    valueMaxWidth: detailValueWidth,
    y,
    lineHeight: 5.4,
  });
  y = drawKeyValueRow(doc, {
    label: "Alamat / Lokasi",
    value: data.place.address || "Sesuai titik koordinat pada peta AksesKu",
    labelX: marginX,
    colonX: detailColonX,
    valueX: detailValueX,
    valueMaxWidth: detailValueWidth,
    y,
    lineHeight: 5.4,
  });
  y = drawKeyValueRow(doc, {
    label: "Titik Koordinat",
    value: `${data.place.lat.toFixed(5)}, ${data.place.lng.toFixed(5)}`,
    labelX: marginX,
    colonX: detailColonX,
    valueX: detailValueX,
    valueMaxWidth: detailValueWidth,
    y,
    lineHeight: 5.4,
  });
  y = drawKeyValueRow(doc, {
    label: "Profil Evaluasi",
    value: activeProfileName,
    labelX: marginX,
    colonX: detailColonX,
    valueX: detailValueX,
    valueMaxWidth: detailValueWidth,
    y,
    lineHeight: 5.4,
  });
  y = drawKeyValueRow(doc, {
    label: "Skor Saat Ini",
    value: currentScoreText,
    labelX: marginX,
    colonX: detailColonX,
    valueX: detailValueX,
    valueMaxWidth: detailValueWidth,
    y,
    lineHeight: 5.4,
  });
  y = drawKeyValueRow(doc, {
    label: "Proyeksi Perbaikan",
    value: projectedScoreText,
    labelX: marginX,
    colonX: detailColonX,
    valueX: detailValueX,
    valueMaxWidth: detailValueWidth,
    y,
    lineHeight: 5.4,
  });
  y = drawKeyValueRow(doc, {
    label: "Kualitas Data",
    value: `${data.score.contributor_count} kontributor, kelengkapan ${Math.round(
      data.score.completeness * 100
    )}% (${data.score.data_limited ? "Data terbatas" : "Data memadai"})`,
    labelX: marginX,
    colonX: detailColonX,
    valueX: detailValueX,
    valueMaxWidth: detailValueWidth,
    y,
    lineHeight: 5.4,
  });
  y = drawKeyValueRow(doc, {
    label: "Prioritas Perbaikan",
    value: `${priorityRecommendationText}.`,
    labelX: marginX,
    colonX: detailColonX,
    valueX: detailValueX,
    valueMaxWidth: detailValueWidth,
    y,
    lineHeight: 5.4,
  });

  if (data.active_issues.length > 0) {
    y = drawKeyValueRow(doc, {
      label: "Hambatan Aktif",
      value: `${data.active_issues.length} laporan hambatan sementara terverifikasi (rincian terlampir).`,
      labelX: marginX,
      colonX: detailColonX,
      valueX: detailValueX,
      valueMaxWidth: detailValueWidth,
      y,
      lineHeight: 5.4,
    });
  }

  y += 5;

  // Paragraf penutup formal
  const closingPara =
    "Demikian surat rekomendasi ini kami sampaikan sebagai bahan masukan peningkatan layanan publik yang inklusif bagi penyandang disabilitas dan lansia. Atas perhatian dan kerja sama yang baik, kami ucapkan terima kasih.";
  const closingLines = doc.splitTextToSize(closingPara, contentWidth) as string[];
  doc.text(closingLines, marginX, y);
  y += closingLines.length * 5.5 + 10;

  // Pastikan blok tanda tangan tidak terpotong ke halaman 2
  if (y + 38 > 272) {
    doc.addPage();
    y = 26;
  }

  doc.setFont("times", "normal");
  doc.setFontSize(11);
  doc.text("Hormat kami,", marginX, y);
  y += 5.5;
  doc.text("Tim Pengelola Platform AksesKu", marginX, y);

  // Tanda penerbitan elektronik (bukan tanda tangan palsu)
  y += 14;
  doc.setDrawColor(14, 90, 107);
  doc.setLineWidth(0.35);
  doc.rect(marginX, y - 9, 44, 12);
  doc.setFont("times", "italic");
  doc.setFontSize(8.5);
  doc.setTextColor(14, 90, 107);
  doc.text("Diterbitkan secara elektronik", marginX + 22, y - 4, {
    align: "center",
  });
  doc.text("AksesKu Verification System", marginX + 22, y, {
    align: "center",
  });

  y += 9;
  doc.setTextColor(20, 20, 20);
  doc.setFont("times", "bold");
  doc.setFontSize(10.5);
  doc.text("Pengelola Data Komunitas AksesKu", marginX, y);
  doc.setLineWidth(0.3);
  doc.setDrawColor(20, 20, 20);
  doc.line(marginX, y + 1, marginX + 62, y + 1);
  y += 5.5;
  doc.setFont("times", "normal");
  doc.setFontSize(9.5);
  doc.text("Inisiatif Pemetaan Aksesibilitas Publik", marginX, y);

  // =========================================================================
  // HALAMAN 2: LAMPIRAN RINCIAN SKOR, TEMUAN & HAMBATAN AKTIF
  // =========================================================================
  doc.addPage();
  y = 20;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > 272) {
      doc.addPage();
      y = 20;
    }
  };

  doc.setFont("times", "bold");
  doc.setFontSize(11);
  doc.setTextColor(20, 20, 20);
  doc.text("LAMPIRAN SURAT REKOMENDASI", marginX, y);
  y += 5;
  doc.setFont("times", "normal");
  doc.setFontSize(9.5);
  doc.text(`Nomor   : ${letterNumber}`, marginX, y);
  y += 4.5;
  doc.text(`Tanggal : ${dateStr}`, marginX, y);
  y += 4.5;
  doc.text(`Objek   : ${data.place.name}`, marginX, y);
  y += 3.5;
  doc.setDrawColor(40, 40, 40);
  doc.setLineWidth(0.4);
  doc.line(marginX, y, marginX + contentWidth, y);
  y += 8;

  // I. Tabel Ringkasan Skor 4 Profil
  doc.setFont("times", "bold");
  doc.setFontSize(11);
  doc.text("I. Ringkasan Skor 4 Profil dan Simulasi Dampak Perbaikan", marginX, y);
  y += 5;

  const col1W = 54;
  const col2W = 36;
  const col3W = 40;
  const col4W = contentWidth - col1W - col2W - col3W; // 36 mm
  const headerH = 8;

  doc.setFillColor(238, 241, 243);
  doc.setDrawColor(60, 60, 60);
  doc.setLineWidth(0.25);
  doc.rect(marginX, y, contentWidth, headerH, "FD");
  doc.line(marginX + col1W, y, marginX + col1W, y + headerH);
  doc.line(marginX + col1W + col2W, y, marginX + col1W + col2W, y + headerH);
  doc.line(
    marginX + col1W + col2W + col3W,
    y,
    marginX + col1W + col2W + col3W,
    y + headerH
  );

  doc.setFont("times", "bold");
  doc.setFontSize(9.5);
  doc.text("Profil Kebutuhan", marginX + 3, y + 5.3);
  doc.text("Skor Saat Ini", marginX + col1W + col2W / 2, y + 5.3, {
    align: "center",
  });
  doc.text("Proyeksi Perbaikan", marginX + col1W + col2W + col3W / 2, y + 5.3, {
    align: "center",
  });
  doc.text("Selisih", marginX + col1W + col2W + col3W + col4W / 2, y + 5.3, {
    align: "center",
  });
  y += headerH;

  doc.setFont("times", "normal");
  for (const row of simulation.profiles) {
    const rowH = 7.5;
    ensureSpace(rowH);
    const curStr =
      row.currentScore === null ? "Belum ada" : `${row.currentScore}/100`;
    const simStr =
      row.simulatedScore === null ? "Belum ada" : `${row.simulatedScore}/100`;
    const deltaStr =
      row.delta !== null && row.delta > 0 ? `+${row.delta} poin` : "-";

    doc.rect(marginX, y, contentWidth, rowH);
    doc.line(marginX + col1W, y, marginX + col1W, y + rowH);
    doc.line(marginX + col1W + col2W, y, marginX + col1W + col2W, y + rowH);
    doc.line(
      marginX + col1W + col2W + col3W,
      y,
      marginX + col1W + col2W + col3W,
      y + rowH
    );

    doc.text(row.profileName, marginX + 3, y + 5);
    doc.text(curStr, marginX + col1W + col2W / 2, y + 5, { align: "center" });
    doc.text(simStr, marginX + col1W + col2W + col3W / 2, y + 5, {
      align: "center",
    });
    doc.text(deltaStr, marginX + col1W + col2W + col3W + col4W / 2, y + 5, {
      align: "center",
    });
    y += rowH;
  }

  y += 9;

  // II. Tabel Kelemahan & Prioritas Perbaikan
  ensureSpace(26);
  doc.setFont("times", "bold");
  doc.setFontSize(11);
  doc.text("II. Daftar Kelemahan dan Prioritas Perbaikan", marginX, y);
  y += 5;

  if (topProblems.length === 0) {
    doc.setFont("times", "normal");
    doc.setFontSize(10);
    doc.text(
      "Seluruh kriteria checklist yang telah dinilai saat ini memenuhi standar aksesibilitas.",
      marginX,
      y + 2
    );
    y += 10;
  } else {
    const pColNo = 10;
    const pColCode = 15;
    const pColStatus = 31;
    const pColGain = 26;
    const pColLabel = contentWidth - pColNo - pColCode - pColStatus - pColGain;

    doc.setFillColor(238, 241, 243);
    doc.rect(marginX, y, contentWidth, headerH, "FD");
    doc.line(marginX + pColNo, y, marginX + pColNo, y + headerH);
    doc.line(marginX + pColNo + pColCode, y, marginX + pColNo + pColCode, y + headerH);
    doc.line(
      marginX + pColNo + pColCode + pColLabel,
      y,
      marginX + pColNo + pColCode + pColLabel,
      y + headerH
    );
    doc.line(
      marginX + pColNo + pColCode + pColLabel + pColStatus,
      y,
      marginX + pColNo + pColCode + pColLabel + pColStatus,
      y + headerH
    );

    doc.setFont("times", "bold");
    doc.setFontSize(9.2);
    doc.text("No", marginX + pColNo / 2, y + 5.3, { align: "center" });
    doc.text("Kode", marginX + pColNo + pColCode / 2, y + 5.3, {
      align: "center",
    });
    doc.text("Kriteria Aksesibilitas", marginX + pColNo + pColCode + 2.5, y + 5.3);
    doc.text(
      "Status",
      marginX + pColNo + pColCode + pColLabel + pColStatus / 2,
      y + 5.3,
      { align: "center" }
    );
    doc.text(
      "Dampak",
      marginX + pColNo + pColCode + pColLabel + pColStatus + pColGain / 2,
      y + 5.3,
      { align: "center" }
    );
    y += headerH;

    doc.setFont("times", "normal");
    doc.setFontSize(9);
    topProblems.forEach((item, idx) => {
      const isCheckedSim = simulatedFixedCodes.includes(item.code);
      const labelText = isCheckedSim ? `${item.label} (Simulasi)` : item.label;
      const wrappedLabel = doc.splitTextToSize(labelText, pColLabel - 5) as string[];
      const wrappedStatus = doc.splitTextToSize(
        item.currentStatusLabel,
        pColStatus - 3
      ) as string[];
      const maxLines = Math.max(wrappedLabel.length, wrappedStatus.length);
      const rowH = Math.max(7.5, maxLines * 4.4 + 3);
      ensureSpace(rowH);

      doc.rect(marginX, y, contentWidth, rowH);
      doc.line(marginX + pColNo, y, marginX + pColNo, y + rowH);
      doc.line(marginX + pColNo + pColCode, y, marginX + pColNo + pColCode, y + rowH);
      doc.line(
        marginX + pColNo + pColCode + pColLabel,
        y,
        marginX + pColNo + pColCode + pColLabel,
        y + rowH
      );
      doc.line(
        marginX + pColNo + pColCode + pColLabel + pColStatus,
        y,
        marginX + pColNo + pColCode + pColLabel + pColStatus,
        y + rowH
      );

      doc.text(String(idx + 1), marginX + pColNo / 2, y + 4.8, {
        align: "center",
      });
      doc.text(item.code, marginX + pColNo + pColCode / 2, y + 4.8, {
        align: "center",
      });
      doc.text(wrappedLabel, marginX + pColNo + pColCode + 2.5, y + 4.8);
      doc.text(
        wrappedStatus,
        marginX + pColNo + pColCode + pColLabel + pColStatus / 2,
        y + 4.8,
        { align: "center" }
      );
      doc.text(
        `+${item.estimatedGainForActiveProfile} poin`,
        marginX + pColNo + pColCode + pColLabel + pColStatus + pColGain / 2,
        y + 4.8,
        { align: "center" }
      );
      y += rowH;
    });
    y += 8;
  }

  // III. Laporan Hambatan Sementara yang Sedang Aktif (jika ada)
  if (data.active_issues.length > 0) {
    ensureSpace(26);
    doc.setFont("times", "bold");
    doc.setFontSize(11);
    doc.text("III. Laporan Hambatan Sementara yang Sedang Aktif", marginX, y);
    y += 5;

    const iColNo = 10;
    const iColSev = 34;
    const iColDesc = contentWidth - iColNo - iColSev;

    doc.setFillColor(238, 241, 243);
    doc.rect(marginX, y, contentWidth, headerH, "FD");
    doc.line(marginX + iColNo, y, marginX + iColNo, y + headerH);
    doc.line(marginX + iColNo + iColSev, y, marginX + iColNo + iColSev, y + headerH);

    doc.setFont("times", "bold");
    doc.setFontSize(9.2);
    doc.text("No", marginX + iColNo / 2, y + 5.3, { align: "center" });
    doc.text("Tingkat Risiko", marginX + iColNo + iColSev / 2, y + 5.3, {
      align: "center",
    });
    doc.text("Uraian Hambatan", marginX + iColNo + iColSev + 2.5, y + 5.3);
    y += headerH;

    doc.setFont("times", "normal");
    doc.setFontSize(9);
    data.active_issues.forEach((issue, idx) => {
      const wrappedDesc = doc.splitTextToSize(
        `${issue.title} - ${issue.description}`,
        iColDesc - 5
      ) as string[];
      const wrappedSev = doc.splitTextToSize(
        issue.severity_label,
        iColSev - 3
      ) as string[];
      const rowH = Math.max(
        7.5,
        Math.max(wrappedDesc.length, wrappedSev.length) * 4.4 + 3
      );
      ensureSpace(rowH);

      doc.rect(marginX, y, contentWidth, rowH);
      doc.line(marginX + iColNo, y, marginX + iColNo, y + rowH);
      doc.line(marginX + iColNo + iColSev, y, marginX + iColNo + iColSev, y + rowH);

      doc.text(String(idx + 1), marginX + iColNo / 2, y + 4.8, {
        align: "center",
      });
      doc.text(wrappedSev, marginX + iColNo + iColSev / 2, y + 4.8, {
        align: "center",
      });
      doc.text(wrappedDesc, marginX + iColNo + iColSev + 2.5, y + 4.8);
      y += rowH;
    });
    y += 8;
  }

  // Kotak catatan transparansi resmi
  ensureSpace(22);
  const disclaimerText =
    "Catatan Transparansi: Seluruh data dan skor pada dokumen ini dihimpun dari penilaian partisipatif warga menggunakan checklist 17 kriteria (A1-F2) yang telah melalui moderasi administrator platform AksesKu. Dokumen ini bertujuan sebagai bahan masukan perbaikan layanan publik dan bukan merupakan sertifikasi resmi bangunan, audit teknis konstruksi, maupun penilaian pemerintah.";
  const disclaimerLines = doc.splitTextToSize(
    disclaimerText,
    contentWidth - 8
  ) as string[];
  const boxH = disclaimerLines.length * 4.2 + 6;
  doc.setDrawColor(120, 120, 120);
  doc.setFillColor(249, 250, 251);
  doc.setLineWidth(0.25);
  doc.rect(marginX, y, contentWidth, boxH, "FD");
  doc.setFont("times", "italic");
  doc.setFontSize(8.7);
  doc.setTextColor(55, 65, 75);
  doc.text(disclaimerLines, marginX + 4, y + 5.2);

  // Footer resmi pada setiap halaman
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(160, 160, 160);
    doc.setLineWidth(0.2);
    doc.line(marginX, 281, marginX + contentWidth, 281);
    doc.setFont("times", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(80, 80, 80);
    doc.text(
      `AksesKu - Peta Aksesibilitas Fasilitas Publik (${letterNumber})`,
      marginX,
      286
    );
    doc.text(`Halaman ${i} dari ${pageCount}`, marginX + contentWidth, 286, {
      align: "right",
    });
  }

  const safeSlug = data.place.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  doc.save(`laporan-aksesibilitas-${safeSlug || "fasilitas"}.pdf`);
}
