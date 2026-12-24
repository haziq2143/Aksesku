"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  extractWakeWordCommand,
  isLikelyTtsEcho,
  parseVoiceConciergeCommand,
  type ParsedVoiceCommand,
} from "@/lib/voice-concierge";
import { playVoiceChime } from "@/lib/voice-chime";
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
        resultIndex?: number;
        results: ArrayLike<
          ArrayLike<{ transcript?: string }> & { isFinal?: boolean }
        >;
      }) => void)
    | null;
};

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

const STANDBY_STORAGE_KEY = "aksesku_voice_standby_enabled";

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
      fallbackText ||
        "Halaman AksesKu aktif. Sebutkan perintah seperti buka peta atau buka rencana rute.",
      { force: true }
    );
    return true;
  }

  if (cmd.action === "set_profile" && cmd.profile) {
    const profileBtn = document.querySelector<HTMLButtonElement>(
      `[data-voice-profile="${cmd.profile}"]`
    );
    if (profileBtn) {
      profileBtn.click();
      speak(cmd.summaryText, { force: true });
    } else {
      speak(
        "Pemilih profil tersedia di halaman Peta, Rincian Tempat, atau Rencana Rute.",
        { force: true }
      );
    }
    return true;
  }

  if (cmd.action === "add_stop_by_name" && cmd.query) {
    if (typeof window !== "undefined" && window.location.pathname === "/route") {
      window.dispatchEvent(
        new CustomEvent("aksesku:route-voice", { detail: cmd })
      );
      return true;
    }
    try {
      window.sessionStorage.setItem("aksesku_pending_route_query", cmd.query);
    } catch {
      // Abaikan
    }
    speak(
      `Membuka Rencana Rute dan mencari ${cmd.query} untuk ditambahkan.`,
      { force: true }
    );
    router.push("/route");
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
      const fallbackMap: Record<string, string> = {
        open_detail:
          "Pilih atau cari satu tempat di peta terlebih dahulu sebelum membuka rincian.",
        add_to_route:
          "Buka halaman detail tempat atau pilih satu lokasi di peta untuk menambahkannya ke rute.",
        open_google_maps:
          "Petunjuk arah Google Maps tersedia di halaman detail tempat atau setelah memilih minimal dua titik di Rencana Rute.",
        load_sample_route:
          "Contoh rute tersedia di halaman Rencana Rute. Ucapkan buka rencana rute terlebih dahulu.",
      };
      speak(
        fallbackMap[cmd.pageAction] ??
          "Aksi ini hanya tersedia di halaman detail fasilitas. Buka salah satu tempat di peta terlebih dahulu.",
        { force: true }
      );
    }
    return true;
  }

  return false;
}

/**
 * Kendali Suara Global + Mode Siaga Wake-Word ("Halo AksesKu" / "Oke AksesKu").
 * - Sekali dinyalakan, mikrofon menyimak secara pasif tanpa perlu klik lagi.
 * - Dilengkapi anti-echo (mengabaikan input saat TTS sedang berbicara).
 */
export function GlobalVoiceControl() {
  const pathname = usePathname();
  const router = useRouter();
  const { speaking, lastSpokenText, speak, stop, toggleEnabled } = useVoiceGuide();

  const [listening, setListening] = useState(false);
  const [standbyEnabled, setStandbyEnabled] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [textModeOpen, setTextModeOpen] = useState(false);
  const [textInput, setTextInput] = useState("");

  const oneShotRef = useRef<BrowserSpeechRecognition | null>(null);
  const standbyRef = useRef<BrowserSpeechRecognition | null>(null);
  const standbyWantedRef = useRef(false);
  const speakingRef = useRef(false);
  const lastSpokenTextRef = useRef("");
  const armedUntilRef = useRef<number>(0);

  const isMapPage = pathname === "/map";
  const isRoutePage = pathname === "/route";

  useEffect(() => {
    speakingRef.current = speaking;
  }, [speaking]);

  useEffect(() => {
    lastSpokenTextRef.current = lastSpokenText;
  }, [lastSpokenText]);

  // Izinkan halaman (/map atau /route) membuka jendela dengar singkat (mis. menunggu jawaban "Ya" untuk saran "Apakah yang dimaksud")
  useEffect(() => {
    function onArmVoice(event: Event) {
      const custom = event as CustomEvent<{ durationMs?: number }>;
      const duration = custom.detail?.durationMs ?? 10000;
      armedUntilRef.current = Math.max(
        armedUntilRef.current,
        Date.now() + duration
      );
    }
    window.addEventListener("aksesku:voice-arm", onArmVoice);
    return () => window.removeEventListener("aksesku:voice-arm", onArmVoice);
  }, []);

  const disableStandby = useCallback(() => {
    standbyWantedRef.current = false;
    setStandbyEnabled(false);
    try {
      window.sessionStorage.removeItem(STANDBY_STORAGE_KEY);
    } catch {
      // Abaikan
    }
    try {
      standbyRef.current?.abort();
    } catch {
      // Abaikan
    }
    standbyRef.current = null;
  }, []);

  const handleParsedCommand = useCallback(
    (cmd: ParsedVoiceCommand) => {
      if (cmd.action === "stop_standby") {
        disableStandby();
        speak(cmd.summaryText, { force: true });
        return;
      }

      // Jika sedang di /map, delegasikan perintah peta & tempat langsung ke AccessibilityMapExplorer
      if (
        isMapPage &&
        (cmd.action === "search" ||
          cmd.action === "toggle_heatmap" ||
          cmd.action === "reset" ||
          cmd.action === "set_profile" ||
          cmd.action === "confirm_suggestion" ||
          (cmd.action === "page_action" &&
            (cmd.pageAction === "open_detail" ||
              cmd.pageAction === "add_to_route")))
      ) {
        window.dispatchEvent(
          new CustomEvent("aksesku:voice-command", { detail: cmd })
        );
        return;
      }

      // Jika sedang di /route, tangani pencarian, tambah tujuan, konfirmasi saran, dan kosongkan rute langsung di halaman /route (jangan lempar ke /map)
      if (
        isRoutePage &&
        (cmd.action === "search" ||
          cmd.action === "reset" ||
          cmd.action === "add_stop_by_name" ||
          cmd.action === "confirm_suggestion" ||
          (cmd.action === "page_action" && cmd.pageAction === "add_first_stop"))
      ) {
        window.dispatchEvent(
          new CustomEvent("aksesku:route-voice", { detail: cmd })
        );
        return;
      }

      if (cmd.action === "confirm_suggestion") {
        return;
      }

      const handled = executeSharedGlobalVoiceCommand({
        cmd,
        router,
        speak,
        stop,
        toggleEnabled,
      });
      if (handled) return;

      const params = new URLSearchParams();
      if (cmd.profile) params.set("profile", cmd.profile);
      if (cmd.category) params.set("category", cmd.category);
      if (cmd.query) params.set("q", cmd.query);
      params.set("voice", "1");
      speak(`${cmd.summaryText} Membuka peta.`, { force: true });
      router.push(`/map?${params.toString()}`);
    },
    [disableStandby, isMapPage, isRoutePage, router, speak, stop, toggleEnabled]
  );

  // Mesin pendengar pasif Wake-Word ("Halo AksesKu" / "Oke AksesKu")
  useEffect(() => {
    if (!standbyEnabled) {
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      return;
    }

    let cancelled = false;
    let restartTimer: number | null = null;

    const startLoop = () => {
      if (cancelled || !standbyWantedRef.current) return;

      const rec = new Ctor();
      rec.lang = "id-ID";
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        const startIdx = event.resultIndex ?? 0;
        for (let i = startIdx; i < event.results.length; i += 1) {
          const item = event.results[i];
          const transcript = item?.[0]?.transcript?.trim() ?? "";
          if (!transcript) continue;

          const isFinal = item.isFinal !== false;

          // Barge-In (Interupsi Suara): jika web sedang berbicara dan pengguna mulai bicara
          // (bukan gema TTS sendiri), langsung hentikan suara web dan dengarkan pengguna!
          if (speakingRef.current) {
            if (isLikelyTtsEcho(transcript, lastSpokenTextRef.current)) {
              continue;
            }
            stop();
            speakingRef.current = false;
            playVoiceChime("wake");
            armedUntilRef.current = Date.now() + 8000;
            setStatusText("Interupsi terdeteksi — mendengarkan perintahmu…");
            if (!isFinal) {
              return;
            }
          }

          if (!isFinal) continue;

          const wake = extractWakeWordCommand(transcript);
          if (wake.matched) {
            stop();
            if (wake.commandText.length > 0) {
              playVoiceChime("confirm");
              armedUntilRef.current = 0;
              const parsed = parseVoiceConciergeCommand(wake.commandText);
              setStatusText(`“${transcript}” → ${parsed.summaryText}`);
              handleParsedCommand(parsed);
            } else {
              // Hanya memanggil "Halo AksesKu" -> bunyi chime "ding-dong!" + jendela 8 detik
              playVoiceChime("wake");
              armedUntilRef.current = Date.now() + 8000;
              setStatusText('Mendengarkan perintahmu… (mis. "Buka peta")');
              window.setTimeout(() => {
                speak("Ya?", { force: true });
              }, 220);
            }
            return;
          }

          if (Date.now() <= armedUntilRef.current) {
            stop();
            playVoiceChime("confirm");
            armedUntilRef.current = 0;
            const parsed = parseVoiceConciergeCommand(transcript);
            setStatusText(`“${transcript}” → ${parsed.summaryText}`);
            handleParsedCommand(parsed);
            return;
          }
        }
      };

      rec.onerror = (event) => {
        if (
          event.error === "not-allowed" ||
          event.error === "service-not-allowed"
        ) {
          standbyWantedRef.current = false;
          setStandbyEnabled(false);
          setStatusText(
            "Izin mikrofon ditolak browser. Mode Siaga Halo AksesKu dimatikan."
          );
          setTextModeOpen(true);
        }
      };

      rec.onend = () => {
        standbyRef.current = null;
        if (!cancelled && standbyWantedRef.current) {
          restartTimer = window.setTimeout(startLoop, 450);
        }
      };

      standbyRef.current = rec;
      try {
        rec.start();
      } catch {
        restartTimer = window.setTimeout(startLoop, 1000);
      }
    };

    startLoop();

    return () => {
      cancelled = true;
      if (restartTimer !== null) {
        window.clearTimeout(restartTimer);
      }
      try {
        standbyRef.current?.abort();
      } catch {
        // Abaikan
      }
      standbyRef.current = null;
    };
  }, [standbyEnabled, handleParsedCommand, speak, stop]);

  const toggleStandby = useCallback(() => {
    if (standbyEnabled) {
      playVoiceChime("off");
      disableStandby();
      setStatusText("Mode Siaga Halo AksesKu dimatikan.");
      speak("Mode siaga Halo AksesKu dimatikan.", { force: true });
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setTextModeOpen(true);
      setStatusText(
        "Browser ini belum mendukung Mode Siaga suara. Gunakan tombol Aa untuk mengetik perintah."
      );
      return;
    }

    playVoiceChime("wake");
    standbyWantedRef.current = true;
    setStandbyEnabled(true);
    try {
      window.sessionStorage.setItem(STANDBY_STORAGE_KEY, "1");
    } catch {
      // Abaikan
    }
    setStatusText(
      'Mode Siaga aktif! Ucapkan "Halo AksesKu, buka peta" atau "Oke AksesKu, bacakan halaman ini".'
    );
    speak("Mode siaga aktif. Silakan bicara kapan saja.", { force: true });
  }, [disableStandby, speak, standbyEnabled]);

  const stopOneShot = useCallback(() => {
    try {
      oneShotRef.current?.stop();
    } catch {
      // Abaikan
    }
    oneShotRef.current = null;
    setListening(false);
  }, []);

  const startOneShot = useCallback(() => {
    if (listening) {
      stopOneShot();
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

    // Hentikan suara web segera saat pengguna menekan tombol Bicara / Alt+M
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
      playVoiceChime("confirm");
      const wake = extractWakeWordCommand(transcript);
      const effectiveText =
        wake.matched && wake.commandText ? wake.commandText : transcript;
      const parsed = parseVoiceConciergeCommand(effectiveText);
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
      oneShotRef.current = null;
    };

    oneShotRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setListening(false);
      setStatusText("Gagal mengaktifkan mikrofon.");
    }
  }, [handleParsedCommand, listening, stop, stopOneShot]);

  // Pintasan Alt+M pada halaman non-/map
  useEffect(() => {
    if (isMapPage) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.altKey && e.key.toLowerCase() === "m") {
        e.preventDefault();
        startOneShot();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isMapPage, startOneShot]);

  useEffect(() => {
    return () => {
      oneShotRef.current?.abort();
    };
  }, []);

  function handleTextSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = textInput.trim();
    if (!cleaned) return;
    const wake = extractWakeWordCommand(cleaned);
    const effective =
      wake.matched && wake.commandText ? wake.commandText : cleaned;
    const parsed = parseVoiceConciergeCommand(effective);
    setStatusText(`“${cleaned}” → ${parsed.summaryText}`);
    setTextInput("");
    setTextModeOpen(false);
    handleParsedCommand(parsed);
  }

  // Pada /map, hanya tampilkan pill ringkas "Siaga: Halo AksesKu" di kiri atas/kanan bawah
  // agar tidak bertabrakan dengan tombol Zoom/GPS peta
  if (isMapPage) {
    return (
      <div
        data-voice-skip="true"
        className="fixed bottom-4 left-1/2 z-[560] hidden -translate-x-1/2 items-center gap-2 lg:flex"
      >
        <button
          type="button"
          onClick={toggleStandby}
          aria-pressed={standbyEnabled}
          className={`inline-flex min-h-11 items-center gap-2 rounded-pill border-2 px-3.5 text-xs font-bold shadow-float transition-colors ${
            standbyEnabled
              ? "border-score-very bg-score-very text-white"
              : "border-line-strong bg-surface/95 text-ink hover:border-primary hover:bg-primary-tint"
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-2.5 w-2.5 rounded-full ${
              standbyEnabled ? "bg-white" : "bg-primary"
            }`}
          />
          <span>
            {standbyEnabled
              ? 'Siaga Aktif: "Halo AksesKu"'
              : 'Aktifkan "Halo AksesKu"'}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div
      data-voice-skip="true"
      className="fixed bottom-4 right-4 z-[600] flex max-w-[340px] flex-col items-end gap-2"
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
            placeholder='Mis. "Halo AksesKu, buka peta" / "Unduh PDF"'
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

      <div className="flex flex-wrap items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={toggleStandby}
          aria-pressed={standbyEnabled}
          title='Aktifkan mode siaga terus-menerus dengan kata panggil "Halo AksesKu"'
          className={`inline-flex min-h-12 items-center gap-1.5 rounded-pill border-2 px-3 text-xs font-bold shadow-float transition-colors ${
            standbyEnabled
              ? "border-score-very bg-score-very text-white"
              : "border-line-strong bg-surface text-ink hover:border-primary hover:bg-primary-tint"
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-2.5 w-2.5 rounded-full ${
              standbyEnabled ? "bg-white" : "bg-primary"
            }`}
          />
          <span>
            {standbyEnabled ? 'Siaga: "Halo AksesKu"' : '"Halo AksesKu"'}
          </span>
        </button>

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
          onClick={startOneShot}
          aria-pressed={listening}
          aria-label={
            listening
              ? "Hentikan kendali suara global"
              : "Perintah Suara Sekali Klik (Alt+M)"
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
            {listening ? "Mendengarkan…" : "Bicara"}
          </span>
        </button>
      </div>
    </div>
  );
}
