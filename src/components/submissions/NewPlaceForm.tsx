"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { proposePlace } from "@/actions/places";
import {
  Button,
  SelectField,
  StatusPill,
  TextField,
  TextareaField,
  ToastAlert,
} from "@/components/ui";

const LocationPickerMap = dynamic(
  () =>
    import("@/components/map/LocationPickerMap").then((mod) => ({
      default: mod.LocationPickerMap,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-canvas text-sm font-bold text-ink-muted">
        Memuat peta pemilih lokasi…
      </div>
    ),
  }
);

type CategoryOption = {
  id: string;
  slug: string;
  name: string;
};

export function NewPlaceForm() {
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);

  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [address, setAddress] = useState("");
  const [latText, setLatText] = useState("-6.017400");
  const [lngText, setLngText] = useState("106.053800");
  const [locating, setLocating] = useState(false);
  const [geoStatus, setGeoStatus] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [createdPlace, setCreatedPlace] = useState<{
    placeId: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/categories", { signal: controller.signal })
      .then((res) => res.json())
      .then((json: { data?: CategoryOption[] }) => {
        if (!controller.signal.aborted) {
          setCategories(json.data ?? []);
          setLoadingCategories(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLoadingCategories(false);
        }
      });
    return () => controller.abort();
  }, []);

  const parsedLat = Number(latText);
  const parsedLng = Number(lngText);
  const validLat =
    latText.trim() !== "" &&
    Number.isFinite(parsedLat) &&
    parsedLat >= -90 &&
    parsedLat <= 90
      ? parsedLat
      : null;
  const validLng =
    lngText.trim() !== "" &&
    Number.isFinite(parsedLng) &&
    parsedLng >= -180 &&
    parsedLng <= 180
      ? parsedLng
      : null;

  function handleMapPick(coords: { lat: number; lng: number }) {
    setLatText(coords.lat.toFixed(6));
    setLngText(coords.lng.toFixed(6));
    setGeoStatus(
      `Titik peta diperbarui ke ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}.`
    );
    if (fieldErrors.lat || fieldErrors.lng) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.lat;
        delete next.lng;
        return next;
      });
    }
  }

  function handleUseMyLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoStatus(
        "Browser ini tidak mendukung deteksi lokasi GPS. Silakan klik peta atau isi koordinat manual."
      );
      return;
    }

    setLocating(true);
    setGeoStatus("Mencari lokasi GPS kamu…");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextLat = Number(position.coords.latitude.toFixed(6));
        const nextLng = Number(position.coords.longitude.toFixed(6));
        setLatText(nextLat.toFixed(6));
        setLngText(nextLng.toFixed(6));
        setGeoStatus(
          `Lokasi ditemukan: ${nextLat.toFixed(5)}, ${nextLng.toFixed(5)}.`
        );
        setLocating(false);
      },
      (err) => {
        const msg =
          err.code === err.PERMISSION_DENIED
            ? "Izin lokasi ditolak. Aktifkan izin lokasi browser atau pilih titik langsung di peta."
            : "Gagal mendeteksi lokasi GPS. Silakan klik peta atau ketik koordinat manual.";
        setGeoStatus(msg);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 }
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      const result = await proposePlace({
        name,
        categoryId,
        address: address.trim() || undefined,
        lat: Number(latText),
        lng: Number(lngText),
      });

      if (!result.ok) {
        setFormError(result.error.message);
        setFieldErrors(result.error.fieldErrors ?? {});
        return;
      }

      setCreatedPlace({
        placeId: result.data.placeId,
        message: result.message,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setFormError(
        "Gagal mengirim pengajuan lokasi. Periksa koneksi lalu coba lagi."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (createdPlace) {
    return (
      <div className="space-y-5 rounded-card border-2 border-score-very bg-surface p-6">
        <StatusPill status="pending" />
        <div className="space-y-2">
          <h2 className="font-display text-2xl font-bold text-ink">
            Pengajuan lokasi terkirim
          </h2>
          <p className="max-w-prose text-base text-ink-muted">
            {createdPlace.message}
          </p>
        </div>
        <div className="flex flex-wrap gap-3 pt-1">
          <Link
            href="/me/submissions"
            className="inline-flex min-h-12 items-center rounded-control bg-primary px-5 text-base font-bold text-white hover:bg-primary-hover"
          >
            Lihat pengajuan saya
          </Link>
          <Link
            href="/map"
            className="inline-flex min-h-12 items-center rounded-control border-2 border-primary bg-surface px-5 text-base font-bold text-primary hover:bg-primary-tint"
          >
            Kembali ke peta
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 rounded-card border border-line bg-surface p-5 sm:p-6"
      noValidate
    >
      {formError && (
        <ToastAlert
          tone="error"
          title="Pengajuan lokasi belum berhasil"
          onClose={() => setFormError(null)}
        >
          {formError}
        </ToastAlert>
      )}

      <TextField
        id="place-name"
        name="name"
        label="Nama fasilitas publik"
        placeholder="Mis. Puskesmas Kecamatan Contoh"
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={fieldErrors.name?.[0]}
        disabled={submitting}
        required
      />

      <SelectField
        id="place-category"
        name="categoryId"
        label="Kategori fasilitas"
        placeholder={
          loadingCategories ? "Memuat kategori..." : "Pilih kategori fasilitas"
        }
        options={categories.map((c) => ({ value: c.id, label: c.name }))}
        value={categoryId}
        onChange={(e) => setCategoryId(e.target.value)}
        error={fieldErrors.categoryId?.[0]}
        disabled={submitting || loadingCategories}
        required
      />

      <TextareaField
        id="place-address"
        name="address"
        label="Alamat ringkas (opsional)"
        helpText="Nama jalan, kelurahan/kecamatan, atau patokan terdekat (maksimal 255 karakter)."
        placeholder="Jl. Contoh No. 12, Kecamatan Contoh"
        maxLength={255}
        value={address}
        onChange={(e) => setAddress(e.target.value)}
        error={fieldErrors.address?.[0]}
        disabled={submitting}
      />

      {/* Pemilih titik peta Leaflet */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-base font-bold text-ink">
              Pilih titik lokasi di peta
            </p>
            <p className="text-sm text-ink-muted">
              Klik peta, pakai tombol GPS saat berada di lokasi, atau ketik
              koordinat manual di bawah.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            loading={locating}
            loadingLabel="Mencari GPS..."
            disabled={submitting}
            onClick={handleUseMyLocation}
          >
            Gunakan lokasi saya
          </Button>
        </div>

        {geoStatus && (
          <p
            role="status"
            aria-live="polite"
            className="rounded-control border border-line bg-canvas px-3 py-2 text-sm text-ink"
          >
            {geoStatus}
          </p>
        )}

        <div className="h-[300px] w-full overflow-hidden rounded-card border border-line-strong">
          <LocationPickerMap
            lat={validLat}
            lng={validLng}
            onPick={handleMapPick}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            id="place-lat"
            name="lat"
            type="number"
            step="any"
            label="Lintang (latitude)"
            value={latText}
            onChange={(e) => setLatText(e.target.value)}
            error={fieldErrors.lat?.[0]}
            disabled={submitting}
            required
          />
          <TextField
            id="place-lng"
            name="lng"
            type="number"
            step="any"
            label="Bujur (longitude)"
            value={lngText}
            onChange={(e) => setLngText(e.target.value)}
            error={fieldErrors.lng?.[0]}
            disabled={submitting}
            required
          />
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-muted">
          Lokasi baru berstatus <strong className="text-ink">Menunggu moderasi</strong>{" "}
          dan belum tampil di peta sebelum disetujui admin.
        </p>
        <Button
          type="submit"
          loading={submitting}
          loadingLabel="Mengirim pengajuan..."
          className="shrink-0"
        >
          Kirim pengajuan lokasi
        </Button>
      </div>
    </form>
  );
}
