import { PROFILES, toDisplayScore, type ProfileApiCode } from "@/config/scoring";
import type { MapPlaceMarker } from "@/components/map/map-types";

export type VoiceConciergeAction =
  | "search"
  | "open_route"
  | "toggle_heatmap"
  | "reset";

export type ParsedVoiceCommand = {
  raw: string;
  action: VoiceConciergeAction;
  profile?: ProfileApiCode;
  category?: string;
  query: string;
  preferAccessible: boolean;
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
  /\b(tolong|coba|mohon|bisa|carikan|cariin|cari|tampilkan|tunjukkan|lihat|cek|temukan)\b/gi,
  /\b(fasilitas\s*publik|tempat|lokasi|fasilitas|terdekat|dekat\s*sini|yang|punya|memiliki|dengan|untuk|buat|bagi|area|wilayah|kota|kabupaten|di)\b/gi,
  /\b(toilet\s*aksesibel|toilet\s*disabilitas|toilet|aksesibel|ramah\s*disabilitas|ramah|aman|terbaik|tertinggi|paling|ada\s*ramp|ada\s*lift)\b/gi,
  /\b(kursi\s*roda|kursiroda|tunanetra|tuna\s*netra|tunarungu|tuna\s*rungu|tuli|lansia|manula|orang\s*tua|lanjut\s*usia|disabilitas|fisik)\b/gi,
  /\b(rumah\s*sakit|puskesmas|klinik|stasiun|terminal|halte|kampus|sekolah|universitas|kantor\s*layanan|kantor|perpustakaan|taman\s*baca|taman|pasar|pusat\s*belanja|mal|mall|kafe|cafe|restoran|tempat\s*ibadah|masjid|gereja)\b/gi,
];

/**
 * Mem-parsing kalimat suara Bahasa Indonesia menjadi filter peta AksesKu
 * secara deterministik (tanpa memerlukan LLM/biaya API).
 */
export function parseVoiceConciergeCommand(
  rawTranscript: string
): ParsedVoiceCommand {
  const raw = rawTranscript.trim();
  const normalized = raw.replace(/[.,?!;:"']/g, " ").replace(/\s+/g, " ").trim();

  if (/\b(reset|hapus\s*filter|bersihkan\s*pencarian|tampilkan\s*semua)\b/i.test(normalized)) {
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
      summaryText: "Membuka halaman Rencana Rute Inklusif.",
    };
  }

  if (/\b(zona\s*merah|blind\s*spot|heatmap|heat\s*map|peta\s*panas)\b/i.test(normalized)) {
    return {
      raw,
      action: "toggle_heatmap",
      query: "",
      preferAccessible: false,
      summaryText: "Mengalihkan layer Zona Merah dan Blind Spot di peta.",
    };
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
}): string {
  const profileName =
    PROFILES.find((p) => p.apiCode === input.profile)?.name ?? "Kursi roda";

  if (input.total === 0 || !input.bestPlace) {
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
  }, kategori ${input.bestPlace.category.name}, dengan ${scorePart}. Kamera peta sudah diarahkan ke lokasi ini.`;
}
