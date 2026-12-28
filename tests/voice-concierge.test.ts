import { describe, expect, it } from "vitest";
import {
  buildVoiceConciergeReply,
  extractVoiceSearchEntities,
  extractWakeWordCommand,
  isLikelyTtsEcho,
  parseVoiceConciergeCommand,
  pickBestVoicePlace,
} from "@/lib/voice-concierge";
import type { MapPlaceMarker } from "@/components/map/map-types";

const SAMPLE_PLACES: MapPlaceMarker[] = [
  {
    id: "p1",
    name: "Pasar Kelapa",
    category: { slug: "pusat-belanja", name: "Pasar dan pusat perbelanjaan" },
    lat: -6.024,
    lng: 106.051,
    score: 45,
    label_key: "limited",
    label: "Aksesibilitas terbatas",
    color: "#B33A08",
    icon: "diamond-minus",
    data_limited: false,
    contributor_count: 3,
  },
  {
    id: "p2",
    name: "Ramayana Cilegon",
    category: { slug: "pusat-belanja", name: "Pasar dan pusat perbelanjaan" },
    lat: -6.021,
    lng: 106.063,
    score: 86,
    label_key: "very_accessible",
    label: "Sangat aksesibel",
    color: "#0B7A62",
    icon: "circle-check",
    data_limited: false,
    contributor_count: 4,
  },
];

describe("Voice-First Concierge NLP parser", () => {
  it("mem-parsing kalimat panjang natural menjadi profil, kategori, dan lokasi", () => {
    const cmd = parseVoiceConciergeCommand(
      "Carikan kafe terdekat di Cilegon yang punya toilet aksesibel buat kursi roda"
    );

    expect(cmd.action).toBe("search");
    expect(cmd.profile).toBe("wheelchair");
    expect(cmd.category).toBe("pusat-belanja");
    expect(cmd.query.toLowerCase()).toBe("cilegon");
    expect(cmd.preferAccessible).toBe(true);
  });

  it("mem-filter kata kunci pola 'tolong cariin [tempat] terdekat dari [lokasi]'", () => {
    const fromLandmark = parseVoiceConciergeCommand(
      "tolong cariin rumah sakit terdekat dari stasiun cilegon"
    );
    expect(fromLandmark.action).toBe("search");
    expect(fromLandmark.category).toBe("rumah-sakit");
    expect(fromLandmark.targetPhrase?.toLowerCase()).toBe("rumah sakit");
    expect(fromLandmark.locationQuery?.toLowerCase()).toBe("stasiun cilegon");
    expect(fromLandmark.nearUserLocation).toBe(false);
    expect(fromLandmark.keywords?.length).toBeGreaterThanOrEqual(2);

    const fromMyLocation = parseVoiceConciergeCommand(
      "tolong cariin rumah sakit terdekat dari lokasi saya"
    );
    expect(fromMyLocation.action).toBe("search");
    expect(fromMyLocation.category).toBe("rumah-sakit");
    expect(fromMyLocation.nearUserLocation).toBe(true);
    expect(fromMyLocation.locationQuery).toBeUndefined();
    expect(fromMyLocation.query).toBe("");

    const fromSini = parseVoiceConciergeCommand(
      "tolong cariin masjid terdekat dari sini"
    );
    expect(fromSini.action).toBe("search");
    expect(fromSini.category).toBe("tempat-ibadah");
    expect(fromSini.nearUserLocation).toBe(true);
    expect(fromSini.query).toBe("");

    const brandNearCategory = parseVoiceConciergeCommand(
      "tolong cariin indomaret terdekat dari kampus"
    );
    expect(brandNearCategory.action).toBe("search");
    expect(brandNearCategory.category).toBeUndefined();
    expect(brandNearCategory.targetPhrase?.toLowerCase()).toBe("indomaret");
    expect(brandNearCategory.locationQuery?.toLowerCase()).toBe("kampus");
    expect(brandNearCategory.query.toLowerCase()).toBe("indomaret");

    const rsudWithProfile = extractVoiceSearchEntities(
      "tolong cariin RSUD terdekat dari saya buat kursi roda"
    );
    expect(rsudWithProfile.category).toBe("rumah-sakit");
    expect(rsudWithProfile.profile).toBe("wheelchair");
    expect(rsudWithProfile.nearUserLocation).toBe(true);
    expect(rsudWithProfile.query).toBe("");
  });

  it("mendeteksi profil tunanetra & kategori rumah sakit", () => {
    const cmd = parseVoiceConciergeCommand(
      "Tolong cari rumah sakit di Serang untuk tunanetra"
    );

    expect(cmd.profile).toBe("blind");
    expect(cmd.category).toBe("rumah-sakit");
    expect(cmd.query.toLowerCase()).toBe("serang");
  });

  it("mendeteksi perintah aksi zona merah, rencana rute, dan reset", () => {
    expect(parseVoiceConciergeCommand("Aktifkan layer zona merah").action).toBe(
      "toggle_heatmap"
    );
    expect(parseVoiceConciergeCommand("Buka rencana rute").action).toBe(
      "open_route"
    );
    expect(parseVoiceConciergeCommand("Reset filter").action).toBe("reset");
  });

  it("mendeteksi perintah kendali suara global (navigasi, gulir, baca halaman, & aksi detail)", () => {
    expect(parseVoiceConciergeCommand("Buka beranda")).toMatchObject({
      action: "navigate",
      targetPath: "/",
    });
    expect(parseVoiceConciergeCommand("Tambah lokasi baru")).toMatchObject({
      action: "navigate",
      targetPath: "/places/new",
    });
    expect(parseVoiceConciergeCommand("Bacakan halaman ini").action).toBe(
      "read_page"
    );
    expect(parseVoiceConciergeCommand("Gulir ke bawah")).toMatchObject({
      action: "scroll",
      scrollDirection: "down",
    });
    expect(parseVoiceConciergeCommand("Unduh PDF")).toMatchObject({
      action: "page_action",
      pageAction: "export_pdf",
    });
    expect(parseVoiceConciergeCommand("Laporkan hambatan")).toMatchObject({
      action: "page_action",
      pageAction: "report_issue",
    });
    expect(parseVoiceConciergeCommand("Keluar akun")).toMatchObject({
      action: "signout",
    });
    expect(parseVoiceConciergeCommand("Keluar akun").targetPath).toBeUndefined();
  });

  it("mendeteksi perintah aksi rincian tempat, rencana rute, Google Maps, dan ganti profil", () => {
    expect(parseVoiceConciergeCommand("Buka rincian")).toMatchObject({
      action: "page_action",
      pageAction: "open_detail",
    });
    expect(parseVoiceConciergeCommand("Lihat detail tempat ini")).toMatchObject({
      action: "page_action",
      pageAction: "open_detail",
    });
    expect(
      parseVoiceConciergeCommand("Rute dari sini ke Stasiun Cilegon")
    ).toMatchObject({
      action: "add_stop_by_name",
      nearUserLocation: true,
      query: "Stasiun Cilegon",
    });
    expect(
      parseVoiceConciergeCommand("Arahkan dari lokasi saya ke RS Kurnia")
    ).toMatchObject({
      action: "add_stop_by_name",
      nearUserLocation: true,
      query: "RS Kurnia",
    });
  });

  it("tetap mengenali variasi salah dengar STT wake-word pada HP Android", async () => {
    const { extractWakeWordCommand } = await import("@/lib/voice-concierge");
    expect(extractWakeWordCommand("allo accessku buka kamera")).toEqual({
      matched: true,
      commandText: "buka kamera",
    });
    expect(extractWakeWordCommand("helo asisku buka peta")).toEqual({
      matched: true,
      commandText: "buka peta",
    });
    expect(extractWakeWordCommand("haloaksesku lokasi saya")).toEqual({
      matched: true,
      commandText: "lokasi saya",
    });
    expect(extractWakeWordCommand("oke aksek cari rumah sakit")).toEqual({
      matched: true,
      commandText: "cari rumah sakit",
    });
    expect(
      extractWakeWordCommand("oke aksesku oke oke asistenku")
    ).toEqual({
      matched: true,
      commandText: "",
    });
    expect(
      extractWakeWordCommand("oke aksesku oke aksesku buka peta")
    ).toEqual({
      matched: true,
      commandText: "buka peta",
    });
    expect(parseVoiceConciergeCommand("Tambah ke rencana rute")).toMatchObject({
      action: "page_action",
      pageAction: "add_to_route",
    });
    expect(parseVoiceConciergeCommand("Masukkan tempat ini ke rute")).toMatchObject({
      action: "page_action",
      pageAction: "add_to_route",
    });
    expect(parseVoiceConciergeCommand("Tambahkan RS Kurnia ke rute")).toMatchObject({
      action: "add_stop_by_name",
      query: "RS Kurnia",
    });
    expect(parseVoiceConciergeCommand("Tambah tujuan Stasiun Cilegon")).toMatchObject({
      action: "add_stop_by_name",
      query: "Stasiun Cilegon",
    });
    expect(parseVoiceConciergeCommand("Muat contoh rute")).toMatchObject({
      action: "page_action",
      pageAction: "load_sample_route",
    });
    expect(parseVoiceConciergeCommand("Buka Google Maps")).toMatchObject({
      action: "page_action",
      pageAction: "open_google_maps",
    });
    expect(parseVoiceConciergeCommand("Ganti profil tunanetra")).toMatchObject({
      action: "set_profile",
      profile: "blind",
    });
    expect(parseVoiceConciergeCommand("Mode kursi roda")).toMatchObject({
      action: "set_profile",
      profile: "wheelchair",
    });
    expect(parseVoiceConciergeCommand("Tambahkan yang pertama")).toMatchObject({
      action: "page_action",
      pageAction: "add_first_stop",
    });
    expect(parseVoiceConciergeCommand("Kosongkan rute").action).toBe("reset");
    expect(parseVoiceConciergeCommand("Tolong tambahkan alun alun")).toMatchObject({
      action: "search",
      query: "alun alun",
      category: "taman",
    });
    expect(parseVoiceConciergeCommand("Carikan rute menuju rumah sakit")).toMatchObject({
      action: "search",
      query: "",
      category: "rumah-sakit",
    });
    expect(parseVoiceConciergeCommand("Ya").action).toBe("confirm_suggestion");
    expect(parseVoiceConciergeCommand("Iya").action).toBe("confirm_suggestion");
    expect(parseVoiceConciergeCommand("Benar").action).toBe("confirm_suggestion");

    const suggestionReply = buildVoiceConciergeReply({
      total: 0,
      bestPlace: null,
      profile: "wheelchair",
      command: parseVoiceConciergeCommand("Carikan alum alun"),
      suggestionName: "Alun-Alun Cilegon",
    });
    expect(suggestionReply).toContain("Apakah yang dimaksud Anda Alun-Alun Cilegon");
  });

  it("mendeteksi wake-word Halo AksesKu / Oke AksesKu dan mengekstrak perintah setelahnya", () => {
    expect(
      extractWakeWordCommand("Halo AksesKu, carikan rumah sakit di Cilegon")
    ).toEqual({
      matched: true,
      commandText: "carikan rumah sakit di Cilegon",
    });

    expect(extractWakeWordCommand("Oke akses ku buka peta")).toEqual({
      matched: true,
      commandText: "buka peta",
    });

    expect(extractWakeWordCommand("Halo eksesku buka scanner")).toEqual({
      matched: true,
      commandText: "buka scanner",
    });

    expect(extractWakeWordCommand("Oke akses lokasi saya")).toEqual({
      matched: true,
      commandText: "lokasi saya",
    });

    expect(parseVoiceConciergeCommand("Bantuan suara").action).toBe("voice_help");
    expect(parseVoiceConciergeCommand("Tutup panel").action).toBe("dismiss");
    expect(parseVoiceConciergeCommand("Lokasi saya")).toMatchObject({
      action: "page_action",
      pageAction: "locate_me",
    });
    expect(parseVoiceConciergeCommand("Nyalain kamera")).toMatchObject({
      action: "page_action",
      pageAction: "start_scanner",
    });
    expect(parseVoiceConciergeCommand("Pindai sekarang")).toMatchObject({
      action: "page_action",
      pageAction: "scan_now",
    });
    expect(parseVoiceConciergeCommand("Matiin kamera")).toMatchObject({
      action: "page_action",
      pageAction: "stop_scanner",
    });
    expect(parseVoiceConciergeCommand("Klik Analisis Otomatis")).toMatchObject({
      action: "click_element",
      query: "Analisis Otomatis",
    });
    expect(parseVoiceConciergeCommand("Buka tab Hambatan")).toMatchObject({
      action: "click_element",
      query: "Hambatan",
    });
    expect(parseVoiceConciergeCommand("Kirim penilaian")).toMatchObject({
      action: "page_action",
      pageAction: "submit_form",
    });
    expect(parseVoiceConciergeCommand("Analisis otomatis")).toMatchObject({
      action: "page_action",
      pageAction: "analyze_photo",
    });

    expect(extractWakeWordCommand("Halo AksesKu")).toEqual({
      matched: true,
      commandText: "",
    });

    expect(extractWakeWordCommand("Obrolan biasa tanpa kata panggil")).toEqual({
      matched: false,
      commandText: "",
    });
  });

  it("memilih tempat berskor tertinggi ketika pengguna meminta fasilitas ramah aksesibel", () => {
    const best = pickBestVoicePlace(SAMPLE_PLACES, true);
    expect(best?.id).toBe("p2");

    const reply = buildVoiceConciergeReply({
      total: 2,
      bestPlace: best,
      profile: "wheelchair",
      command: parseVoiceConciergeCommand("cari mal di Cilegon yang ramah kursi roda"),
    });
    expect(reply).toContain("Ramayana Cilegon");
    expect(reply).toContain("86");
  });

  it("membedakan interupsi pengguna (barge-in) dari gema suara TTS sendiri", () => {
    const ttsSentence =
      "Ditemukan 3 fasilitas untuk profil kursi roda. Rekomendasi teratas Rumah Sakit Kurnia Cilegon.";

    // Gema dari speaker sendiri -> harus diabaikan
    expect(
      isLikelyTtsEcho("fasilitas untuk profil kursi roda", ttsSentence)
    ).toBe(true);

    // Pengguna memotong dengan perintah baru -> langsung interupsi (bukan echo)
    expect(isLikelyTtsEcho("buka rincian", ttsSentence)).toBe(false);
    expect(isLikelyTtsEcho("Halo AksesKu", ttsSentence)).toBe(false);
    expect(isLikelyTtsEcho("stop", ttsSentence)).toBe(false);
    expect(isLikelyTtsEcho("tambah ke rencana rute", ttsSentence)).toBe(false);
  });
});
