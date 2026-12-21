import type { OsmBoundingBox, RegionPreset } from "./fetch-osm-places";

export type ProvincePreset = RegionPreset & {
  iso: string;
};

/**
 * 38 provinsi Indonesia dari relasi OSM `boundary=administrative`
 * `admin_level=4` di dalam Indonesia (snapshot 2026-12-21T08:40:20Z).
 * `relationId` adalah ID relasi OSM; `bbox` adalah bounds relasi (untuk
 * tampilan awal/peta, bukan batas query — query memakai area Overpass).
 */
export const PROVINCE_PRESETS: readonly ProvincePreset[] = [
  {
    slug: "aceh",
    name: "Aceh",
    iso: "ID-AC",
    relationId: 2390836,
    bbox: { minLng: 94.7717124, minLat: 1.4586943, maxLng: 98.6866758, maxLat: 6.2744496 },
  },
  {
    slug: "sumatera-utara",
    name: "Sumatera Utara",
    iso: "ID-SU",
    relationId: 2390843,
    bbox: { minLng: 96.7203878, minLat: -1.0336376, maxLng: 100.5496202, maxLat: 4.4395487 },
  },
  {
    slug: "sumatera-barat",
    name: "Sumatera Barat",
    iso: "ID-SB",
    relationId: 2390841,
    bbox: { minLng: 98.2364008, minLat: -3.8839573, maxLng: 101.8928544, maxLat: 0.9067222 },
  },
  {
    slug: "riau",
    name: "Riau",
    iso: "ID-RI",
    relationId: 2390840,
    bbox: { minLng: 100.0248488, minLat: -1.1281595, maxLng: 103.9519995, maxLat: 3.2269013 },
  },
  {
    slug: "kepulauan-riau",
    name: "Kepulauan Riau",
    iso: "ID-KR",
    relationId: 3797244,
    bbox: { minLng: 103.0646322, minLat: -1.5138347, maxLng: 109.7135102, maxLat: 4.9966383 },
  },
  {
    slug: "jambi",
    name: "Jambi",
    iso: "ID-JA",
    relationId: 2390838,
    bbox: { minLng: 101.1305567, minLat: -2.7700765, maxLng: 105.0122093, maxLat: -0.6436003 },
  },
  {
    slug: "bengkulu",
    name: "Bengkulu",
    iso: "ID-BE",
    relationId: 2390837,
    bbox: { minLng: 100.6204863, minLat: -5.7189866, maxLng: 103.7810669, maxLat: -2.2886667 },
  },
  {
    slug: "sumatera-selatan",
    name: "Sumatera Selatan",
    iso: "ID-SS",
    relationId: 2390842,
    bbox: { minLng: 102.0638889, minLat: -4.9241592, maxLng: 106.6026347, maxLat: -1.5138437 },
  },
  {
    slug: "kepulauan-bangka-belitung",
    name: "Kepulauan Bangka Belitung",
    iso: "ID-BB",
    relationId: 3797243,
    bbox: { minLng: 104.9996082, minLat: -4.9993635, maxLng: 109.3897948, maxLat: -0.2732799 },
  },
  {
    slug: "lampung",
    name: "Lampung",
    iso: "ID-LA",
    relationId: 2390839,
    bbox: { minLng: 103.5068774, minLat: -6.4550344, maxLng: 106.8466516, maxLat: -3.7237393 },
  },
  {
    slug: "banten",
    name: "Banten",
    iso: "ID-BT",
    relationId: 2388356,
    bbox: { minLng: 104.6513179, minLat: -7.4565894, maxLng: 106.7800127, maxLat: -5.4996381 },
  },
  {
    slug: "dki-jakarta",
    name: "DKI Jakarta",
    iso: "ID-JK",
    relationId: 6362934,
    bbox: { minLng: 106.3146732, minLat: -6.3744575, maxLng: 106.973975, maxLat: -4.9993635 },
  },
  {
    slug: "jawa-barat",
    name: "Jawa Barat",
    iso: "ID-JB",
    relationId: 2388361,
    bbox: { minLng: 106.0509508, minLat: -8.0207481, maxLng: 109.0697907, maxLat: -4.0387936 },
  },
  {
    slug: "jawa-tengah",
    name: "Jawa Tengah",
    iso: "ID-JT",
    relationId: 2388357,
    bbox: { minLng: 108.5558548, minLat: -8.4411879, maxLng: 111.8689695, maxLat: -4.0387936 },
  },
  {
    slug: "di-yogyakarta",
    name: "Daerah Istimewa Yogyakarta",
    iso: "ID-YO",
    relationId: 5616105,
    bbox: { minLng: 109.901789, minLat: -8.4159039, maxLng: 110.8386897, maxLat: -7.5412887 },
  },
  {
    slug: "jawa-timur",
    name: "Jawa Timur",
    iso: "ID-JI",
    relationId: 3438227,
    bbox: { minLng: 110.8815987, minLat: -9.0301357, maxLng: 116.4841801, maxLat: -4.8926893 },
  },
  {
    slug: "bali",
    name: "Bali",
    iso: "ID-BA",
    relationId: 1615621,
    bbox: { minLng: 114.4126778, minLat: -9.0502287, maxLng: 115.8324222, maxLat: -7.4627963 },
  },
  {
    slug: "nusa-tenggara-barat",
    name: "Nusa Tenggara Barat",
    iso: "ID-NB",
    relationId: 1615622,
    bbox: { minLng: 115.5700063, minLat: -9.3098441, maxLng: 119.4887427, maxLat: -7.5120245 },
  },
  {
    slug: "nusa-tenggara-timur",
    name: "Nusa Tenggara Timur",
    iso: "ID-NT",
    relationId: 2396778,
    bbox: { minLng: 118.3710228, minLat: -11.2085669, maxLng: 125.5500847, maxLat: -6.7574264 },
  },
  {
    slug: "kalimantan-barat",
    name: "Kalimantan Barat",
    iso: "ID-KB",
    relationId: 2388616,
    bbox: { minLng: 108.1386521, minLat: -4.7153056, maxLng: 114.2053845, maxLat: 2.3148604 },
  },
  {
    slug: "kalimantan-tengah",
    name: "Kalimantan Tengah",
    iso: "ID-KT",
    relationId: 2388613,
    bbox: { minLng: 110.6795452, minLat: -5.1882715, maxLng: 115.8493588, maxLat: 0.791009 },
  },
  {
    slug: "kalimantan-selatan",
    name: "Kalimantan Selatan",
    iso: "ID-KS",
    relationId: 2388615,
    bbox: { minLng: 113.9911308, minLat: -5.4138916, maxLng: 117.6465697, maxLat: -1.3125795 },
  },
  {
    slug: "kalimantan-timur",
    name: "Kalimantan Timur",
    iso: "ID-KI",
    relationId: 5449459,
    bbox: { minLng: 113.8343353, minLat: -2.454029, maxLng: 119.6680859, maxLat: 2.569023 },
  },
  {
    slug: "kalimantan-utara",
    name: "Kalimantan Utara",
    iso: "ID-KU",
    relationId: 5449460,
    bbox: { minLng: 114.565164, minLat: 1.1140414, maxLng: 118.7650776, maxLat: 4.407823 },
  },
  {
    slug: "sulawesi-utara",
    name: "Sulawesi Utara",
    iso: "ID-SA",
    relationId: 2388666,
    bbox: { minLng: 123.0963131, minLat: -0.5534119, maxLng: 127.7539998, maxLat: 5.7639518 },
  },
  {
    slug: "gorontalo",
    name: "Gorontalo",
    iso: "ID-GO",
    relationId: 2388665,
    bbox: { minLng: 121.1612292, minLat: -0.0665628, maxLng: 123.5519226, maxLat: 1.3647141 },
  },
  {
    slug: "sulawesi-tengah",
    name: "Sulawesi Tengah",
    iso: "ID-ST",
    relationId: 2388664,
    bbox: { minLng: 118.8772126, minLat: -3.6514082, maxLng: 124.9619235, maxLat: 1.583554 },
  },
  {
    slug: "sulawesi-barat",
    name: "Sulawesi Barat",
    iso: "ID-SR",
    relationId: 2388669,
    bbox: { minLng: 116.9904732, minLat: -3.9747153, maxLng: 119.8748281, maxLat: -0.22745 },
  },
  {
    slug: "sulawesi-selatan",
    name: "Sulawesi Selatan",
    iso: "ID-SN",
    relationId: 2388667,
    bbox: { minLng: 116.343821, minLat: -7.9722136, maxLng: 122.2749425, maxLat: -1.8906412 },
  },
  {
    slug: "sulawesi-tenggara",
    name: "Sulawesi Tenggara",
    iso: "ID-SG",
    relationId: 2388668,
    bbox: { minLng: 120.6398645, minLat: -6.9673167, maxLng: 125.5961913, maxLat: -2.7732888 },
  },
  {
    slug: "maluku",
    name: "Maluku",
    iso: "ID-MA",
    relationId: 2396795,
    bbox: { minLng: 124.9518369, minLat: -8.5522569, maxLng: 135.5898917, maxLat: -2.2664176 },
  },
  {
    slug: "maluku-utara",
    name: "Maluku Utara",
    iso: "ID-MU",
    relationId: 2396796,
    bbox: { minLng: 123.9232297, minLat: -2.7956171, maxLng: 130.0686205, maxLat: 3.4075964 },
  },
  {
    slug: "papua-barat-daya",
    name: "Papua Barat Daya",
    iso: "ID-PD",
    relationId: 14905625,
    bbox: { minLng: 129.0848423, minLat: -2.9766065, maxLng: 133.5217666, maxLat: 1.2874153 },
  },
  {
    slug: "papua-barat",
    name: "Papua Barat",
    iso: "ID-PB",
    relationId: 4521145,
    bbox: { minLng: 131.276721, minLat: -4.8517205, maxLng: 135.3341667, maxLat: 0.5605096 },
  },
  {
    slug: "papua-pegunungan",
    name: "Papua Pegunungan",
    iso: "ID-PE",
    relationId: 14309176,
    bbox: { minLng: 137.8269916, minLat: -5.2648234, maxLng: 141, maxLat: -3.1069562 },
  },
  {
    slug: "papua-tengah",
    name: "Papua Tengah",
    iso: "ID-PT",
    relationId: 14309178,
    bbox: { minLng: 134.5852579, minLat: -5.4600206, maxLng: 138.3017785, maxLat: -2.1825333 },
  },
  {
    slug: "papua",
    name: "Papua",
    iso: "ID-PA",
    relationId: 4521144,
    bbox: { minLng: 133.5217666, minLat: -3.9567276, maxLng: 141.0130219, maxLat: 1.1369057 },
  },
  {
    slug: "papua-selatan",
    name: "Papua Selatan",
    iso: "ID-PS",
    relationId: 14309177,
    bbox: { minLng: 137.4155984, minLat: -9.3861365, maxLng: 141.0194444, maxLat: -4.5413157 },
  },
];

const JAKARTA_BARAT_PILOT: RegionPreset = {
  slug: "jakarta-barat",
  name: "Jakarta Barat",
  relationId: 7626001,
  bbox: {
    minLng: 106.685589,
    minLat: -6.2274245,
    maxLng: 106.828502,
    maxLat: -6.09564,
  },
};

/** Semua preset wilayah: 38 provinsi + sub-wilayah pilot Jakarta Barat. */
export const REGION_PRESETS: Readonly<Record<string, RegionPreset>> =
  Object.fromEntries(
    [...PROVINCE_PRESETS, JAKARTA_BARAT_PILOT].map((preset) => [
      preset.slug,
      preset,
    ])
  );

/** Batas tampilan awal peta Indonesia (termasuk pulau terluar). */
export const INDONESIA_BBOX: OsmBoundingBox = {
  minLng: 94.77,
  minLat: -11.21,
  maxLng: 141.02,
  maxLat: 6.27,
};

export const INDONESIA_CENTER: readonly [number, number] = [-2.5, 118];
