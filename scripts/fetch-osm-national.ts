import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_OVERPASS_ENDPOINTS,
  OSM_CATEGORY_ORDER,
  buildCategoryQuery,
  buildManifest,
  fetchOverpassJson,
  formatSeedCsv,
  selectSeedRows,
  type CategoryFetchResult,
  type OsmCategorySlug,
  type OverpassResponse,
} from "./fetch-osm-places";
import { validateSeedCsv } from "./import-seed-locations";
import {
  PROVINCE_PRESETS,
  REGION_PRESETS,
  type ProvincePreset,
} from "./osm-regions";

/**
 * Ambil data OpenStreetMap untuk seluruh provinsi di Indonesia, satu provinsi
 * per batch, memakai area relation OSM. Hasil per provinsi: CSV + manifest di
 * docs/osm/provinces/ (provenance) dan cache respon mentah di .cache/osm/.
 *
 * Skrip ini tidak menulis database. Impor dilakukan terpisah dengan
 * `npm run db:import-seed -- --file <csv> --meta <meta.json> --apply`.
 */

type CacheEntry = {
  fetchedAt: string;
  endpoint: string;
  attempts: number;
  response: OverpassResponse;
};

export type NationalFetchOptions = {
  all: boolean;
  provinces: string[];
  maxPlaces: number;
  maxPerCategory: number | null;
  outDir: string;
  cacheDir: string;
  timeoutSec: number;
  retries: number;
  sleepMs: number;
  endpoint: string | null;
  refresh: boolean;
  failFast: boolean;
  help: boolean;
};

const DEFAULT_OUT_DIR = path.join("docs", "osm", "provinces");
const DEFAULT_CACHE_DIR = path.join(".cache", "osm");
const UNLIMITED = Number.MAX_SAFE_INTEGER;
const OVERPASS_AREA_OFFSET = 3_600_000_000;

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

function parseInteger(value: string, flag: string, min: number, max: number): number {
  const num = Number(value);
  if (!Number.isInteger(num) || num < min || num > max) {
    throw new Error(`${flag} harus bilangan bulat ${min}–${max}.`);
  }
  return num;
}

export function parseNationalFetchArgs(
  argv: readonly string[]
): NationalFetchOptions {
  const options: NationalFetchOptions = {
    all: false,
    provinces: [],
    maxPlaces: UNLIMITED,
    maxPerCategory: null,
    outDir: DEFAULT_OUT_DIR,
    cacheDir: DEFAULT_CACHE_DIR,
    timeoutSec: 120,
    retries: 4,
    sleepMs: 800,
    endpoint: null,
    refresh: false,
    failFast: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }
    if (arg === "--all") {
      options.all = true;
      continue;
    }
    if (arg === "--refresh") {
      options.refresh = true;
      continue;
    }
    if (arg === "--fail-fast") {
      options.failFast = true;
      continue;
    }
    if (
      arg === "--province" ||
      arg === "--max-places" ||
      arg === "--max-per-category" ||
      arg === "--out-dir" ||
      arg === "--cache-dir" ||
      arg === "--timeout" ||
      arg === "--retries" ||
      arg === "--sleep-ms" ||
      arg === "--endpoint"
    ) {
      const value = argv[i + 1];
      if (!value) throw new Error(`Argumen ${arg} membutuhkan nilai.`);
      i++;
      if (arg === "--province") {
        for (const slug of value.split(",").map((part) => part.trim())) {
          if (!slug) continue;
          if (!PROVINCE_PRESETS.some((province) => province.slug === slug)) {
            throw new Error(`Provinsi tidak dikenal: ${slug}`);
          }
          if (!options.provinces.includes(slug)) options.provinces.push(slug);
        }
      } else if (arg === "--max-places") {
        options.maxPlaces = parseInteger(value, arg, 1, UNLIMITED);
      } else if (arg === "--max-per-category") {
        options.maxPerCategory = parseInteger(value, arg, 1, UNLIMITED);
      } else if (arg === "--out-dir") {
        options.outDir = value;
      } else if (arg === "--cache-dir") {
        options.cacheDir = value;
      } else if (arg === "--timeout") {
        options.timeoutSec = parseInteger(value, arg, 10, 180);
      } else if (arg === "--retries") {
        options.retries = parseInteger(value, arg, 1, 10);
      } else if (arg === "--sleep-ms") {
        options.sleepMs = parseInteger(value, arg, 0, 60_000);
      } else {
        const url = new URL(value);
        if (url.protocol !== "http:" && url.protocol !== "https:") {
          throw new Error("--endpoint harus URL http atau https.");
        }
        options.endpoint = value;
      }
    } else {
      throw new Error(`Argumen tidak dikenal: ${arg}`);
    }
  }

  if (!options.help && !options.all && options.provinces.length === 0) {
    throw new Error(
      "Pilih provinsi dengan --province <slug> (boleh koma) atau --all."
    );
  }
  return options;
}

export function printNationalFetchHelp(): void {
  console.log(
    [
      "Pemakaian: npm run db:fetch-osm-national -- --all | --province <slug,...>",
      "",
      "Opsi:",
      "  --all                    Proses seluruh 38 provinsi",
      "  --province <slug,...>    Satu atau lebih slug provinsi",
      `  --max-places <n>         Batas total baris per provinsi (default: semua)`,
      "  --max-per-category <n>   Batas kandidat per kategori per provinsi",
      `  --out-dir <dir>          Folder CSV+manifest (default: ${DEFAULT_OUT_DIR})`,
      `  --cache-dir <dir>        Cache respon Overpass (default: ${DEFAULT_CACHE_DIR})`,
      "  --timeout <detik>        Timeout Overpass 10–180 (default: 120)",
      "  --retries <n>            Percobaan endpoint 1–10 (default: 4)",
      "  --sleep-ms <ms>          Jeda antar query (default: 800)",
      "  --endpoint <url>         Pakai satu endpoint Overpass tertentu",
      "  --refresh                Abaikan cache dan ambil ulang",
      "  --fail-fast              Hentikan seluruh proses saat satu provinsi gagal",
      "  --help                   Tampilkan bantuan ini",
      "",
      "Cache membuat proses bisa dilanjutkan: kategori yang sudah terunduh tidak diulang.",
      "Skrip hanya menulis CSV/manifest/cache, tidak menulis database.",
    ].join("\n")
  );
}

async function loadCacheEntry(cachePath: string): Promise<CacheEntry | null> {
  try {
    const raw = await readFile(cachePath, "utf8");
    const parsed = JSON.parse(raw) as CacheEntry;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !parsed.response ||
      !Array.isArray(parsed.response.elements)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function fetchCategoryForProvince(input: {
  province: ProvincePreset;
  category: OsmCategorySlug;
  options: NationalFetchOptions;
  endpoints: readonly string[];
  sleep: (ms: number) => Promise<void>;
  log: (message: string) => void;
}): Promise<CategoryFetchResult> {
  const { province, category, options, endpoints, sleep, log } = input;
  const cacheDir = path.resolve(process.cwd(), options.cacheDir, province.slug);
  const cachePath = path.join(cacheDir, `${category}.json`);

  if (!options.refresh) {
    const cached = await loadCacheEntry(cachePath);
    if (cached) {
      const cachedCount = Array.isArray(cached.response.elements)
        ? cached.response.elements.length
        : 0;
      log(
        `  ${province.slug}/${category}: cache ${cachedCount} elemen (snapshot ${String(cached.response.osm3s?.timestamp_osm_base ?? "?")})`
      );
      return {
        slug: category,
        elements: (cached.response.elements ?? []) as CategoryFetchResult["elements"],
        snapshotBase:
          typeof cached.response.osm3s?.timestamp_osm_base === "string"
            ? cached.response.osm3s.timestamp_osm_base
            : null,
        endpoint: cached.endpoint,
      };
    }
  }

  if (!province.relationId) {
    throw new Error(`Provinsi ${province.slug} tidak memiliki relationId OSM.`);
  }
  const scope = {
    kind: "area" as const,
    areaId: OVERPASS_AREA_OFFSET + province.relationId,
  };
  const query = buildCategoryQuery(category, scope, options.timeoutSec);
  const result = await fetchOverpassJson(query, {
    endpoints,
    timeoutSec: options.timeoutSec,
    retries: options.retries,
  });
  const entry: CacheEntry = {
    fetchedAt: new Date().toISOString(),
    endpoint: result.endpoint,
    attempts: result.attempts,
    response: result.json,
  };
  await mkdir(cacheDir, { recursive: true });
  await writeFile(cachePath, JSON.stringify(entry), "utf8");
  await sleep(options.sleepMs);

  const count = Array.isArray(result.json.elements)
    ? result.json.elements.length
    : 0;
  log(
    `  ${province.slug}/${category}: ${count} elemen (${result.endpoint}, percobaan ${result.attempts}, snapshot ${String(result.json.osm3s?.timestamp_osm_base ?? "?")})`
  );
  return {
    slug: category,
    elements: result.json.elements as CategoryFetchResult["elements"],
    snapshotBase:
      typeof result.json.osm3s?.timestamp_osm_base === "string"
        ? result.json.osm3s.timestamp_osm_base
        : null,
    endpoint: result.endpoint,
  };
}

export async function processProvince(input: {
  province: ProvincePreset;
  options: NationalFetchOptions;
  fetchCategory?: typeof fetchCategoryForProvince;
  log?: (message: string) => void;
  sleep?: (ms: number) => Promise<void>;
  now?: Date;
}): Promise<{
  slug: string;
  csvRows: number;
  totalElements: number;
  eligibleCandidates: number;
  csvPath: string;
  metaPath: string;
}> {
  const { province, options } = input;
  const log = input.log ?? console.log;
  const sleep = input.sleep ?? defaultSleep;
  const fetchCategory = input.fetchCategory ?? fetchCategoryForProvince;
  const endpoints = options.endpoint
    ? [options.endpoint]
    : DEFAULT_OVERPASS_ENDPOINTS;
  const now = input.now ?? new Date();

  log(
    `Memproses ${province.name} (${province.slug}, relasi ${province.relationId ?? "?"}) — ${OSM_CATEGORY_ORDER.length} kategori.`
  );

  const categoryResults: CategoryFetchResult[] = [];
  const endpointsUsed = new Set<string>();
  for (const category of OSM_CATEGORY_ORDER) {
    const result = await fetchCategory({
      province,
      category,
      options,
      endpoints,
      sleep,
      log,
    });
    categoryResults.push(result);
    if (result.endpoint) endpointsUsed.add(result.endpoint);
  }

  const selection = selectSeedRows(categoryResults, {
    maxPlaces: options.maxPlaces,
    maxPerCategory: options.maxPerCategory,
    dedupeNames: false,
    now,
  });
  if (selection.rows.length === 0) {
    throw new Error(`Tidak ada lokasi valid untuk ${province.name}; CSV tidak dibuat.`);
  }

  const csv = formatSeedCsv(selection.rows);
  const validated = validateSeedCsv(csv, now);
  if (validated.errors.length > 0) {
    throw new Error(
      `CSV ${province.slug} gagal validasi importer: ${validated.errors.slice(0, 3).join(" | ")}`
    );
  }

  const manifest = buildManifest({
    region: province,
    scope: {
      kind: "area",
      areaId: OVERPASS_AREA_OFFSET + (province.relationId ?? 0),
    },
    fetchedAt: now.toISOString(),
    categoryResults,
    selection,
    endpointsUsed: [...endpointsUsed],
  });

  const outDir = path.resolve(process.cwd(), options.outDir);
  const csvPath = path.join(outDir, `${province.slug}.csv`);
  const metaPath = path.join(outDir, `${province.slug}.meta.json`);
  await mkdir(outDir, { recursive: true });
  await writeFile(csvPath, csv, "utf8");
  await writeFile(metaPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  log(
    `  selesai ${province.slug}: ${selection.rows.length} baris dari ${selection.totalEligibleCandidates} kandidat valid (${selection.totalElementsFetched} elemen mentah).`
  );

  return {
    slug: province.slug,
    csvRows: selection.rows.length,
    totalElements: selection.totalElementsFetched,
    eligibleCandidates: selection.totalEligibleCandidates,
    csvPath,
    metaPath,
  };
}

export async function runNationalFetch(
  options: NationalFetchOptions,
  deps: {
    processProvinceImpl?: typeof processProvince;
    log?: (message: string) => void;
    errorLog?: (message: string) => void;
  } = {}
): Promise<{ succeeded: string[]; failed: Array<{ slug: string; message: string }> }> {
  const processProvinceImpl = deps.processProvinceImpl ?? processProvince;
  const log = deps.log ?? console.log;
  const errorLog = deps.errorLog ?? console.error;

  const provinces: ProvincePreset[] = options.all
    ? [...PROVINCE_PRESETS]
    : options.provinces.map((slug) => {
        const preset = REGION_PRESETS[slug];
        if (!preset) throw new Error(`Provinsi tidak dikenal: ${slug}`);
        return preset as ProvincePreset;
      });

  const succeeded: string[] = [];
  const failed: Array<{ slug: string; message: string }> = [];

  for (let i = 0; i < provinces.length; i++) {
    const province = provinces[i];
    log(`[${i + 1}/${provinces.length}] ${province.name} (${province.slug})`);
    try {
      await processProvinceImpl({ province, options });
      succeeded.push(province.slug);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failed.push({ slug: province.slug, message });
      errorLog(`  GAGAL ${province.slug}: ${message}`);
      if (options.failFast) break;
    }
  }

  log(
    `Ringkasan: ${succeeded.length} provinsi berhasil, ${failed.length} gagal.`
  );
  if (failed.length > 0) {
    log(
      `Provinsi gagal: ${failed.map((item) => `${item.slug} (${item.message})`).join("; ")}`
    );
  }
  return { succeeded, failed };
}

async function main(): Promise<void> {
  const options = parseNationalFetchArgs(process.argv.slice(2));
  if (options.help) {
    printNationalFetchHelp();
    return;
  }
  const result = await runNationalFetch(options);
  if (result.failed.length > 0) {
    process.exitCode = 1;
  }
}

const isDirectRun = (() => {
  const entry = process.argv[1];
  if (!entry) return false;
  const current = path.resolve(fileURLToPath(import.meta.url));
  const invoked = path.resolve(entry);
  return process.platform === "win32"
    ? current.toLowerCase() === invoked.toLowerCase()
    : current === invoked;
})();

if (isDirectRun) {
  main().catch((error) => {
    console.error(
      error instanceof Error
        ? error.message
        : "Pengambilan data OSM nasional gagal karena kesalahan tak terduga."
    );
    process.exitCode = 1;
  });
}
