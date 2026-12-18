import fs from "node:fs";
import path from "node:path";
import { INITIAL_PLACE_CATEGORIES } from "../src/config/scoring";
import { haversineDistanceMeters } from "../src/server/moderation/geo";

export type SeedLocationRow = {
  lineNumber: number;
  name: string;
  category: string;
  address: string | null;
  lat: number;
  lng: number;
  source: "FIELD" | "OSM" | "SEED";
  isExample: boolean;
};

export type CsvValidationReport = {
  ok: boolean;
  rows: SeedLocationRow[];
  errors: string[];
  warnings: string[];
};

const REQUIRED_HEADERS = ["name", "category", "address", "lat", "lng", "source"] as const;
const VALID_CATEGORIES = new Set<string>(
  INITIAL_PLACE_CATEGORIES.map((c) => c.slug)
);
const VALID_SOURCES = new Set<string>(["FIELD", "OSM", "SEED"]);

/**
 * Parser CSV sederhana yang mendukung kolom bertanda kutip ganda ("...").
 */
export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function validateSeedLocationsCsv(csvPath: string): CsvValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const rows: SeedLocationRow[] = [];

  if (!fs.existsSync(csvPath)) {
    return {
      ok: false,
      rows: [],
      errors: [`File tidak ditemukan: ${csvPath}`],
      warnings: [],
    };
  }

  const raw = fs.readFileSync(csvPath, "utf-8");
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("#"));

  if (lines.length === 0) {
    return {
      ok: false,
      rows: [],
      errors: ["File CSV kosong."],
      warnings: [],
    };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const missingHeaders = REQUIRED_HEADERS.filter((h) => !headers.includes(h));
  if (missingHeaders.length > 0) {
    return {
      ok: false,
      rows: [],
      errors: [`Kolom wajib tidak ditemukan: ${missingHeaders.join(", ")}`],
      warnings: [],
    };
  }

  const idx = {
    name: headers.indexOf("name"),
    category: headers.indexOf("category"),
    address: headers.indexOf("address"),
    lat: headers.indexOf("lat"),
    lng: headers.indexOf("lng"),
    source: headers.indexOf("source"),
  };

  for (let i = 1; i < lines.length; i += 1) {
    const lineNumber = i + 1;
    const cols = parseCsvLine(lines[i]);

    const name = cols[idx.name]?.trim() ?? "";
    const category = cols[idx.category]?.trim().toLowerCase() ?? "";
    const address = cols[idx.address]?.trim() || null;
    const lat = Number(cols[idx.lat]);
    const lng = Number(cols[idx.lng]);
    const source = (cols[idx.source]?.trim().toUpperCase() ?? "") as
      | "FIELD"
      | "OSM"
      | "SEED";

    let rowValid = true;

    if (!name || name.length > 150) {
      errors.push(`Baris ${lineNumber}: 'name' wajib diisi (maks 150 karakter).`);
      rowValid = false;
    }

    if (!VALID_CATEGORIES.has(category)) {
      errors.push(
        `Baris ${lineNumber}: kategori '${category}' tidak dikenal. Gunakan salah satu: ${Array.from(VALID_CATEGORIES).join(", ")}.`
      );
      rowValid = false;
    }

    if (address && address.length > 255) {
      errors.push(`Baris ${lineNumber}: 'address' maksimal 255 karakter.`);
      rowValid = false;
    }

    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      errors.push(`Baris ${lineNumber}: 'lat' tidak valid (${cols[idx.lat]}).`);
      rowValid = false;
    }

    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      errors.push(`Baris ${lineNumber}: 'lng' tidak valid (${cols[idx.lng]}).`);
      rowValid = false;
    }

    if (!VALID_SOURCES.has(source)) {
      errors.push(
        `Baris ${lineNumber}: 'source' harus FIELD, OSM, atau SEED (ditemukan: '${source}').`
      );
      rowValid = false;
    }

    if (rowValid) {
      const isExample = name.toUpperCase().includes("[CONTOH");
      if (isExample) {
        warnings.push(
          `Baris ${lineNumber}: '${name}' adalah baris contoh fiktif (akan dilewati saat impor produksi).`
        );
      }

      // Cek duplikat nama atau jarak terlalu dekat (< 30 m)
      for (const prev of rows) {
        if (prev.name.toLowerCase() === name.toLowerCase()) {
          errors.push(
            `Baris ${lineNumber}: duplikat nama '${name}' (sama dengan baris ${prev.lineNumber}).`
          );
          rowValid = false;
        } else {
          const dist = haversineDistanceMeters(prev.lat, prev.lng, lat, lng);
          if (dist < 30) {
            warnings.push(
              `Baris ${lineNumber}: '${name}' berjarak hanya ${dist} m dari '${prev.name}' (baris ${prev.lineNumber}) — periksa kemungkinan duplikat.`
            );
          }
        }
      }

      if (rowValid) {
        rows.push({
          lineNumber,
          name,
          category,
          address,
          lat,
          lng,
          source,
          isExample,
        });
      }
    }
  }

  return {
    ok: errors.length === 0,
    rows,
    errors,
    warnings,
  };
}

const isDirectRun = process.argv[1]?.endsWith("validate-seed-locations.ts");
if (isDirectRun) {
  const targetPath = path.resolve(
    process.cwd(),
    process.argv[2] ?? "docs/seed-locations.csv"
  );
  const report = validateSeedLocationsCsv(targetPath);

  console.log(`Memeriksa: ${targetPath}`);
  console.log(
    `Total baris valid: ${report.rows.length} (contoh fiktif: ${report.rows.filter((r) => r.isExample).length})`
  );

  for (const w of report.warnings) {
    console.warn(`⚠ ${w}`);
  }
  for (const e of report.errors) {
    console.error(`✖ ${e}`);
  }

  if (!report.ok) {
    process.exit(1);
  }
  console.log("✔ Validasi CSV lokasi lulus.");
}
