"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  parseVoiceConciergeCommand,
  type ParsedVoiceCommand,
} from "@/lib/voice-concierge";
import { useVoiceGuide } from "./VoiceGuideProvider";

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

export function executeSharedGlobalVoiceCommand(input: {
  cmd: ParsedVoiceCommand;
  router: ReturnType<typeof useRouter>;
  speak: (text: string, options?: { force?: boolean }) => void;
  stop: () => void;
  toggleEnabled: () => void;
}): boolean {
  const { cmd, router, speak, stop, toggleEnabled } = input;

  if (cmd.action === "stop_speaking") {
    stop();
    return true;
  }

  if (cmd.action === "toggle_voice_guide") {
    toggleEnabled();
    return true;
  }

  if (cmd.action === "go_back") {
    speak(cmd.summaryText, { force: true });
    router.back();
    return true;
  }

  if (cmd.action === "navigate" && cmd.targetPath) {
    speak(cmd.summaryText, { force: true });
    router.push(cmd.targetPath);
    return true;
  }

  if (cmd.action === "open_route") {
    speak(cmd.summaryText, { force: true });
    router.push(`/route${cmd.profile ? `?profile=${cmd.profile}` : ""}`);
    return true;
  }

  if (cmd.action === "scroll") {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const behavior: ScrollBehavior = reduced ? "auto" : "smooth";
    if (cmd.scrollDirection === "top") {
      window.scrollTo({ top: 0, behavior });
    } else if (cmd.scrollDirection === "up") {
      window.scrollBy({ top: -Math.round(window.innerHeight * 0.72), behavior });
    } else {
      window.scrollBy({ top: Math.round(window.innerHeight * 0.72), behavior });
    }
    speak(cmd.summaryText, { force: true });
    return true;
  }

  if (cmd.action === "read_page") {
    const readBtn = document.querySelector<HTMLButtonElement>(
      '[data-voice-read-page="true"]'
    );
    if (readBtn) {
      readBtn.click();
      return true;
    }
    const h1 = document.querySelector("h1")?.textContent?.trim();
    const firstPara = document.querySelector("main p")?.textContent?.trim();
    const fallbackText = [h1, firstPara].filter(Boolean).join(". ");
    speak(
      fallbackText || "Halaman AksesKu aktif. Sebutkan perintah seperti buka peta atau buka rencana rute.",
      { force: true }
    );
    return true;
  }

  if (cmd.action === "page_action" && cmd.pageAction) {
    const target = document.querySelector<HTMLElement>(
      `[data-voice-action="${cmd.pageAction}"]`
    );
    if (target) {
      target.click();
      target.focus();
      speak(cmd.summaryText, { force: true });
    } else {
      speak(
        "Aksi ini hanya tersedia di halaman detail fasilitas. Buka salah satu tempat di peta terlebih dahulu.",
        { force: true }
      );
    }
    return true;
  }

  return false;
}

/**
 * Kendali Suara Global (hands-free) untuk seluruh halaman non-/map.
 * Di /map, tombol mikrofon & pintasan Alt+M ditangani langsung oleh
 * VoiceConciergeButton agar terintegrasi dengan filter & kamera peta.
 */
export function GlobalVoiceControl() {
  const pathname = usePathname();
  const router = useRouter();
  const { speak, stop, toggleEnabled } = useVoiceGuide();

  const [listening, setListening] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [textModeOpen, setTextModeOpen] = useState(false);
  const [textInput, setTextInput] = useState("");
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const isMapPage = pathname === "/map";

  const handleParsedCommand = useCallback(
    (cmd: ParsedVoiceCommand) => {
      const handled = executeSharedGlobalVoiceCommand({
        cmd,
        router,
        speak,
        stop,
        toggleEnabled,
      });
      if (handled) return;

      // Perintah pencarian lokasi atau layer peta dari halaman mana saja -> pindah ke /map
      const params = new URLSearchParams();
      if (cmd.profile) params.set("profile", cmd.profile);
      if (cmd.category) params.set("category", cmd.category);
      if (cmd.query) params.set("q", cmd.query);
      params.set("voice", "1");
      speak(`${cmd.summaryText} Membuka peta.`, { force: true });
      router.push(`/map?${params.toString()}`);
    },
    [router, speak, stop, toggleEnabled]
  );

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Abaikan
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
      setTextModeOpen(true);
      setStatusText(
        "Browser belum mendukung mikrofon suara. Ketik perintah navigasi di bawah."
      );
      return;
    }

    const recognition = new Ctor();
    recognition.lang = "id-ID";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setListening(true);
      setStatusText(
        'Mendengarkan… coba: "Buka peta", "Bacakan halaman ini", atau "Unduh PDF"'
      );
    };

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim() ?? "";
      setListening(false);
      if (!transcript) {
        setStatusText("Suara tidak tertangkap. Ulangi perintahmu.");
        return;
      }
      const parsed = parseVoiceConciergeCommand(transcript);
      setStatusText(`“${transcript}” → ${parsed.summaryText}`);
      handleParsedCommand(parsed);
    };

    recognition.onerror = (event) => {
      setListening(false);
      if (event.error === "not-allowed") {
        setStatusText(
          "Izin mikrofon ditolak browser. Gunakan kotak perintah teks di sebelah."
        );
        setTextModeOpen(true);
      } else {
        setStatusText("Mikrofon tidak menangkap suara. Coba ulangi.");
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
      setStatusText("Gagal mengaktifkan mikrofon.");
    }
  }, [handleParsedCommand, listening, stopListening]);

  // Pintasan global Alt+M pada halaman non-/map
  useEffect(() => {
    if (isMapPage) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.altKey && e.key.toLowerCase() === "m") {
        e.preventDefault();
        startListening();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isMapPage, startListening]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
    };
  }, []);

  if (isMapPage) {
    return null;
  }

  function handleTextSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = textInput.trim();
    if (!cleaned) return;
    const parsed = parseVoiceConciergeCommand(cleaned);
    setStatusText(`“${cleaned}” → ${parsed.summaryText}`);
    setTextInput("");
    setTextModeOpen(false);
    handleParsedCommand(parsed);
  }

  return (
    <div
      data-voice-skip="true"
      className="fixed bottom-4 right-4 z-[600] flex max-w-[320px] flex-col items-end gap-2"
    >
      {statusText && (
        <div
          aria-live="polite"
          className="flex items-start gap-2 rounded-card border border-line-strong bg-surface/95 px-3 py-2 text-xs font-bold text-ink shadow-float backdrop-blur-xs"
        >
          <span className="flex-1">{statusText}</span>
          <button
            type="button"
            onClick={() => setStatusText(null)}
            aria-label="Tutup notifikasi suara"
            className="text-ink-muted hover:text-ink"
          >
            ×
          </button>
        </div>
      )}

      {textModeOpen && (
        <form
          onSubmit={handleTextSubmit}
          className="flex w-full gap-1.5 rounded-card border border-line-strong bg-surface p-2 shadow-float"
        >
          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Mis. Buka peta / Bacakan halaman / Unduh PDF"
            aria-label="Ketik perintah suara global"
            className="min-h-10 min-w-0 flex-1 rounded-control border border-line-strong bg-canvas px-2.5 text-xs text-ink"
          />
          <button
            type="submit"
            className="min-h-10 rounded-control bg-primary px-3 text-xs font-bold text-white hover:bg-primary-hover"
          >
            OK
          </button>
        </form>
      )}

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setTextModeOpen((v) => !v)}
          aria-expanded={textModeOpen}
          aria-label="Ketik perintah suara global"
          title="Ketik perintah suara (alternatif mikrofon)"
          className="inline-flex h-12 w-11 items-center justify-center rounded-pill border border-line-strong bg-surface text-xs font-bold text-ink shadow-float hover:bg-canvas"
        >
          Aa
        </button>

        <button
          type="button"
          onClick={startListening}
          aria-pressed={listening}
          aria-label={
            listening
              ? "Hentikan kendali suara global"
              : "Kendali Suara Global (Alt+M)"
          }
          className={`inline-flex min-h-12 items-center gap-2 rounded-pill border-2 px-4 text-sm font-bold shadow-float transition-colors ${
            listening
              ? "border-score-hard bg-score-hard text-white"
              : "border-primary bg-primary text-white hover:bg-primary-hover"
          }`}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <rect
              x="9"
              y="2.5"
              width="6"
              height="11"
              rx="3"
              stroke="currentColor"
              strokeWidth="2.2"
            />
            <path
              d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3.5M8.5 21.5h7"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
          <span className="hidden sm:inline">
            {listening ? "Mendengarkan…" : "Perintah Suara"}
          </span>
        </button>
      </div>
    </div>
  );
}
