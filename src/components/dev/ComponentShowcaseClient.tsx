"use client";

import { useState } from "react";
import type { AnswerApiValue, ProfileApiCode } from "@/config/scoring";
import {
  Button,
  CategoryBar,
  ChecklistItem,
  DataQualityNote,
  EmptyState,
  PlaceListItem,
  ProfileSwitcher,
  ScoreBadge,
  SelectField,
  StatusPill,
  TextField,
  TextareaField,
  ToastAlert,
} from "@/components/ui";

export function ComponentShowcaseClient() {
  const [profile, setProfile] = useState<ProfileApiCode>("wheelchair");
  const [selectedPlace, setSelectedPlace] = useState("contoh-1");
  const [answerA1, setAnswerA1] = useState<AnswerApiValue | "">("yes");
  const [answerD1, setAnswerD1] = useState<AnswerApiValue | "">("");
  const [showToast, setShowToast] = useState(true);

  return (
    <div className="mx-auto max-w-4xl space-y-10 px-4 py-8">
      <div className="space-y-2 border-b border-line pb-4">
        <h1 className="font-display text-[28px] font-bold leading-tight text-ink">
          Sistem Desain AksesKu (Development Only)
        </h1>
        <p className="max-w-prose text-base text-ink-muted">
          Halaman tinjauan komponen UI berdasarkan <code>docs/DESIGN.md</code>.
          Gunakan layar 360px dan navigasi keyboard (Tab / Space / panah) untuk
          memeriksa fokus, kontras, dan target sentuh minimal 44px.
        </p>
      </div>

      {/* 1. ProfileSwitcher */}
      <section className="space-y-4">
        <h2 className="font-display text-[23px] font-bold text-ink">
          1. ProfileSwitcher
        </h2>
        <div className="rounded-card border border-line bg-surface p-4">
          <ProfileSwitcher value={profile} onChange={setProfile} />
          <p className="mt-3 text-sm text-ink-muted">
            Profil terpilih saat ini: <strong className="text-ink">{profile}</strong>
          </p>
        </div>
      </section>

      {/* 2. ScoreBadge */}
      <section className="space-y-4">
        <h2 className="font-display text-[23px] font-bold text-ink">
          2. ScoreBadge (solid, tint, unavailable)
        </h2>
        <div className="space-y-4 rounded-card border border-line bg-surface p-4">
          <div className="space-y-2">
            <p className="text-sm font-bold text-ink">Varian solid (peta/panel)</p>
            <div className="flex flex-wrap gap-2">
              <ScoreBadge score={86} variant="solid" size="lg" />
              <ScoreBadge score={68} variant="solid" />
              <ScoreBadge score={46} variant="solid" />
              <ScoreBadge score={25} variant="solid" />
              <ScoreBadge score={null} variant="solid" />
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-bold text-ink">
              Varian tint (daftar — teks selalu --ink)
            </p>
            <div className="flex flex-wrap gap-2">
              <ScoreBadge score={86} variant="tint" />
              <ScoreBadge score={68} variant="tint" />
              <ScoreBadge score={46} variant="tint" />
              <ScoreBadge score={25} variant="tint" />
              <ScoreBadge score={null} variant="tint" />
            </div>
          </div>
        </div>
      </section>

      {/* 3. DataQualityNote */}
      <section className="space-y-4">
        <h2 className="font-display text-[23px] font-bold text-ink">
          3. DataQualityNote
        </h2>
        <div className="grid gap-4 rounded-card border border-line bg-surface p-4 sm:grid-cols-3">
          <div className="space-y-2">
            <p className="text-sm font-bold text-ink">Data memadai</p>
            <DataQualityNote
              scoreAvailable={true}
              contributorCount={4}
              completeness={0.88}
              lastUpdated="2026-12-12T10:00:00+07:00"
              dataLimited={false}
            />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-bold text-ink">Data terbatas</p>
            <DataQualityNote
              scoreAvailable={true}
              contributorCount={1}
              completeness={0.3}
              lastUpdated="2026-12-15T10:00:00+07:00"
              dataLimited={true}
            />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-bold text-ink">Belum tersedia</p>
            <DataQualityNote
              scoreAvailable={false}
              contributorCount={0}
              completeness={0}
              lastUpdated={null}
              dataLimited={true}
            />
          </div>
        </div>
      </section>

      {/* 4. PlaceListItem */}
      <section className="space-y-4">
        <h2 className="font-display text-[23px] font-bold text-ink">
          4. PlaceListItem (dipisah garis, tanpa bayangan)
        </h2>
        <div className="overflow-hidden rounded-card border border-line bg-surface">
          <PlaceListItem
            id="contoh-1"
            name="Tempat Contoh 1"
            categoryName="Rumah sakit dan puskesmas"
            score={82}
            dataLimited={false}
            contributorCount={4}
            selected={selectedPlace === "contoh-1"}
            onSelect={setSelectedPlace}
          />
          <PlaceListItem
            id="contoh-2"
            name="Tempat Contoh 2"
            categoryName="Kampus dan sekolah"
            score={64}
            dataLimited={true}
            contributorCount={1}
            selected={selectedPlace === "contoh-2"}
            onSelect={setSelectedPlace}
          />
          <PlaceListItem
            id="contoh-3"
            name="Tempat Contoh 3"
            categoryName="Stasiun, terminal, dan halte"
            score={null}
            dataLimited={true}
            contributorCount={0}
            selected={selectedPlace === "contoh-3"}
            onSelect={setSelectedPlace}
          />
        </div>
      </section>

      {/* 5. CategoryBar */}
      <section className="space-y-4">
        <h2 className="font-display text-[23px] font-bold text-ink">
          5. CategoryBar (A–F)
        </h2>
        <div className="space-y-3 rounded-card border border-line bg-surface p-4">
          <CategoryBar code="A" name="Akses masuk" score={88} />
          <CategoryBar code="B" name="Pergerakan dalam bangunan" score={65} />
          <CategoryBar code="C" name="Toilet" score={45} />
          <CategoryBar code="D" name="Navigasi dan informasi" score={28} />
          <CategoryBar code="E" name="Parkir dan drop-off" score={null} />
        </div>
      </section>

      {/* 6. ChecklistItem */}
      <section className="space-y-4">
        <h2 className="font-display text-[23px] font-bold text-ink">
          6. ChecklistItem (normal & error)
        </h2>
        <div className="space-y-4">
          <ChecklistItem
            code="A1"
            label="Jalur tanpa tangga atau ramp landai"
            helpText="Tersedia jalur masuk tanpa anak tangga atau ramp landai yang aman dilalui kursi roda."
            value={answerA1}
            onChange={setAnswerA1}
          />
          <ChecklistItem
            code="D1"
            label="Guiding block menerus"
            helpText="Tersedia ubin pemandu yang menyambung menuju pintu atau resepsionis."
            value={answerD1}
            onChange={setAnswerD1}
            error="Pilih salah satu jawaban, atau 'Tidak tahu'."
          />
        </div>
      </section>

      {/* 7. StatusPill & Button */}
      <section className="space-y-4">
        <h2 className="font-display text-[23px] font-bold text-ink">
          7. StatusPill & Button
        </h2>
        <div className="space-y-4 rounded-card border border-line bg-surface p-4">
          <div className="flex flex-wrap gap-2">
            <StatusPill status="pending" />
            <StatusPill status="approved" />
            <StatusPill status="rejected" />
            <StatusPill status="superseded" />
          </div>
          <div className="flex flex-wrap gap-3">
            <Button variant="primary">Kirim penilaian</Button>
            <Button variant="secondary">Lihat rincian</Button>
            <Button variant="danger-outline">Tolak</Button>
            <Button variant="primary" loading loadingLabel="Mengirim...">
              Kirim penilaian
            </Button>
            <Button variant="primary" disabled>
              Nonaktif
            </Button>
          </div>
        </div>
      </section>

      {/* 8. ToastAlert, EmptyState, FormFields */}
      <section className="space-y-4">
        <h2 className="font-display text-[23px] font-bold text-ink">
          8. ToastAlert, EmptyState & FormFields
        </h2>
        <div className="space-y-3">
          {showToast && (
            <ToastAlert
              tone="success"
              title="Penilaian terkirim"
              onClose={() => setShowToast(false)}
            >
              Admin akan memeriksanya sebelum memengaruhi skor.
            </ToastAlert>
          )}
          <ToastAlert tone="error" title="Ada 2 item yang belum dijawab">
            Periksa kembali isian yang ditandai di bawah.
          </ToastAlert>
        </div>

        <EmptyState
          title="Tidak ada tempat untuk pencarian ini"
          description="Coba ganti profil kebutuhan atau hapus kata kunci pencarian."
          action={<Button variant="secondary">Reset pencarian</Button>}
        />

        <div className="grid gap-4 rounded-card border border-line bg-surface p-4 sm:grid-cols-2">
          <TextField
            id="demo-place-name"
            label="Nama tempat"
            placeholder="Mis. Puskesmas Contoh"
            helpText="Gunakan nama resmi fasilitas publik."
          />
          <TextField
            id="demo-place-error"
            label="Nama tempat (error)"
            defaultValue=""
            error="Nama tempat wajib diisi."
          />
          <SelectField
            id="demo-category"
            label="Kategori"
            placeholder="Pilih kategori"
            options={[
              { value: "rumah-sakit", label: "Rumah sakit dan puskesmas" },
              { value: "kampus", label: "Kampus dan sekolah" },
            ]}
          />
          <TextareaField
            id="demo-notes"
            label="Catatan (opsional)"
            placeholder="Tambahkan keterangan akses masuk atau hambatan yang ditemui."
          />
        </div>
      </section>
    </div>
  );
}
