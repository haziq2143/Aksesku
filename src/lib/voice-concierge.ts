import { PROFILES, toDisplayScore, type ProfileApiCode } from "@/config/scoring";
import type { MapPlaceMarker } from "@/components/map/map-types";

export type VoiceConciergeAction =
  | "search"
  | "open_route"
  | "toggle_heatmap"
  | "reset"
  | "navigate"
  | "go_back"
  | "read_page"
  | "stop_speaking"
  | "toggle_voice_guide"
  | "stop_standby"
  | "scroll"
  | "set_profile"
  | "add_stop_by_name"
  | "confirm_suggestion"
  | "voice_help"
  | "dismiss"
  | "click_element"
  | "signout"
  | "page_action";

export type VoicePageActionType =
  | "contribute"
  | "simulate"
  | "export_pdf"
  | "report_issue"
  | "open_detail"
  | "add_to_route"
  | "open_google_maps"
  | "load_sample_route"
  | "add_first_stop"
  | "start_scanner"
  | "scan_now"
  | "stop_scanner"
  | "toggle_torch"
  | "switch_camera"
  | "analyze_photo"
  | "submit_form"
  | "locate_me";

export type ParsedVoiceCommand = {
  raw: string;
  action: VoiceConciergeAction;
  profile?: ProfileApiCode;
  category?: string;
  query: string;
  preferAccessible: boolean;
  targetPath?: string;
  scrollDirection?: "down" | "up" | "top";
  pageAction?: VoicePageActionType;
  summaryText: string;
};

const PROFILE_PATTERNS: Array<{ code: ProfileApiCode; regex: RegExp }> = [
  {
    code: "wheelchair",
    regex: /\b(kursi\s*roda|kursiroda|wheelchair|pengguna\s*kursi|disabilitas\s*fisik|ramp)\b/i,
  },
  {
    code: "blind",
    regex: /\b(tunanetra|tuna\s*netra|buta|netra|blind|guiding\s*block|penglihatan)\b/i,
  },
  {
    code: "deaf",
    regex: /\b(tuli|tunarungu|tuna\s*rungu|deaf|pendengaran|bahasa\s*isyarat)\b/i,
  },
  {
    code: "elderly",
    regex: /\b(lansia|orang\s*tua|manula|elderly|lanjut\s*usia|kakek|nenek)\b/i,
  },
];

const CATEGORY_PATTERNS: Array<{ slug: string; label: string; regex: RegExp }> = [
  {
    slug: "rumah-sakit",
    label: "Rumah sakit dan puskesmas",
    regex: /\b(rumah\s*sakit|rsud|rs\b|puskesmas|klinik|apotek|kesehatan)\b/i,
  },
  {
    slug: "stasiun",
    label: "Stasiun, terminal, dan halte",
    regex: /\b(stasiun|terminal|halte|pelabuhan|bandara|transportasi)\b/i,
  },
  {
    slug: "kampus",
    label: "Kampus dan sekolah",
    regex: /\b(kampus|universitas|sekolah|politeknik|stie|stikom|sdn|sma|smp|kuliah)\b/i,
  },
  {
    slug: "kantor-layanan",
    label: "Kantor layanan publik",
    regex: /\b(kantor|polres|polsek|kecamatan|kelurahan|dinas|pemda|bank|pos\s*lalu\s*lintas)\b/i,
  },
  {
    slug: "perpustakaan",
    label: "Perpustakaan dan ruang baca",
    regex: /\b(perpustakaan|taman\s*baca|ruang\s*baca|perpus)\b/i,
  },
  {
    slug: "taman",
    label: "Taman dan ruang terbuka",
    regex: /\b(taman|alun[\s-]*alun|lapangan|ruang\s*terbuka|park)\b/i,
  },
  {
    slug: "pusat-belanja",
    label: "Pasar dan pusat perbelanjaan",
    regex: /\b(pasar|mal|mall|ramayana|plaza|belanja|supermarket|kafe|cafe|restoran|minimarket)\b/i,
  },
  {
    slug: "tempat-ibadah",
    label: "Tempat ibadah",
    regex: /\b(masjid|mushola|gereja|pura|vihara|ibadah)\b/i,
  },
];

const ACCESSIBLE_PREF_REGEX =
  /\b(ramah|aksesibel|terbaik|tertinggi|aman|toilet\s*aksesibel|ada\s*toilet|ada\s*ramp|ada\s*lift)\b/i;

const FILLER_PHRASES = [
  /\b(tolong|coba|mohon|bisa|carikan|cariin|cari|tampilkan|tunjukkan|lihat|cek|temukan|tambahkan|tambahin|tambah|masukkan|masukin|pilih|tujuan)\b/gi,
  /\b(rute|jalur|jalan|menuju|arah|arahkan|ke|dari|sampai|hingga|dong|yah|ya|saja|aja)\b/gi,
  /\b(fasilitas\s*publik|tempat|lokasi|fasilitas|terdekat|dekat\s*sini|yang|punya|memiliki|dengan|untuk|buat|bagi|area|wilayah|kota|kabupaten|di)\b/gi,
  /\b(toilet\s*aksesibel|toilet\s*disabilitas|toilet|aksesibel|ramah\s*disabilitas|ramah|aman|terbaik|tertinggi|paling|ada\s*ramp|ada\s*lift)\b/gi,
  /\b(kursi\s*roda|kursiroda|tunanetra|tuna\s*netra|tunarungu|tuna\s*rungu|tuli|lansia|manula|orang\s*tua|lanjut\s*usia|disabilitas|fisik)\b/gi,
  /\b(rumah\s*sakit|puskesmas|klinik|stasiun|terminal|halte|kampus|sekolah|universitas|kantor\s*layanan|kantor|perpustakaan|taman\s*baca|taman|pasar|pusat\s*belanja|mal|mall|kafe|cafe|restoran|tempat\s*ibadah|masjid|gereja)\b/gi,
];

const WAKE_WORD_REGEX =
  /\b(?:halo|hallo|hello|hai|hey|hei|oke|ok|okay)\s+(?:akses\s*ku|aksesku|akses\s*ke|ekses\s*ku|eksesku|aksi\s*ku|aksiku|akses)\b[,\s.:!?-]*(.*)$/i;

/**
 * Mendeteksi kata panggil ("Halo AksesKu" / "Oke AksesKu" / "Hai AksesKu")
 * pada transkrip suara mode siaga terus-menerus.
 */
export function extractWakeWordCommand(rawTranscript: string): {
  matched: boolean;
  commandText: string;
} {
  const cleaned = rawTranscript.trim();
  const match = WAKE_WORD_REGEX.exec(cleaned);
  if (!match) {
    return { matched: false, commandText: "" };
  }
  return {
    matched: true,
    commandText: (match[1] ?? "").trim(),
  };
}

const INTERRUPT_PHRASE_REGEX =
  /\b(diam|stop|berhenti|tunggu|bentar|sebentar|halo\s*akses\s*ku|oke\s*akses\s*ku|hai\s*akses\s*ku)\b/i;

/**
 * Membedakan apakah transkrip yang tertangkap mikrofon saat web sedang berbicara
 * kemungkinan besar adalah gema suara speaker sendiri (TTS echo) atau interupsi
 * nyata dari pengguna (barge-in).
 */
export function isLikelyTtsEcho(
  transcript: string,
  lastSpokenText: string
): boolean {
  const cleanTranscript = transcript
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleanTranscript) return true;

  const cleanSpoken = lastSpokenText
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleanSpoken) return false;

  const spokenWords = new Set(
    cleanSpoken.split(" ").filter((w) => w.length >= 2)
  );
  const transcriptWords = cleanTranscript
    .split(" ")
    .filter((w) => w.length >= 2);
  if (transcriptWords.length === 0) return true;

  const matchedCount = transcriptWords.filter((w) => spokenWords.has(w)).length;
  const overlapRatio = matchedCount / transcriptWords.length;

  // Perintah interupsi eksplisit / kata panggil langsung memotong TTS
  // kecuali jika kalimat panjang tersebut hampir identik dengan teks TTS sendiri
  if (INTERRUPT_PHRASE_REGEX.test(cleanTranscript)) {
    return transcriptWords.length >= 4 && overlapRatio >= 0.8;
  }

  // Jika >= 65% kata sama persis dengan kalimat yang sedang dibacakan web -> gema speaker
  return overlapRatio >= 0.65;
}

/**
 * Mem-parsing kalimat suara Bahasa Indonesia menjadi filter peta AksesKu
 * secara deterministik (tanpa memerlukan LLM/biaya API).
 */
export function parseVoiceConciergeCommand(
  rawTranscript: string
): ParsedVoiceCommand {
  const raw = rawTranscript.trim();
  const normalized = raw.replace(/[.,?!;:"']/g, " ").replace(/\s+/g, " ").trim();

  if (
    /^(ya|iya|iyah|benar|betul|boleh|oke|ok|lanjut|ya\s*benar|betul\s*sekali|yang\s*itu)$/i.test(
      normalized
    )
  ) {
    return {
      raw,
      action: "confirm_suggestion",
      query: "",
      preferAccessible: false,
      summaryText: "Mengonfirmasi saran fasilitas.",
    };
  }

  if (/\b(bantuan\s*suara|daftar\s*perintah|bisa\s*ngomong\s*apa|cara\s*pakai\s*suara|^bantuan$)\b/i.test(normalized)) {
    return {
      raw,
      action: "voice_help",
      query: "",
      preferAccessible: false,
      summaryText:
        "Anda dapat mengucapkan: Buka peta, Cari rumah sakit di Cilegon, Buka rincian, Tambah ke rencana rute, Buka scanner, atau Bacakan halaman ini.",
    };
  }

  if (/^(tutup|tutup\s*panel|tutup\s*jendela|batal|selesai)$/i.test(normalized)) {
    return {
      raw,
      action: "dismiss",
      query: "",
      preferAccessible: false,
      summaryText: "Menutup panel yang sedang terbuka.",
    };
  }

  if (/\b(lokasi\s*saya|posisi\s*saya|aktifkan\s*gps|cari\s*dekat\s*sini|di\s*mana\s*saya)\b/i.test(normalized)) {
    return {
      raw,
      action: "page_action",
      pageAction: "locate_me",
      query: "",
      preferAccessible: false,
      summaryText: "Mengarahkan peta ke lokasi GPS Anda saat ini.",
    };
  }

  if (/\b(matikan|hentikan|nonaktifkan)\s*(mode\s*)?(siaga|mikrofon|mic|halo\s*akses\s*ku)\b/i.test(normalized)) {
    return {
      raw,
      action: "stop_standby",
      query: "",
      preferAccessible: false,
      summaryText: "Mode siaga Halo AksesKu dimatikan.",
    };
  }

  if (/\b(diam|berhenti\s*bicara|stop\s*suara|hentikan\s*suara|senyap)\b/i.test(normalized)) {
    return {
      raw,
      action: "stop_speaking",
      query: "",
      preferAccessible: false,
      summaryText: "Menghentikan pembacaan suara.",
    };
  }

  if (/\b(nyalakan|matikan|aktifkan|nonaktifkan|toggle)\s+(mode\s*suara|panduan\s*suara|suara)\b/i.test(normalized)) {
    return {
      raw,
      action: "toggle_voice_guide",
      query: "",
      preferAccessible: false,
      summaryText: "Mengubah status Mode Suara AksesKu.",
    };
  }

  if (/\b(bacakan|baca)\s*(halaman|ringkasan|rincian|isi|ini)\b/i.test(normalized)) {
    return {
      raw,
      action: "read_page",
      query: "",
      preferAccessible: false,
      summaryText: "Membacakan ringkasan halaman saat ini.",
    };
  }

  if (/\b(kembali|halaman\s*sebelumnya|balik(?!\s*(?:ke\s*)?kamera))\b/i.test(normalized)) {
    return {
      raw,
      action: "go_back",
      query: "",
      preferAccessible: false,
      summaryText: "Kembali ke halaman sebelumnya.",
    };
  }

  if (/\b(gulir|scroll|geser)\s*(ke\s*)?(paling\s*atas|atas)\b/i.test(normalized) || /\bke\s*atas\b/i.test(normalized)) {
    const isTop = /\bpaling\s*atas\b/i.test(normalized);
    return {
      raw,
      action: "scroll",
      scrollDirection: isTop ? "top" : "up",
      query: "",
      preferAccessible: false,
      summaryText: isTop ? "Menggulir ke paling atas." : "Menggulir halaman ke atas.",
    };
  }

  if (/\b(gulir|scroll|geser)\s*(ke\s*)?bawah\b/i.test(normalized) || /\bke\s*bawah\b/i.test(normalized)) {
    return {
      raw,
      action: "scroll",
      scrollDirection: "down",
      query: "",
      preferAccessible: false,
      summaryText: "Menggulir halaman ke bawah.",
    };
  }

  if (
    /\b(tambah(?:kan)?\s*(?:hasil\s*|pilihan\s*)?(?:yang\s*)?pertama|pilih\s*(?:hasil\s*)?(?:yang\s*)?pertama|masukkan\s*(?:yang\s*)?pertama)\b/i.test(
      normalized
    )
  ) {
    return {
      raw,
      action: "page_action",
      pageAction: "add_first_stop",
      query: "",
      preferAccessible: false,
      summaryText: "Menambahkan hasil pencarian pertama ke rencana rute.",
    };
  }

  // Aksi spesifik tempat & rute (harus diperiksa sebelum open_route/navigate/search)
  const addNamedStopMatch =
    /^(?:tolong\s+|coba\s+)?(?:tambahkan|tambah|masukkan)\s+(?:tujuan\s+)?(.+?)\s+(?:ke\s+(?:rencana\s*)?rute|ke\s+daftar\s*rute)$/i.exec(
      normalized
    ) ??
    /^(?:tolong\s+|coba\s+)?(?:tambahkan|tambah)\s+tujuan\s+(.+)$/i.exec(
      normalized
    );

  if (addNamedStopMatch) {
    const candidateName = (addNamedStopMatch[1] ?? "")
      .replace(/\b(tempat\s*ini|lokasi\s*ini|fasilitas\s*ini|ini)\b/gi, "")
      .trim();
    if (candidateName.length >= 2) {
      return {
        raw,
        action: "add_stop_by_name",
        query: candidateName.slice(0, 80),
        preferAccessible: false,
        summaryText: `Menambahkan "${candidateName}" ke rencana rute.`,
      };
    }
  }

  if (
    /\b(tambah(?:kan)?\s+(?:tempat\s+ini\s+|lokasi\s+ini\s+)?ke\s*(?:rencana\s*)?rute|masukkan\s+(?:tempat\s+ini\s+|lokasi\s+ini\s+)?ke\s*(?:rencana\s*)?rute|rute\s+dari\s+sini)\b/i.test(
      normalized
    )
  ) {
    return {
      raw,
      action: "page_action",
      pageAction: "add_to_route",
      query: "",
      preferAccessible: false,
      summaryText: "Menambahkan tempat ini ke rencana rute.",
    };
  }

  if (
    /\b(buka\s*(?:rincian|detail)|lihat\s*(?:rincian|detail)|rincian\s*(?:tempat|lengkap|fasilitas)|masuk\s*ke\s*(?:rincian|detail|tempat)|buka\s*tempat\s*(?:ini|pertama|teratas))\b/i.test(
      normalized
    )
  ) {
    return {
      raw,
      action: "page_action",
      pageAction: "open_detail",
      query: "",
      preferAccessible: false,
      summaryText: "Membuka rincian lengkap fasilitas.",
    };
  }

  if (
    /\b(buka\s*(?:arah\s*)?(?:di\s*)?google\s*maps|petunjuk\s*arah|arahkan\s*ke\s*sini|navigasi\s*ke\s*sini|mulai\s*navigasi)\b/i.test(
      normalized
    )
  ) {
    return {
      raw,
      action: "page_action",
      pageAction: "open_google_maps",
      query: "",
      preferAccessible: false,
      summaryText: "Membuka petunjuk arah di Google Maps.",
    };
  }

  if (
    /\b(muat\s*contoh\s*rute|contoh\s*rute|pakai\s*contoh\s*rute)\b/i.test(
      normalized
    )
  ) {
    return {
      raw,
      action: "page_action",
      pageAction: "load_sample_route",
      query: "",
      preferAccessible: false,
      summaryText: "Memuat contoh rute aksesibilitas.",
    };
  }

  if (/\b(mulai\s*(?:pindai|scan)|nyala(?:kan|in)\s*kamera|hidup(?:kan|in)\s*kamera|aktif(?:kan|in)\s*kamera|buka\s*kamera)\b/i.test(normalized)) {
    return {
      raw,
      action: "page_action",
      pageAction: "start_scanner",
      query: "",
      preferAccessible: false,
      summaryText: "Menyalakan kamera pemindai AR.",
    };
  }

  if (/\b(pindai\s*sekarang|scan\s*sekarang|analisis\s*sekarang|cek\s*(?:depan|sekarang)|lihat\s*depan)\b/i.test(normalized)) {
    return {
      raw,
      action: "page_action",
      pageAction: "scan_now",
      query: "",
      preferAccessible: false,
      summaryText: "Memindai gambar dengan AI sekarang.",
    };
  }

  if (/\b(hentikan\s*kamera|mati(?:kan|in)\s*kamera|stop\s*kamera|berhenti\s*(?:pindai|scan)|tutup\s*kamera)\b/i.test(normalized)) {
    return {
      raw,
      action: "page_action",
      pageAction: "stop_scanner",
      query: "",
      preferAccessible: false,
      summaryText: "Menghentikan kamera pemindai AR.",
    };
  }

  if (/\b(nyala(?:kan|in)\s*senter|hidup(?:kan|in)\s*senter|aktif(?:kan|in)\s*senter|mati(?:kan|in)\s*senter|senter|lampu\s*kamera|flash)\b/i.test(normalized)) {
    return {
      raw,
      action: "page_action",
      pageAction: "toggle_torch",
      query: "",
      preferAccessible: false,
      summaryText: "Mengubah status senter kamera.",
    };
  }

  if (/\b(balik\s*kamera|ganti\s*kamera|pakai\s*kamera\s*(?:depan|belakang)|kamera\s*(?:depan|belakang))\b/i.test(normalized)) {
    return {
      raw,
      action: "page_action",
      pageAction: "switch_camera",
      query: "",
      preferAccessible: false,
      summaryText: "Membalik kamera depan atau belakang.",
    };
  }

  // Universal Voice Clicker: "klik [nama tombol/tab/tautan]", "tekan ...", "pencet ..."
  const clickMatch =
    /^(?:tolong\s+|coba\s+)?(?:klik|tekan|pencet|pilih\s+tombol|buka\s+tab)\s+(.+)$/i.exec(
      normalized
    );
  if (clickMatch) {
    const targetLabel = (clickMatch[1] ?? "").trim();
    if (targetLabel.length >= 2) {
      return {
        raw,
        action: "click_element",
        query: targetLabel.slice(0, 80),
        preferAccessible: false,
        summaryText: `Menekan tombol "${targetLabel}".`,
      };
    }
  }

  if (/\b(analisis\s*(?:otomatis|foto)|cek\s*foto\s*ai)\b/i.test(normalized)) {
    return {
      raw,
      action: "page_action",
      pageAction: "analyze_photo",
      query: "",
      preferAccessible: false,
      summaryText: "Menjalankan analisis foto otomatis dengan AI.",
    };
  }

  if (/\b(kirim\s*(?:formulir|form|penilaian|laporan|lokasi|sekarang)|simpan\s*(?:formulir|penilaian|data))\b/i.test(normalized)) {
    return {
      raw,
      action: "page_action",
      pageAction: "submit_form",
      query: "",
      preferAccessible: false,
      summaryText: "Mengirim formulir pada halaman ini.",
    };
  }

  // Aksi langsung pada halaman detail fasilitas
  if (/\b(tambah\s*penilaian|isi\s*checklist|nilai\s*tempat|mulai\s*nilai)\b/i.test(normalized)) {
    return {
      raw,
      action: "page_action",
      pageAction: "contribute",
      query: "",
      preferAccessible: false,
      summaryText: "Membuka formulir penilaian checklist.",
    };
  }

  if (/\b(simulasikan\s*perbaikan|buka\s*simulator|simulasi\s*dampak)\b/i.test(normalized)) {
    return {
      raw,
      action: "page_action",
      pageAction: "simulate",
      query: "",
      preferAccessible: false,
      summaryText: "Membuka simulator dampak perbaikan.",
    };
  }

  if (/\b(unduh\s*pdf|buat\s*laporan\s*pdf|generate\s*laporan|cetak\s*pdf|laporan\s*aksesibilitas)\b/i.test(normalized)) {
    return {
      raw,
      action: "page_action",
      pageAction: "export_pdf",
      query: "",
      preferAccessible: false,
      summaryText: "Membuat dan mengunduh laporan aksesibilitas PDF.",
    };
  }

  if (/\b(laporkan\s*hambatan|lapor\s*kerusakan|lapor\s*rusak|hambatan\s*sementara)\b/i.test(normalized)) {
    return {
      raw,
      action: "page_action",
      pageAction: "report_issue",
      query: "",
      preferAccessible: false,
      summaryText: "Membuka formulir laporan hambatan sementara.",
    };
  }

  // Ganti profil aksesibilitas langsung tanpa menghapus pencarian
  if (
    /\b(ganti|ubah|pilih|aktifkan|pakai|mode)\s*(?:ke\s*)?(?:profil\s*)?(kursi\s*roda|kursiroda|wheelchair|tunanetra|tuna\s*netra|buta|netra|blind|tuli|tunarungu|tuna\s*rungu|deaf|lansia|orang\s*tua|manula|elderly)\b/i.test(
      normalized
    ) ||
    /^profil\s+(kursi\s*roda|kursiroda|tunanetra|tuna\s*netra|tuli|tunarungu|lansia)\b/i.test(
      normalized
    )
  ) {
    let matchedProfile: ProfileApiCode | undefined;
    for (const p of PROFILE_PATTERNS) {
      if (p.regex.test(normalized)) {
        matchedProfile = p.code;
        break;
      }
    }
    if (matchedProfile) {
      const profName =
        PROFILES.find((p) => p.apiCode === matchedProfile)?.name ??
        matchedProfile;
      return {
        raw,
        action: "set_profile",
        profile: matchedProfile,
        query: "",
        preferAccessible: false,
        summaryText: `Mengubah profil aktif ke ${profName}.`,
      };
    }
  }

  if (/\b(reset|hapus\s*filter|bersihkan\s*pencarian|tampilkan\s*semua|kosongkan\s*rute|hapus\s*semua\s*tujuan|bersihkan\s*rute)\b/i.test(normalized)) {
    return {
      raw,
      action: "reset",
      query: "",
      preferAccessible: false,
      summaryText: "Menghapus semua filter dan menampilkan seluruh peta.",
    };
  }

  if (/\b(rencana\s*rute|buka\s*rute|rute\s*kunjungan|multi\s*stop)\b/i.test(normalized)) {
    return {
      raw,
      action: "open_route",
      query: "",
      preferAccessible: false,
      summaryText: "Membuka halaman rencana rute.",
    };
  }

  if (/\b(zona\s*rawan|area\s*tanpa\s*data|zona\s*merah|blind\s*spot|heatmap|heat\s*map|peta\s*panas)\b/i.test(normalized)) {
    return {
      raw,
      action: "toggle_heatmap",
      query: "",
      preferAccessible: false,
      summaryText: "Mengalihkan lapisan zona rawan dan area tanpa data di peta.",
    };
  }

  if (/\b(keluar\s*akun|logout|sign\s*out)\b/i.test(normalized)) {
    return {
      raw,
      action: "signout",
      query: "",
      preferAccessible: false,
      summaryText: "Mengeluarkan akun dari AksesKu.",
    };
  }

  // Navigasi halaman global
  const navTargets: Array<{ regex: RegExp; path: string; label: string }> = [
    { regex: /\b(buka(?:in)?\s*beranda|halaman\s*utama|ke\s*beranda|pindah\s*ke\s*beranda|home)\b/i, path: "/", label: "Beranda" },
    { regex: /\b(buka(?:in)?\s*peta|lihat\s*peta|ke\s*peta|pindah\s*ke\s*peta)\b/i, path: "/map", label: "halaman peta aksesibilitas" },
    { regex: /\b(mode\s*menyeberang|ganti\s*(?:ke\s*)?mode\s*menyeberang|bantu\s*menyeberang|crosswalk)\b/i, path: "/scanner?mode=crosswalk", label: "mode menyeberang pemindai AR" },
    { regex: /\b(buka(?:in)?\s*scanner|pindah\s*ke\s*scanner|pindai\s*hambatan|mode\s*hambatan|kamera\s*ar|ar\s*scanner|scanner)\b/i, path: "/scanner", label: "pemindai AR" },
    { regex: /\b(tambah(?:kan|in)?\s*lokasi|ajukan\s*lokasi|lokasi\s*baru)\b/i, path: "/places/new", label: "formulir tambah lokasi" },
    { regex: /\b(kontribusi\s*saya|riwayat\s*saya|penilaian\s*saya)\b/i, path: "/me/submissions", label: "halaman kontribusi saya" },
    { regex: /\b(buka\s*moderasi|halaman\s*admin|panel\s*admin|moderasi)\b/i, path: "/admin", label: "halaman moderasi" },
    { regex: /\b(halaman\s*masuk|buka\s*login|masuk\s*akun|login)\b/i, path: "/login", label: "halaman masuk" },
    { regex: /\b(halaman\s*daftar|daftar\s*akun|registrasi|register)\b/i, path: "/register", label: "halaman pendaftaran" },
  ];

  for (const nav of navTargets) {
    if (nav.regex.test(normalized)) {
      return {
        raw,
        action: "navigate",
        targetPath: nav.path,
        query: "",
        preferAccessible: false,
        summaryText: `Membuka ${nav.label}.`,
      };
    }
  }

  let profile: ProfileApiCode | undefined;
  for (const p of PROFILE_PATTERNS) {
    if (p.regex.test(normalized)) {
      profile = p.code;
      break;
    }
  }

  let category: string | undefined;
  let categoryLabel: string | undefined;
  for (const c of CATEGORY_PATTERNS) {
    if (c.regex.test(normalized)) {
      category = c.slug;
      categoryLabel = c.label;
      break;
    }
  }

  const preferAccessible = ACCESSIBLE_PREF_REGEX.test(normalized);

  // Ekstrak kata kunci lokasi (mis. "Cilegon", "Kurnia", "Seruni") setelah membuang frasa pengisi
  let remainder = normalized;
  for (const pattern of FILLER_PHRASES) {
    remainder = remainder.replace(pattern, " ");
  }
  const query = remainder.replace(/\s+/g, " ").trim().slice(0, 80);

  const parts: string[] = [];
  if (categoryLabel) parts.push(categoryLabel);
  if (query) parts.push(`kata kunci "${query}"`);
  if (profile) {
    const profName = PROFILES.find((p) => p.apiCode === profile)?.name ?? profile;
    parts.push(`profil ${profName}`);
  }
  if (preferAccessible) {
    parts.push("prioritas skor aksesibel");
  }

  return {
    raw,
    action: "search",
    profile,
    category,
    query,
    preferAccessible,
    summaryText:
      parts.length > 0
        ? `Mencari ${parts.join(", ")}.`
        : `Mencari "${normalized}".`,
  };
}

export function pickBestVoicePlace(
  places: readonly MapPlaceMarker[],
  preferAccessible: boolean
): MapPlaceMarker | null {
  if (places.length === 0) return null;
  if (!preferAccessible) {
    const ratedFirst = places.find((p) => p.score !== null);
    return ratedFirst ?? places[0];
  }

  return [...places].sort((a, b) => {
    const sa = a.score ?? -1;
    const sb = b.score ?? -1;
    if (sb !== sa) return sb - sa;
    return b.contributor_count - a.contributor_count;
  })[0];
}

export function buildVoiceConciergeReply(input: {
  total: number;
  bestPlace: MapPlaceMarker | null;
  profile: ProfileApiCode;
  command: ParsedVoiceCommand;
  suggestionName?: string | null;
}): string {
  const profileName =
    PROFILES.find((p) => p.apiCode === input.profile)?.name ?? "Kursi roda";

  if (input.total === 0 || !input.bestPlace) {
    if (input.suggestionName) {
      return `Tidak ditemukan fasilitas${
        input.command.query ? ` untuk ${input.command.query}` : ""
      }. Apakah yang dimaksud Anda ${input.suggestionName}? Ucapkan ya untuk membukanya.`;
    }
    return `Tidak ditemukan fasilitas yang cocok${
      input.command.query ? ` untuk ${input.command.query}` : ""
    }. Coba sebutkan nama kota atau kategori lain.`;
  }

  const displayScore = toDisplayScore(input.bestPlace.score);
  const scorePart =
    displayScore === null
      ? "data skor aksesibilitas belum tersedia"
      : `skor ${displayScore} dari 100, ${input.bestPlace.label}`;

  return `Ditemukan ${input.total} fasilitas untuk profil ${profileName.toLowerCase()}. Rekomendasi teratas: ${
    input.bestPlace.name
  }, kategori ${input.bestPlace.category.name}, dengan ${scorePart}. Kamera peta sudah diarahkan ke lokasi ini. Ucapkan buka rincian untuk melihat detail, atau tambah ke rute.`;
}
