"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  parseVoiceConciergeCommand,
  type ParsedVoiceCommand,
} from "@/lib/voice-concierge";
import { playVoiceChime } from "@/lib/voice-chime";
import { useVoiceGuide } from "@/components/a11y/VoiceGuideProvider";

type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onresult:
    | ((event: {
        results: ArrayLike<ArrayLike<{ transcript?: string }>>;
      }) => void)
    | null;
};

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function VoiceConciergeButton({
  onCommand,
  compact = false,
}: {
  onCommand: (command: ParsedVoiceCommand) => void;
  compact?: boolean;
}) {
  const { stop } = useVoiceGuide();
  const [listening, setListening] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [fallbackOpen, setFallbackOpen] = useState(false);
  const [fallbackText, setFallbackText] = useState("");
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Abaikan jika sudah berhenti
    }
    recognitionRef.current = null;
    setListening(false);
  }, []);

  const startListening = useCallback(() => {
    if (listening) {
      stopListening();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setFallbackOpen((v) => !v);
      setStatusText(
        "Browser ini belum mendukung mikrofon suara. Ketik perintah natural di bawah."
      );
      return;
    }

    // Hentikan suara web segera saat pengguna mengaktifkan mikrofon
    stop();

    const recognition = new Ctor();
    recognition.lang = "id-ID";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      playVoiceChime("wake");
      setListening(true);
      setStatusText(
        'Mendengarkan… contoh: "Carikan rumah sakit di Cilegon buat kursi roda"'
      );
    };

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim() ?? "";
      setListening(false);
      if (!transcript) {
        setStatusText("Suara belum tertangkap jelas. Coba ulangi lagi.");
        return;
      }
      playVoiceChime("confirm");
      const parsed = parseVoiceConciergeCommand(transcript);
      setStatusText(`“${transcript}” → ${parsed.summaryText}`);
      onCommand(parsed);
    };

    recognition.onerror = (event) => {
      setListening(false);
      if (event.error === "not-allowed") {
        setStatusText(
          "Izin mikrofon ditolak browser. Aktifkan izin mic atau gunakan kotak perintah teks."
        );
        setFallbackOpen(true);
      } else if (event.error === "no-speech") {
        setStatusText("Tidak ada suara terdeteksi. Klik mikrofon lalu bicara.");
      } else {
        setStatusText("Mikrofon sedang sibuk. Coba lagi atau ketik perintah.");
      }
    };

    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setListening(false);
      setStatusText("Gagal menyalakan mikrofon. Coba ulangi.");
    }
  }, [listening, onCommand, stop, stopListening]);

  // Pintasan global Alt+M untuk langsung memicu asisten suara tanpa klik
  useEffect(() => {
    if (compact) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.altKey && e.key.toLowerCase() === "m") {
        e.preventDefault();
        startListening();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [compact, startListening]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
    };
  }, []);

  function handleFallbackSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = fallbackText.trim();
    if (!cleaned) return;
    const parsed = parseVoiceConciergeCommand(cleaned);
    setStatusText(`“${cleaned}” → ${parsed.summaryText}`);
    setFallbackText("");
    setFallbackOpen(false);
    onCommand(parsed);
  }

  if (compact) {
    return (
      <button
        type="button"
        onClick={startListening}
        aria-pressed={listening}
        aria-label={
          listening
            ? "Hentikan asisten suara mikrofon"
            : "Cari dengan suara (Asisten Suara)"
        }
        title="Cari dengan suara (Asisten Suara)"
        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control border transition-colors ${
          listening
            ? "border-score-hard bg-score-hard text-white"
            : "border-primary bg-primary-tint text-primary hover:bg-primary hover:text-white"
        }`}
      >
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="9" y="2.5" width="6" height="11" rx="3" stroke="currentColor" strokeWidth="2.2" />
          <path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3.5M8.5 21.5h7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </button>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={startListening}
          aria-pressed={listening}
          className={`inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-control border-2 px-3.5 text-sm font-bold transition-colors ${
            listening
              ? "border-score-hard bg-score-hard text-white"
              : "border-primary bg-primary text-white hover:bg-primary-hover"
          }`}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="9" y="2.5" width="6" height="11" rx="3" stroke="currentColor" strokeWidth="2.2" />
            <path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3.5M8.5 21.5h7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
          <span>
            {listening
              ? "Mendengarkan… (Klik selesai)"
              : "Cari dengan Suara (Alt+M)"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setFallbackOpen((v) => !v)}
          aria-expanded={fallbackOpen}
          aria-label="Ketik perintah asisten suara"
          title="Ketik perintah natural (alternatif mikrofon)"
          className="inline-flex h-12 w-11 shrink-0 items-center justify-center rounded-control border border-line-strong bg-surface text-xs font-bold text-ink hover:bg-canvas"
        >
          Aa
        </button>
      </div>

      {statusText && (
        <p
          aria-live="polite"
          className="rounded-control border border-line bg-canvas px-3 py-2 text-xs font-bold text-ink"
        >
          {statusText}
        </p>
      )}

      {fallbackOpen && (
        <form
          onSubmit={handleFallbackSubmit}
          className="flex gap-1.5 rounded-control border border-line bg-canvas p-2"
        >
          <input
            type="text"
            value={fallbackText}
            onChange={(e) => setFallbackText(e.target.value)}
            placeholder="Mis. cari rumah sakit di Cilegon buat kursi roda"
            aria-label="Ketik perintah asisten suara"
            className="min-h-10 min-w-0 flex-1 rounded-control border border-line-strong bg-surface px-2.5 text-xs text-ink"
          />
          <button
            type="submit"
            className="min-h-10 rounded-control bg-primary px-3 text-xs font-bold text-white hover:bg-primary-hover"
          >
            Jalankan
          </button>
        </form>
      )}
    </div>
  );
}
