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
  targetPhrase?: string;
  locationQuery?: string;
  nearUserLocation?: boolean;
  keywords?: string[];
  preferAccessible: boolean;
  targetPath?: string;
  scrollDirection?: "down" | "up" | "top";
  pageAction?: VoicePageActionType;
  summaryText: string;
};

export type ExtractedVoiceEntities = {
  profile?: ProfileApiCode;
  category?: string;
  categoryLabel?: string;
  targetPhrase: string;
  locationQuery?: string;
  nearUserLocation: boolean;
  preferAccessible: boolean;
  query: string;
  keywords: string[];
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

const SELF_LOCATION_REGEX =
  /^(?:sini|disini|saya|aku|gue|gw|kami|kita|sekarang|lokasi\s*(?:saya|aku|gue|gw|ini|sekarang)|posisi\s*(?:saya|aku|gue|gw|ini|sekarang)|tempat\s*(?:saya|aku|gue|gw|ini|tinggal)|titik\s*(?:saya|ini|awal)|rumah\s*(?:saya|aku|gue|gw)|gps|lokasi\s*gps)$/i;

const SPATIAL_SPLIT_REGEX =
  /\b(?:yang\s+)?(?:paling\s+dekat|terdekat|deket|dekat)\s+(?:dari|dengan|sama|sm|di|ke)\s+|\bdi\s+sekitar(?:an)?\s+|\bsekitar(?:an)?\s+(?:dari\s+)?|\bdari\s+(?!sini\b|rumah\b|atas\b|bawah\b)?|\bdeket\s+|\bdekat\s+|\bdi\s+(?!(?:mana|dalam|luar|atas|bawah|sini\b))/i;

const FILLER_PHRASES = [
  /\b(tolong|coba|mohon|bisa|bantu|bantuin|minta|kasih|rekomendasiin|rekomendasi|carikan|cariin|cari|tampilkan|tunjukkan|lihat|cek|temukan|tambahkan|tambahin|tambah|masukkan|masukin|pilih|tujuan|pengen|ingin|mau|butuh)\b/gi,
  /\b(rute|jalur|jalan|menuju|arah|arahkan|ke|dari|sampai|hingga|dong|nih|plis|please|yah|ya|saja|aja|banget|bgt)\b/gi,
  /\b(fasilitas\s*publik|tempat|lokasi|posisi|fasilitas|paling\s*dekat|terdekat|deket|dekat|sekitaran|sekitar|sini|disini|saya|aku|gue|gw|sekarang|yang|yg|punya|memiliki|dengan|dgn|untuk|buat|bagi|area|wilayah|kota|kabupaten|di|ada)\b/gi,
  /\b(toilet\s*aksesibel|toilet\s*disabilitas|toilet|aksesibel|ramah\s*disabilitas|ramah|aman|terbaik|tertinggi|paling|ada\s*ramp|ada\s*lift)\b/gi,
  /\b(kursi\s*roda|kursiroda|wheelchair|tunanetra|tuna\s*netra|buta|netra|blind|tunarungu|tuna\s*rungu|tuli|deaf|lansia|manula|orang\s*tua|lanjut\s*usia|elderly|kakek|nenek|disabilitas|fisik)\b/gi,
  /\b(rumah\s*sakit|rsud|rs|puskesmas|klinik|apotek|kesehatan|stasiun|terminal|halte|pelabuhan|bandara|transportasi|kampus|sekolah|universitas|politeknik|kantor\s*layanan|kantor|polres|polsek|kecamatan|kelurahan|dinas|pemda|bank|perpustakaan|taman\s*baca|ruang\s*baca|perpus|taman|pasar|pusat\s*belanja|mal|mall|plaza|ramayana|supermarket|minimarket|kafe|cafe|restoran|tempat\s*ibadah|masjid|mushola|gereja|pura|vihara|ibadah)\b/gi,
];

function stripNoiseWords(text: string): string {
  let out = text
    .replace(/\brumahsakit\b/gi, "rumah sakit")
    .replace(/\byang\b|\byg\b/gi, " ")
    .replace(
      /\b(tolong|coba|mohon|bisa|bantu|bantuin|minta|kasih|rekomendasiin|rekomendasi|carikan|cariin|cari|tampilkan|tunjukkan|lihat|cek|temukan|tambahkan|tambahin|tambah|masukkan|masukin|pilih|tujuan|pengen|ingin|mau|butuh|dong|nih|plis|please|yah|ya|saja|aja)\b/gi,
      " "
    )
    .replace(
      /\b(toilet\s*aksesibel|toilet\s*disabilitas|ada\s*toilet|ada\s*ramp|ada\s*lift|ramah\s*disabilitas|ramah|aksesibel|terbaik|tertinggi|aman|paling\s*dekat|terdekat|sekitaran|sekitar|rute|menuju|arah|arahkan)\b/gi,
      " "
    )
    .replace(
      /\b(untuk|buat|bagi|dengan|dgn|punya|memiliki|yang|ada|di|ke|dari|fasilitas\s*publik|tempat|lokasi|area|wilayah)\b/gi,
      " "
    );
  for (const p of PROFILE_PATTERNS) {
    out = out.replace(p.regex, " ");
  }
  return out.replace(/\s+/g, " ").trim();
}

function stripCategoryWords(text: string): string {
  let out = text;
  for (const c of CATEGORY_PATTERNS) {
    out = out.replace(c.regex, " ");
  }
  return out.replace(/\s+/g, " ").trim();
}

/**
 * Tahap pra-filter kata kunci bahasa natural Bahasa Indonesia sebelum diproses:
 * memisahkan frasa target tempat, kategori, profil disabilitas, dan lokasi acuan
 * (termasuk deteksi "terdekat dari sini / lokasi saya").
 */
export function extractVoiceSearchEntities(
  rawTranscript: string
): ExtractedVoiceEntities {
  const normalized = rawTranscript
    .replace(/[.,?!;:"']/g, " ")
    .replace(/\brumahsakit\b/gi, "rumah sakit")
    .replace(/\s+/g, " ")
    .trim();

  // 1. Deteksi profil disabilitas di seluruh kalimat
  let profile: ProfileApiCode | undefined;
  for (const p of PROFILE_PATTERNS) {
    if (p.regex.test(normalized)) {
      profile = p.code;
      break;
    }
  }

  const preferAccessible = ACCESSIBLE_PREF_REGEX.test(normalized);

  // 2. Buang frasa profil & preferensi agar tidak mengganggu pemisahan lokasi
  let working = normalized
    .replace(
      /\b(untuk|buat|bagi|yang\s+punya|yang\s+ada|yang\s+ramah|dengan)\s+(?:toilet\s*aksesibel|ramp|lift|kursi\s*roda|kursiroda|wheelchair|tunanetra|tuna\s*netra|buta|netra|blind|tuli|tunarungu|tuna\s*rungu|deaf|lansia|orang\s*tua|manula|elderly|lanjut\s*usia|disabilitas(?:\s*fisik)?)\b/gi,
      " "
    )
    .replace(
      /\b(toilet\s*aksesibel|toilet\s*disabilitas|ada\s*toilet|ada\s*ramp|ada\s*lift|ramah\s*disabilitas|ramah|aksesibel|terbaik|tertinggi|aman)\b/gi,
      " "
    );
  for (const p of PROFILE_PATTERNS) {
    working = working.replace(p.regex, " ");
  }
  working = working.replace(/\s+/g, " ").trim();

  // 3. Pisahkan klausa target ("[tempat]") vs klausa lokasi acuan ("[lokasi]")
  let rawTarget = working;
  let rawLocation = "";

  const explicitNearestMatch =
    /^(.*?)\b(?:paling\s+dekat|terdekat|deket|dekat)\s+(?:dari|dengan|sama|sm|di|ke)\s+(.+)$/i.exec(
      working
    ) ??
    /^(.*?)\b(?:di\s+sekitar(?:an)?|sekitar(?:an)?\s+(?:dari\s+)?)\s*(.+)$/i.exec(
      working
    ) ??
    /^(.*?)\bdari\s+(.+)$/i.exec(working) ??
    /^(.*?)\b(?:deket|dekat)\s+(.+)$/i.exec(working) ??
    /^(.*?)\bdi\s+(.+)$/i.exec(working);

  if (explicitNearestMatch) {
    const left = (explicitNearestMatch[1] ?? "").trim();
    const right = (explicitNearestMatch[2] ?? "").trim();
    if (right.length >= 2) {
      rawTarget = left;
      rawLocation = right;
    }
  } else if (SPATIAL_SPLIT_REGEX.test(working)) {
    const idx = working.search(SPATIAL_SPLIT_REGEX);
    if (idx > 0) {
      rawTarget = working.slice(0, idx).trim();
      rawLocation = working
        .slice(idx)
        .replace(SPATIAL_SPLIT_REGEX, "")
        .trim();
    }
  }

  // Bersihkan kata pengisi dari target & lokasi
  const cleanedTarget = stripNoiseWords(rawTarget);
  const cleanedLocationRaw = rawLocation
    .replace(
      /\b(tolong|coba|mohon|dong|nih|plis|please|yah|ya|saja|aja|terdekat|paling\s*dekat|sekitar(?:an)?|area|wilayah|kota|kabupaten|yang|yg|punya|memiliki|ada|dengan|dgn)\b/gi,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();

  const nearUserLocation =
    SELF_LOCATION_REGEX.test(cleanedLocationRaw) ||
    (!cleanedLocationRaw &&
      /\b(terdekat|paling\s*dekat|dekat\s*sini|sekitar\s*sini|di\s*sekitar|dari\s*sini|dari\s*saya|lokasi\s*saya|posisi\s*saya)\b/i.test(
        normalized
      ));

  const locationQuery =
    !nearUserLocation && cleanedLocationRaw.length >= 2
      ? cleanedLocationRaw.slice(0, 80)
      : undefined;

  // 4. Deteksi kategori pada target terlebih dahulu (agar "indomaret terdekat dari kampus"
  //    tidak salah mengklasifikasikan target sebagai kategori "kampus").
  let category: string | undefined;
  let categoryLabel: string | undefined;
  const categoryScanTarget = cleanedTarget || (!locationQuery ? normalized : "");
  for (const c of CATEGORY_PATTERNS) {
    if (c.regex.test(categoryScanTarget)) {
      category = c.slug;
      categoryLabel = c.label;
      break;
    }
  }

  // 5. Bangun query pencarian yang bersih (bebas kata pengisi seperti "tolong", "cariin", "sini", "saya")
  const nonCategoryTarget = stripCategoryWords(cleanedTarget)
    .replace(/\b(sini|disini|saya|aku|gue|gw|sekarang|posisi|lokasi)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  let query = "";
  if (locationQuery && !nonCategoryTarget) {
    // Contoh: "cari rumah sakit di Cilegon" / "cari rumah sakit terdekat dari Stasiun Cilegon"
    query = locationQuery;
  } else if (nonCategoryTarget && !locationQuery) {
    // Contoh: "tolong tambahkan alun alun" / "cariin indomaret terdekat dari sini"
    query = nonCategoryTarget;
  } else if (nonCategoryTarget && locationQuery) {
    // Contoh: "cariin indomaret terdekat dari kampus" -> simpan target spesifik "indomaret"
    query = nonCategoryTarget;
  } else {
    let remainder = normalized;
    for (const pattern of FILLER_PHRASES) {
      remainder = remainder.replace(pattern, " ");
    }
    query = remainder.replace(/\s+/g, " ").trim();
  }

  query = query.slice(0, 80);

  const keywords: string[] = [];
  if (cleanedTarget) keywords.push(cleanedTarget);
  if (locationQuery && locationQuery.toLowerCase() !== cleanedTarget.toLowerCase()) {
    keywords.push(locationQuery);
  } else if (nearUserLocation) {
    keywords.push("lokasi saya");
  }
  if (profile) {
    const profName = PROFILES.find((p) => p.apiCode === profile)?.name ?? profile;
    keywords.push(profName);
  }
  if (preferAccessible) {
    keywords.push("skor aksesibel");
  }

  return {
    profile,
    category,
    categoryLabel,
    targetPhrase: cleanedTarget,
    locationQuery,
    nearUserLocation,
    preferAccessible,
    query,
    keywords,
  };
}

const WAKE_GREETING_PATTERN =
  "(?:halo|hallo|hello|helo|alo|allo|hai|hay|hey|hei|oke|ok|okay|okey)";
const WAKE_NAME_PATTERN =
  "(?:akses\\s*ku|aksesku|akses\\s*ke|akses\\s*q|akses\\s*ko|access\\s*ku|accessku|access|asisten\\s*ku|asistenku|aksis\\s*ku|aksisku|axis\\s*ku|axisku|asis\\s*ku|asisku|ekses\\s*ku|eksesku|eksis\\s*ku|eksisku|aksi\\s*ku|aksiku|aksas\\s*ku|aksasku|aksa\\s*ku|aksaku|akses|aksek)";

const WAKE_WORD_REGEX = new RegExp(
  `\\b${WAKE_GREETING_PATTERN}\\s*${WAKE_NAME_PATTERN}\\b[,\\s.:!?-]*(.*)$`,
  "i"
);
const LEADING_WAKE_OR_GREETING_REGEX = new RegExp(
  `^(?:${WAKE_GREETING_PATTERN}\\s*)+${WAKE_NAME_PATTERN}?\\b[,\\s.:!?-]*`,
  "i"
);
const GREETING_ONLY_REGEX = new RegExp(
  `^(?:${WAKE_GREETING_PATTERN}|${WAKE_NAME_PATTERN}|ya|yah|[,\\s.:!?-])+$`,
  "i"
);

/**
 * Mendeteksi kata panggil ("Halo AksesKu" / "Oke AksesKu" / "Hai AksesKu")
 * pada transkrip suara mode siaga terus-menerus, sekaligus membersihkan
 * pengulangan wake-word / sapaan di awal perintah (mis. "oke aksesku oke oke asistenku").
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

  let commandText = (match[1] ?? "").trim();
  // Kupas pengulangan wake-word atau sapaan ("oke oke asistenku", "halo aksesku") di awal sisa kalimat.
  for (let pass = 0; pass < 4 && commandText; pass += 1) {
    const nextMatch = WAKE_WORD_REGEX.exec(commandText);
    if (nextMatch && nextMatch.index === 0) {
      commandText = (nextMatch[1] ?? "").trim();
      continue;
    }
    if (GREETING_ONLY_REGEX.test(commandText)) {
      commandText = "";
      break;
    }
    const stripped = commandText
      .replace(LEADING_WAKE_OR_GREETING_REGEX, "")
      .trim();
    if (stripped !== commandText && stripped.length > 0 && GREETING_ONLY_REGEX.test(commandText.slice(0, commandText.length - stripped.length))) {
      commandText = stripped;
      continue;
    }
    break;
  }

  return {
    matched: true,
    commandText,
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

  // Hanya anggap perintah GPS murni ("locate_me") bila pengguna TIDAK menyebut tempat/kategori lain.
  // Contoh: "Lokasi saya" -> locate_me, tetapi "Tolong cariin rumah sakit terdekat dari lokasi saya" -> search!
  const hasSearchTarget =
    CATEGORY_PATTERNS.some((c) => c.regex.test(normalized)) ||
    /\b(cari|cariin|carikan|temukan|tampilkan|rekomendasi|rekomendasiin)\b/i.test(
      normalized
    ) && !/^(?:cari|cariin|carikan)\s+(?:di\s+)?(?:dekat\s*sini|sekitar\s*sini|lokasi\s*saya|posisi\s*saya)$/i.test(normalized);

  if (
    !hasSearchTarget &&
    /\b(lokasi\s*saya|posisi\s*saya|aktifkan\s*gps|cari\s*dekat\s*sini|di\s*mana\s*saya)\b/i.test(
      normalized
    )
  ) {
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

  // Pintasan 1 kalimat: "Rute dari sini / lokasi saya ke [nama tempat]"
  const routeFromSelfMatch =
    /^(?:tolong\s+|coba\s+|mohon\s+)?(?:buat(?:kan)?\s+|hitung(?:kan)?\s+|cari(?:kan)?\s+|arahkan\s+)?(?:rute|jalan|jalur)?\s*dari\s+(?:sini|disini|lokasi\s+(?:saya|ku|aku)|posisi\s+(?:saya|ku|aku)|gps(?:\s+saya)?)\s+(?:ke|menuju)\s+(.+)$/i.exec(
      normalized
    );

  if (routeFromSelfMatch) {
    const destName = (routeFromSelfMatch[1] ?? "")
      .replace(/\s+(?:dong|ya|yah|sekarang|aja|saja)$/i, "")
      .trim();
    if (destName.length >= 2) {
      return {
        raw,
        action: "add_stop_by_name",
        nearUserLocation: true,
        query: destName.slice(0, 80),
        preferAccessible: false,
        summaryText: `Menghitung rute dari lokasi Anda ke "${destName}".`,
      };
    }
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

  const extracted = extractVoiceSearchEntities(normalized);
  const {
    profile,
    category,
    categoryLabel,
    targetPhrase,
    locationQuery,
    nearUserLocation,
    preferAccessible,
    query,
    keywords,
  } = extracted;

  const parts: string[] = [];
  if (categoryLabel) parts.push(categoryLabel);
  else if (targetPhrase) parts.push(`"${targetPhrase}"`);
  if (nearUserLocation) parts.push("terdekat dari lokasi Anda");
  else if (locationQuery) parts.push(`dekat "${locationQuery}"`);
  else if (query && query.toLowerCase() !== targetPhrase.toLowerCase()) {
    parts.push(`kata kunci "${query}"`);
  }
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
    targetPhrase: targetPhrase || undefined,
    locationQuery,
    nearUserLocation,
    keywords,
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
