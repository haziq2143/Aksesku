import Link from "next/link";
import {
  Button,
  ChevronLeftIcon,
  SelectField,
  TextField,
  TextareaField,
} from "@/components/ui";
import { INITIAL_PLACE_CATEGORIES } from "@/config/scoring";

export default function NewPlacePage() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-5 py-10 sm:px-8 lg:py-14">
      <Link
        href="/map"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-2.5 text-base font-bold text-primary hover:bg-primary-tint"
      >
        <ChevronLeftIcon size={18} />
        <span>Kembali ke peta</span>
      </Link>

      <div className="rounded-[26px] bg-[#17352c] px-6 py-8 text-white sm:px-9">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#a9d3c1]">
          Pengajuan lokasi
        </p>
        <h1 className="mt-3 font-display text-4xl font-bold leading-tight">
          Ajukan lokasi baru
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-7 text-white/75">
          Lokasi yang kamu ajukan akan diperiksa admin terlebih dahulu sebelum
          tampil di peta publik.
        </p>
      </div>

      <form className="space-y-5 rounded-[24px] border border-line bg-surface p-5 shadow-sm sm:p-7">
        <TextField
          id="place-name"
          name="name"
          label="Nama fasilitas publik"
          placeholder="Mis. Puskesmas Kecamatan Contoh"
          required
        />

        <SelectField
          id="place-category"
          name="categoryId"
          label="Kategori"
          placeholder="Pilih kategori fasilitas"
          options={INITIAL_PLACE_CATEGORIES.map((c) => ({
            value: c.slug,
            label: c.name,
          }))}
          required
        />

        <TextareaField
          id="place-address"
          name="address"
          label="Alamat ringkas (opsional)"
          placeholder="Nama jalan, kelurahan/kecamatan, atau patokan terdekat"
        />

        <div className="rounded-card border border-dashed border-line-strong bg-canvas p-4">
          <p className="text-sm font-bold text-ink">Titik lokasi di peta</p>
          <p className="mt-1 text-sm text-ink-muted">
            Pemilih titik klik peta Leaflet akan dihubungkan pada tahap form
            kontribusi (`feat/fe-contribute-form`).
          </p>
        </div>

        <Button type="submit" disabled className="w-full sm:w-auto">
          Kirim pengajuan lokasi
        </Button>
      </form>
    </div>
  );
}
