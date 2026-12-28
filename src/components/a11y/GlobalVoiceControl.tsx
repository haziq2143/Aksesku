"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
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

const INCOMPLETE_COMMAND_PREFIX_REGEX =
  /^(?:tolong|coba|mohon|bisa|mau|ingin|pengen|buka|bukain|bukakan|lihat|cek|tampilkan|tunjukkan|cari|carikan|cariin|temukan|tambah|tambahkan|tambahin|masukkan|masukin|pilih|ganti|ubah|pindah|aktifkan|nyalakan|matikan|hentikan|tutup|rute|pergi|arahkan|ke|dari|menuju|ke arah|buka tempat|ganti profil)$/i;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function isMobileDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

function findInteractiveElementByVoiceLabel(query: string): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const needle = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!needle) return null;

  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>(
      'button, a[href], [role="tab"], [role="radio"], [role="button"], summary'
    )
  ).filter((el) => {
    if (el.closest('[data-voice-skip="true"]')) return false;
    if ((el as HTMLButtonElement).disabled) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });

  let bestEl: HTMLElement | null = null;
  let bestScore = 0;

  for (const el of candidates) {
    const label = (
      el.getAttribute("aria-label") ||
      el.textContent ||
      el.getAttribute("title") ||
      ""
    )
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!label) continue;

    let score = 0;
    if (label === needle) score = 100;
    else if (label.startsWith(needle)) score = 85;
    else if (label.includes(needle)) score = 70;
    else {
      const words = needle.split(" ").filter((w) => w.length >= 2);
      if (words.length > 0 && words.every((w) => label.includes(w))) {
        score = 60;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestEl = el;
    }
  }

  return bestEl;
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

  if (cmd.action === "signout") {
    speak(cmd.summaryText, { force: true });
    void signOut({ callbackUrl: "/" }).catch(() => {
      speak("Gagal keluar. Periksa koneksi internet lalu coba lagi.", {
        force: true,
      });
    });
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
    const sectionHeadings = Array.from(document.querySelectorAll("main h2"))
      .map((el) => el.textContent?.trim())
      .filter((t): t is string => Boolean(t))
      .slice(0, 4);
    const parts = [h1, firstPara];
    if (sectionHeadings.length > 0) {
      parts.push(`Bagian di halaman ini: ${sectionHeadings.join(", ")}.`);
    }
    const fallbackText = parts.filter(Boolean).join(". ");
    speak(
      fallbackText ||
        "Halaman AksesKu aktif. Sebutkan perintah seperti buka peta, buka scanner, atau klik nama tombol.",
      { force: true }
    );
    return true;
  }

  if (cmd.action === "click_element" && cmd.query) {
    const matched = findInteractiveElementByVoiceLabel(cmd.query);
    if (matched) {
      const label = (
        matched.getAttribute("aria-label") ||
        matched.textContent ||
        cmd.query
      )
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 60);
      matched.scrollIntoView({ behavior: "smooth", block: "center" });
      matched.focus();
      matched.click();
      speak(`Menekan ${label}.`, { force: true });
    } else {
      speak(
        `Tombol atau menu "${cmd.query}" tidak ditemukan di halaman ini.`,
        { force: true }
      );
    }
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
        "Pemilih profil tersedia di halaman peta, rincian tempat, atau rencana rute.",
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
      if (cmd.nearUserLocation) {
        window.sessionStorage.setItem("aksesku_pending_route_use_gps", "1");
      }
    } catch {
      // Abaikan
    }
    speak(
      cmd.nearUserLocation
        ? `Membuka rencana rute dari lokasi GPS Anda ke ${cmd.query}.`
        : `Membuka rencana rute dan mencari ${cmd.query} untuk ditambahkan.`,
      { force: true }
    );
    router.push("/route");
    return true;
  }

  if (cmd.action === "page_action" && cmd.pageAction) {
    const target =
      document.querySelector<HTMLElement>(
        `[data-voice-action="${cmd.pageAction}"]`
      ) ??
      (cmd.pageAction === "submit_form"
        ? document.querySelector<HTMLButtonElement>('main button[type="submit"]')
        : null);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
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
          "Petunjuk arah Google Maps tersedia di halaman detail tempat atau setelah memilih minimal dua titik di rencana rute.",
        load_sample_route:
          "Contoh rute tersedia di halaman rencana rute. Ucapkan buka rencana rute terlebih dahulu.",
        locate_me:
          "Tombol lokasi GPS tersedia di halaman peta atau rencana rute. Ucapkan buka peta atau buka rencana rute terlebih dahulu.",
        toggle_torch:
          "Kontrol senter hanya tersedia di halaman pemindai AR. Ucapkan buka pemindai AR terlebih dahulu.",
        switch_camera:
          "Kontrol kamera hanya tersedia di halaman pemindai AR. Ucapkan buka pemindai AR terlebih dahulu.",
        analyze_photo:
          "Tombol Analisis otomatis tersedia di halaman formulir penilaian checklist.",
        submit_form:
          "Tidak ada formulir yang bisa dikirim di halaman ini.",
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

  const [standbyEnabled, setStandbyEnabled] = useState(false);
  const [isArmed, setIsArmed] = useState(false);
  const [scannerCameraActive, setScannerCameraActive] = useState(false);
  const [interimText, setInterimText] = useState<string | null>(null);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [textModeOpen, setTextModeOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [textInput, setTextInput] = useState("");

  const standbyRef = useRef<BrowserSpeechRecognition | null>(null);
  const standbyWantedRef = useRef(false);
  const speakingRef = useRef(false);
  const lastSpokenTextRef = useRef("");
  const armedUntilRef = useRef<number>(0);
  const armedTimerRef = useRef<number | null>(null);
  const wakeGraceUntilRef = useRef<number>(0);
  const errorStreakRef = useRef<number>(0);
  const startFailStreakRef = useRef<number>(0);
  const lastHandledFinalRef = useRef<{ text: string; at: number }>({
    text: "",
    at: 0,
  });
  const pendingUtteranceRef = useRef("");
  const pendingCommitTimerRef = useRef<number | null>(null);
  const handleParsedCommandRef = useRef<((cmd: ParsedVoiceCommand) => void) | null>(null);
  const speakRef = useRef(speak);
  const stopRef = useRef(stop);

  const isMapPage = pathname === "/map";
  const isRoutePage = pathname === "/route";
  const isScannerPage = pathname === "/scanner";

  const setArmedWindow = useCallback((durationMs: number) => {
    if (armedTimerRef.current !== null) {
      window.clearTimeout(armedTimerRef.current);
      armedTimerRef.current = null;
    }
    if (durationMs <= 0) {
      armedUntilRef.current = 0;
      setIsArmed(false);
      setInterimText(null);
      return;
    }
    armedUntilRef.current = Date.now() + durationMs;
    setIsArmed(true);
    armedTimerRef.current = window.setTimeout(() => {
      armedTimerRef.current = null;
      if (Date.now() >= armedUntilRef.current) {
        pendingUtteranceRef.current = "";
        setIsArmed(false);
        setInterimText(null);
      }
    }, durationMs + 50);
  }, []);

  // Pulihkan Mode Siaga "Halo AksesKu" otomatis khusus desktop (di HP memakai Tap-to-Talk
  // agar mic tidak mati-nyala terus akibat Audio HAL Android/iOS).
  useEffect(() => {
    if (isMobileDevice()) {
      try {
        window.sessionStorage.removeItem(STANDBY_STORAGE_KEY);
      } catch {
        // Abaikan
      }
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    try {
      if (window.sessionStorage.getItem(STANDBY_STORAGE_KEY) === "1") {
        standbyWantedRef.current = true;
        const timer = window.setTimeout(() => {
          setStandbyEnabled(true);
        }, 0);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // Abaikan
    }
  }, []);

  // Pintasan Alt+M pada halaman non-/map untuk menyalakan/mematikan Mode Siaga "Halo AksesKu"
  useEffect(() => {
    return () => {
      if (armedTimerRef.current !== null) {
        window.clearTimeout(armedTimerRef.current);
      }
    };
  }, []);

  // Pintasan Alt+M pada halaman non-/map untuk menyalakan/mematikan Mode Siaga "Halo AksesKu"
  useEffect(() => {
    speakingRef.current = speaking;
  }, [speaking]);

  // Pintasan Alt+M pada halaman non-/map untuk menyalakan/mematikan Mode Siaga "Halo AksesKu"
  useEffect(() => {
    lastSpokenTextRef.current = lastSpokenText;
  }, [lastSpokenText]);

  // Tutup otomatis notifikasi transkrip setelah 6,5 detik agar layar HP tetap lega
  // Pintasan Alt+M pada halaman non-/map untuk menyalakan/mematikan Mode Siaga "Halo AksesKu"
  useEffect(() => {
    if (!statusText) return;
    const timer = window.setTimeout(() => {
      setStatusText(null);
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [statusText]);

  // Dengarkan status kamera aktif dari AR Scanner agar tidak berebut Audio Focus di HP
  useEffect(() => {
    function onScannerCameraActive(event: Event) {
      const custom = event as CustomEvent<{ active?: boolean }>;
      setScannerCameraActive(Boolean(custom.detail?.active));
    }
    window.addEventListener(
      "aksesku:scanner-camera-active",
      onScannerCameraActive
    );
    return () =>
      window.removeEventListener(
        "aksesku:scanner-camera-active",
        onScannerCameraActive
      );
  }, []);

  // Izinkan halaman (/map atau /route) membuka jendela dengar singkat (mis. menunggu jawaban "Ya" untuk saran "Apakah yang dimaksud")
  // Pintasan Alt+M pada halaman non-/map untuk menyalakan/mematikan Mode Siaga "Halo AksesKu"
  useEffect(() => {
    function onArmVoice(event: Event) {
      const custom = event as CustomEvent<{ durationMs?: number }>;
      const duration = custom.detail?.durationMs ?? 10000;
      setArmedWindow(duration);
    }
    window.addEventListener("aksesku:voice-arm", onArmVoice);
    return () => window.removeEventListener("aksesku:voice-arm", onArmVoice);
  }, [setArmedWindow]);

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
        setArmedWindow(0);
        speak(cmd.summaryText, { force: true });
        return;
      }

      if (cmd.action === "voice_help") {
        setTextModeOpen(false);
        setHelpOpen(true);
        speak(cmd.summaryText, { force: true });
        return;
      }

      if (cmd.action === "dismiss") {
        setHelpOpen(false);
        setTextModeOpen(false);
        setStatusText(null);
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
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

      // Jika sedang di /scanner, delegasikan semua perintah kamera, pindai, mode, dan laporan langsung ke LiveBarrierScanner
      if (isScannerPage) {
        if (
          cmd.action === "navigate" &&
          cmd.targetPath?.startsWith("/scanner")
        ) {
          const nextMode = cmd.targetPath.includes("mode=crosswalk")
            ? "crosswalk"
            : "barrier";
          window.dispatchEvent(
            new CustomEvent("aksesku:scanner-voice", {
              detail: { action: "set_mode", mode: nextMode },
            })
          );
          speak(cmd.summaryText, { force: true });
          return;
        }
        if (
          cmd.action === "page_action" &&
          (cmd.pageAction === "start_scanner" ||
            cmd.pageAction === "scan_now" ||
            cmd.pageAction === "stop_scanner" ||
            cmd.pageAction === "toggle_torch" ||
            cmd.pageAction === "switch_camera" ||
            cmd.pageAction === "report_issue")
        ) {
          window.dispatchEvent(
            new CustomEvent("aksesku:scanner-voice", {
              detail: { action: cmd.pageAction },
            })
          );
          if (cmd.pageAction !== "start_scanner") {
            speak(cmd.summaryText, { force: true });
          }
          return;
        }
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
    [disableStandby, isMapPage, isRoutePage, isScannerPage, router, setArmedWindow, speak, stop, toggleEnabled]
  );

  useEffect(() => {
    handleParsedCommandRef.current = handleParsedCommand;
  }, [handleParsedCommand]);

  useEffect(() => {
    speakRef.current = speak;
  }, [speak]);

  useEffect(() => {
    stopRef.current = stop;
  }, [stop]);

  // Di HP, mic pasif dijeda saat kamera AR Scanner aktif kecuali pengguna tap manual (isArmed=true).
  // Di halaman normal, nilai ini selalu false supaya perubahan isArmed TIDAK memutus sesi SpeechRecognition di tengah kalimat!
  const pauseStandbyForScanner = scannerCameraActive && !isArmed;

  // Mesin pendengar pasif Wake-Word ("Halo AksesKu" / "Oke AksesKu")
  // Dioptimalkan khusus untuk HP Android/iOS (continuous=false, watchdog, jeda Audio Focus saat TTS)
  // Pintasan Alt+M pada halaman non-/map untuk menyalakan/mematikan Mode Siaga "Halo AksesKu"
  useEffect(() => {
    if (!standbyEnabled) {
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      return;
    }

    const mobile = isMobileDevice();
    // Di HP, mic pasif hanya dijeda saat kamera AR Scanner aktif (kecuali tap manual).
    // JANGAN masukkan `speaking` ke deps agar balasan suara (TTS) tidak nge-abort & mematikan mic setelah 1 kalimat!
    if (mobile && pauseStandbyForScanner) {
      return;
    }

    let cancelled = false;
    let restartTimer: number | null = null;
    let watchdogTimer: number | null = null;
    let lastWakeInterimAt = 0;

    const clearTimers = () => {
      if (restartTimer !== null) {
        window.clearTimeout(restartTimer);
        restartTimer = null;
      }
      if (watchdogTimer !== null) {
        window.clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
      if (pendingCommitTimerRef.current !== null) {
        window.clearTimeout(pendingCommitTimerRef.current);
        pendingCommitTimerRef.current = null;
      }
    };

    // Menggabungkan potongan kalimat khas Chrome Android (kata demi kata / kumulatif / duplikat)
    const mergeTranscriptChunk = (prev: string, incoming: string): string => {
      const a = prev.trim();
      const b = incoming.trim();
      if (!a) return b;
      if (!b) return a;
      const al = a.toLowerCase();
      const bl = b.toLowerCase();
      if (bl === al || al.endsWith(bl)) return a;
      if (bl.startsWith(al)) return b;
      return `${a} ${b}`;
    };

    const flushPendingUtterance = () => {
      if (pendingCommitTimerRef.current !== null) {
        window.clearTimeout(pendingCommitTimerRef.current);
        pendingCommitTimerRef.current = null;
      }
      const fullText = pendingUtteranceRef.current.trim();
      pendingUtteranceRef.current = "";
      if (!fullText) return;

      const normFinal = fullText.toLowerCase();
      if (
        lastHandledFinalRef.current.text === normFinal &&
        Date.now() - lastHandledFinalRef.current.at < 2000
      ) {
        setInterimText(null);
        return;
      }

      setInterimText(null);
      const wake = extractWakeWordCommand(fullText);
      if (wake.matched) {
        if (
          wake.commandText.length > 0 &&
          INCOMPLETE_COMMAND_PREFIX_REGEX.test(wake.commandText.trim())
        ) {
          // Jangan eksekusi kata kerja tunggal seperti "Halo AksesKu, buka" — tunggu kata lanjutannya (mis. "kamera").
          pendingUtteranceRef.current = fullText;
          wakeGraceUntilRef.current = Date.now() + 150;
          setArmedWindow(10_000);
          setInterimText(`${fullText} …`);
          setStatusText('Lanjutkan perintahmu… (mis. "kamera", "peta", atau "rute")');
          return;
        }
        lastHandledFinalRef.current = { text: normFinal, at: Date.now() };
        stopRef.current();
        if (wake.commandText.length > 0) {
          playVoiceChime("confirm");
          setArmedWindow(0);
          const parsed = parseVoiceConciergeCommand(wake.commandText);
          setStatusText(`“${fullText}”. ${parsed.summaryText}`);
          handleParsedCommandRef.current?.(parsed);
        } else {
          if (Date.now() - lastWakeInterimAt > 1800) {
            playVoiceChime("wake");
          }
          wakeGraceUntilRef.current = Date.now() + 450;
          setArmedWindow(10_000);
          setStatusText('Mendengarkan perintahmu… (mis. "Buka kamera")');
          window.setTimeout(() => {
            speakRef.current("Ya?", { force: true });
          }, 120);
        }
        return;
      }

      if (Date.now() <= armedUntilRef.current) {
        // Jangan pernah mencari kata kerja menggantung seperti "buka", "cari", "tolong" sendirian!
        if (INCOMPLETE_COMMAND_PREFIX_REGEX.test(fullText)) {
          pendingUtteranceRef.current = fullText;
          setArmedWindow(10_000);
          setInterimText(`${fullText} …`);
          setStatusText('Lanjutkan perintahmu… (mis. "kamera", "peta", atau "rumah sakit")');
          return;
        }
        lastHandledFinalRef.current = { text: normFinal, at: Date.now() };
        stopRef.current();
        playVoiceChime("confirm");
        setArmedWindow(0);
        const parsed = parseVoiceConciergeCommand(fullText);
        setStatusText(`“${fullText}”. ${parsed.summaryText}`);
        handleParsedCommandRef.current?.(parsed);
      }
    };

    const scheduleUtteranceCommit = (chunk: string) => {
      const merged = mergeTranscriptChunk(pendingUtteranceRef.current, chunk);
      pendingUtteranceRef.current = merged;
      setInterimText(merged);
      if (pendingCommitTimerRef.current !== null) {
        window.clearTimeout(pendingCommitTimerRef.current);
      }
      // Jika teks saat ini masih berupa kata kerja tunggal ("buka", "cari", dst.), beri jeda lebih panjang
      // agar Android Chrome sempat mengirim kata objek berikutnya ("kamera", "peta", dll.).
      const trimmedMerged = merged.trim();
      const wakeForWait = extractWakeWordCommand(trimmedMerged);
      const effectiveWaitText = wakeForWait.matched
        ? wakeForWait.commandText.trim()
        : trimmedMerged;
      const isWakeOnly =
        wakeForWait.matched && effectiveWaitText.length === 0;
      const isDanglingVerb =
        effectiveWaitText.length > 0 &&
        INCOMPLETE_COMMAND_PREFIX_REGEX.test(effectiveWaitText);
      // Wake-word saja ("Oke AksesKu") harus cepat masuk mode mendengarkan (350ms HP / 250ms desktop)
      // supaya langsung merespon chime + "Ya?", sedangkan kata kerja tunggal ("buka") tetap ditahan 2000ms.
      const waitMs = isDanglingVerb
        ? mobile
          ? 2000
          : 1200
        : isWakeOnly
          ? mobile
            ? 350
            : 250
          : mobile
            ? 900
            : 350;
      pendingCommitTimerRef.current = window.setTimeout(
        flushPendingUtterance,
        waitMs
      );
    };

    const startLoop = () => {
      if (cancelled || !standbyWantedRef.current) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      // Jika sesi sudah berjalan (mis. dimulai sinkron dari tap gesture user di HP), jangan timpa/abort.
      if (standbyRef.current) return;

      clearTimers();
      const rec = new Ctor();
      rec.lang = "id-ID";
      // Pakai continuous=true di desktop & Chrome Android agar mic tidak mati-nyala tiap jeda hening.
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      const resetWatchdog = () => {
        if (watchdogTimer !== null) {
          window.clearTimeout(watchdogTimer);
        }
        // Watchdog lebih panjang (30s di HP, 20s di desktop) agar tidak memutus sesi sehat.
        watchdogTimer = window.setTimeout(() => {
          if (!cancelled && standbyWantedRef.current && standbyRef.current === rec) {
            try {
              rec.abort();
            } catch {
              // Abaikan
            }
          }
        }, mobile ? 30_000 : 20_000);
      };

      rec.onstart = () => {
        errorStreakRef.current = 0;
        startFailStreakRef.current = 0;
        resetWatchdog();
      };

      rec.onresult = (event) => {
        resetWatchdog();
        // Masa tenggang singkat 350ms setelah bunyi "Ya?" agar gema tidak memicu perintah palsu
        if (Date.now() < wakeGraceUntilRef.current) return;

        const startIdx = event.resultIndex ?? 0;
        for (let i = startIdx; i < event.results.length; i += 1) {
          const item = event.results[i];
          const transcript = item?.[0]?.transcript?.trim() ?? "";
          if (!transcript) continue;

          const isFinal = item.isFinal !== false;

          // Cegah gema suara aplikasi sendiri (TTS), tetapi tetap izinkan interupsi perintah / wake-word nyata
          if (speakingRef.current) {
            if (isLikelyTtsEcho(transcript, lastSpokenTextRef.current)) {
              continue;
            }
            const wakeDuringTts = extractWakeWordCommand(transcript);
            const isExplicitInterrupt =
              wakeDuringTts.matched ||
              /^(?:stop|diam|berhenti|tunggu|bentar|buka|cari|lokasi)\b/i.test(
                transcript
              );
            if (!mobile || isExplicitInterrupt) {
              stopRef.current();
              speakingRef.current = false;
              if (!wakeDuringTts.matched) {
                playVoiceChime("wake");
                setArmedWindow(10_000);
                setStatusText("Mendengarkan perintahmu…");
              }
              if (isFinal) {
                scheduleUtteranceCommit(transcript);
                continue;
              }
              setInterimText(transcript);
              return;
            } else {
              continue;
            }
          }

          if (!isFinal) {
            const preview = pendingUtteranceRef.current
              ? mergeTranscriptChunk(pendingUtteranceRef.current, transcript)
              : transcript;
            const interimWake = extractWakeWordCommand(preview);
            if (
              interimWake.matched &&
              interimWake.commandText.length === 0 &&
              Date.now() - lastWakeInterimAt > 2500 &&
              Date.now() > armedUntilRef.current
            ) {
              lastWakeInterimAt = Date.now();
              playVoiceChime("wake");
              setArmedWindow(10_000);
              setInterimText("Halo AksesKu…");
            } else if (
              pendingUtteranceRef.current ||
              Date.now() <= armedUntilRef.current
            ) {
              const prevPendingLower = pendingUtteranceRef.current.toLowerCase();
              const hasNewText = preview.toLowerCase() !== prevPendingLower;
              setInterimText(preview);
              // Hanya perpanjang jeda commit jika benar-benar ada kata baru (hindari timer "oke aksesku" ketahan selamanya!).
              if (
                hasNewText &&
                pendingUtteranceRef.current &&
                pendingCommitTimerRef.current !== null
              ) {
                window.clearTimeout(pendingCommitTimerRef.current);
                pendingCommitTimerRef.current = window.setTimeout(
                  flushPendingUtterance,
                  mobile ? 900 : 350
                );
              }
            } else if (interimWake.matched && interimWake.commandText.length > 0) {
              setInterimText(preview);
            }
            continue;
          }

          // Cek apakah ini potongan lanjutan dari kalimat yang sedang dikumpulkan, wake-word, atau awalan "Halo/Oke/Hai" yang terpecah per kata.
          const isArmedNow = Date.now() <= armedUntilRef.current;
          const hasPending = pendingUtteranceRef.current.length > 0;
          const candidateFull = hasPending
            ? mergeTranscriptChunk(pendingUtteranceRef.current, transcript)
            : transcript;
          const wakeCheck = extractWakeWordCommand(candidateFull);
          const looksLikeWakeStart = /^(?:halo|hallo|hello|helo|alo|allo|oke|ok|okay|okey|hey|hei|hai|hay)\b/i.test(
            transcript
          );

          if (hasPending || isArmedNow || wakeCheck.matched || looksLikeWakeStart) {
            scheduleUtteranceCommit(transcript);
          }
        }
      };

      rec.onerror = (event) => {
        if (
          event.error === "not-allowed" ||
          event.error === "service-not-allowed" ||
          event.error === "network"
        ) {
          standbyWantedRef.current = false;
          setStandbyEnabled(false);
          setArmedWindow(0);
          try {
            window.sessionStorage.removeItem(STANDBY_STORAGE_KEY);
          } catch {
            // Abaikan
          }
          setStatusText(
            event.error === "network" || event.error === "service-not-allowed"
              ? "Browser ini (mis. Opera/Brave) membatasi layanan Speech-to-Text. Gunakan Chrome/Edge untuk suara, atau tombol Aa."
              : "Izin mikrofon ditolak browser. Aktifkan izin mic di address bar atau gunakan tombol Aa."
          );
          setTextModeOpen(true);
        } else if (event.error === "no-speech") {
          // Di HP, tambah backoff pelan saat hening lama agar tidak mati-nyala & beep terus.
          if (mobile) {
            errorStreakRef.current = Math.min(errorStreakRef.current + 1, 5);
          }
        } else if (event.error && event.error !== "aborted") {
          errorStreakRef.current += 1;
        }
      };

      // Saat OS menutup mic (onend), flush jika buffer berupa wake-word saja ("oke aksesku")
      // atau perintah lengkap — tahan hanya bila berupa kata kerja menggantung ("buka").
      rec.onend = () => {
        const pendingNow = pendingUtteranceRef.current.trim();
        const wakeNow = extractWakeWordCommand(pendingNow);
        const effNow = wakeNow.matched ? wakeNow.commandText.trim() : pendingNow;
        const isWakeOnlyNow = wakeNow.matched && effNow.length === 0;
        if (
          pendingNow &&
          (isWakeOnlyNow ||
            (effNow.length > 0 && !INCOMPLETE_COMMAND_PREFIX_REGEX.test(effNow)))
        ) {
          flushPendingUtterance();
        }
        clearTimers();
        if (standbyRef.current === rec) {
          standbyRef.current = null;
        }
        if (
          !cancelled &&
          standbyWantedRef.current &&
          (typeof document === "undefined" || document.visibilityState !== "hidden")
        ) {
          const isCurrentlyArmed = Date.now() <= armedUntilRef.current;
          const baseDelay = mobile ? (isCurrentlyArmed ? 350 : 1200) : 220;
          const delay = Math.min(
            baseDelay + errorStreakRef.current * (mobile ? 600 : 350),
            mobile ? 4000 : 1600
          );
          restartTimer = window.setTimeout(startLoop, delay);
        }
      };

      standbyRef.current = rec;
      try {
        rec.start();
        resetWatchdog();
      } catch {
        standbyRef.current = null;
        startFailStreakRef.current += 1;
        if (mobile && startFailStreakRef.current >= 2) {
          // iOS Safari / Chrome memblokir auto-restart tanpa tap gesture -> berhenti bersih (tidak flicker).
          standbyWantedRef.current = false;
          setStandbyEnabled(false);
          setArmedWindow(0);
          setStatusText(
            "Browser menjeda mikrofon otomatis. Ketuk tombol mikrofon sekali untuk melanjutkan Mode Siaga."
          );
          return;
        }
        restartTimer = window.setTimeout(startLoop, mobile ? 1500 : 600);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && standbyWantedRef.current && !standbyRef.current) {
        startFailStreakRef.current = 0;
        clearTimers();
        restartTimer = window.setTimeout(startLoop, mobile ? 300 : 0);
      } else if (document.visibilityState === "hidden" && standbyRef.current) {
        clearTimers();
        try {
          standbyRef.current.abort();
        } catch {
          // Abaikan
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    // Mulai langsung tanpa jeda 300ms agar tap pertama di HP langsung membuka mikrofon.
    if (!standbyRef.current) {
      startLoop();
    }

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      clearTimers();
      try {
        standbyRef.current?.abort();
      } catch {
        // Abaikan
      }
      standbyRef.current = null;
    };
    // Jangan batalkan perintah/sesi hanya karena aplikasi sedang membalas TTS (`speaking`).
  }, [standbyEnabled, pauseStandbyForScanner, setArmedWindow]);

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

    const mobile = isMobileDevice();
    // Hentikan TTS dulu di HP agar tidak berebut Audio Focus, dan unlock speechSynthesis
    // di dalam tap gesture user supaya balasan "Ya?" selalu terdengar.
    if (mobile) {
      stopRef.current();
      speakingRef.current = false;
      try {
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.resume();
        }
      } catch {
        // Abaikan
      }
    }
    playVoiceChime("wake");
    standbyWantedRef.current = true;
    startFailStreakRef.current = 0;
    errorStreakRef.current = 0;
    setStandbyEnabled(true);
    setArmedWindow(mobile ? 10_000 : 0);
    try {
      window.sessionStorage.setItem(STANDBY_STORAGE_KEY, "1");
    } catch {
      // Abaikan
    }
    setStatusText(
      mobile
        ? 'Mode Siaga aktif! Langsung ucapkan perintahmu, lalu berikutnya cukup panggil "Halo AksesKu".'
        : 'Mode Siaga aktif! Ucapkan "Halo AksesKu, buka peta" atau "Oke AksesKu, bacakan halaman ini".'
    );
    if (!mobile) {
      speak("Mode siaga aktif. Silakan bicara kapan saja.", { force: true });
    }
  }, [disableStandby, setArmedWindow, speak, standbyEnabled]);

  const handlePrimaryPillClick = useCallback(() => {
    if (!standbyEnabled) {
      toggleStandby();
      return;
    }
    // Saat Siaga sudah aktif: 1 tap langsung membuka jendela dengar 8,5 detik (tanpa perlu ucapkan "Halo AksesKu")
    stop();
    playVoiceChime("wake");
    setArmedWindow(8500);
    setStatusText('Mendengarkan perintahmu… (mis. "Buka peta" atau "Buka scanner")');
  }, [setArmedWindow, standbyEnabled, stop, toggleStandby]);
  // Pintasan Alt+M pada halaman non-/map untuk menyalakan/mematikan Mode Siaga "Halo AksesKu"
  useEffect(() => {
    if (isMapPage) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.altKey && e.key.toLowerCase() === "m") {
        e.preventDefault();
        toggleStandby();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isMapPage, toggleStandby]);

  // Sinkronkan status Mode Siaga & Armed ke tombol AI tengah di BottomNavDock
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("aksesku:voice-state", {
        detail: { standbyEnabled, isArmed },
      })
    );
  }, [standbyEnabled, isArmed]);

  // Dengarkan pemicu dari BottomNavDock (tombol AI Suara, Ketik perintah, dan Panduan suara)
  useEffect(() => {
    function onTrigger() {
      handlePrimaryPillClick();
    }
    function onToggleText() {
      setHelpOpen(false);
      setTextModeOpen((prev) => !prev);
    }
    function onToggleHelp() {
      setTextModeOpen(false);
      setHelpOpen((prev) => !prev);
    }
    function onDismissOverlays() {
      setTextModeOpen(false);
      setHelpOpen(false);
      setStatusText(null);
    }
    window.addEventListener("aksesku:voice-trigger", onTrigger);
    window.addEventListener("aksesku:voice-toggle-text", onToggleText);
    window.addEventListener("aksesku:voice-toggle-help", onToggleHelp);
    window.addEventListener("aksesku:voice-dismiss-overlays", onDismissOverlays);
    return () => {
      window.removeEventListener("aksesku:voice-trigger", onTrigger);
      window.removeEventListener("aksesku:voice-toggle-text", onToggleText);
      window.removeEventListener("aksesku:voice-toggle-help", onToggleHelp);
      window.removeEventListener("aksesku:voice-dismiss-overlays", onDismissOverlays);
    };
  }, [handlePrimaryPillClick]);

  function handleTextSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = textInput.trim();
    if (!cleaned) return;
    const wake = extractWakeWordCommand(cleaned);
    const effective =
      wake.matched && wake.commandText ? wake.commandText : cleaned;
    const parsed = parseVoiceConciergeCommand(effective);
    setStatusText(`“${cleaned}”. ${parsed.summaryText}`);
    setTextInput("");
    setTextModeOpen(false);
    handleParsedCommand(parsed);
  }

  // Pada /map, kapsul AI disembunyikan di < xl (digantikan tombol tengah BottomNavDock),
  // sementara notifikasi, panduan, dan mode ketik tetap tampil rapi di atas dock/bottom sheet.
  if (isMapPage) {
    return (
      <div
        data-voice-skip="true"
        className="fixed bottom-[calc(154px+env(safe-area-inset-bottom))] left-3 z-[560] flex max-w-[calc(100vw-1.5rem)] flex-col items-start gap-2 lg:bottom-[86px] lg:left-1/2 lg:w-[min(380px,calc(100vw-2rem))] lg:-translate-x-1/2 lg:items-center xl:bottom-4"
      >
        {(interimText || statusText) && (
          <div
            aria-live="polite"
            className="flex w-full items-start gap-2 rounded-card border border-line bg-surface px-3 py-2 text-xs font-bold text-ink shadow-float"
          >
            <span className="flex-1 py-2.5 leading-snug">
              {interimText ? `… ${interimText}` : statusText}
            </span>
            <button
              type="button"
              onClick={() => {
                setInterimText(null);
                setStatusText(null);
              }}
              aria-label="Tutup notifikasi suara"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-lg text-ink-muted hover:bg-canvas hover:text-ink"
            >
              ×
            </button>
          </div>
        )}

        {helpOpen && (
          <div
            role="region"
            aria-label="Panduan perintah suara Halo AksesKu"
            className="w-full space-y-2 rounded-card border border-line bg-surface p-3.5 text-xs text-ink shadow-float"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-base font-bold text-ink">
                Perintah suara &ldquo;Halo AksesKu&rdquo;
              </p>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                aria-label="Tutup panduan perintah suara"
                className="inline-flex h-11 w-11 items-center justify-center rounded-control text-lg text-ink-muted hover:bg-canvas hover:text-ink"
              >
                ×
              </button>
            </div>
            <ul className="space-y-1 text-xs leading-snug text-ink-muted">
              <li>
                <strong className="text-ink">&ldquo;Cari rumah sakit di Cilegon&rdquo;</strong> ·{" "}
                <strong className="text-ink">&ldquo;Buka rincian&rdquo;</strong> ·{" "}
                <strong className="text-ink">&ldquo;Lokasi saya&rdquo;</strong>
              </li>
              <li>
                <strong className="text-ink">&ldquo;Ganti profil tunanetra / kursi roda / tuli / lansia&rdquo;</strong>
              </li>
              <li>
                <strong className="text-ink">&ldquo;Buka pemindai / rencana rute / beranda&rdquo;</strong>
              </li>
            </ul>
          </div>
        )}

        {textModeOpen && (
          <form
            onSubmit={handleTextSubmit}
            className="flex w-full items-center gap-1.5 rounded-card border border-line bg-surface p-2 shadow-float"
          >
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder='Ketik perintah, mis. "Cari rumah sakit"'
              aria-label="Ketik perintah suara global"
              className="min-h-11 min-w-0 flex-1 rounded-control border border-line-strong bg-canvas px-3 text-base text-ink"
            />
            <button
              type="submit"
              className="min-h-11 shrink-0 rounded-control bg-primary px-3.5 text-sm font-bold text-white hover:bg-primary-hover"
            >
              Kirim
            </button>
            <button
              type="button"
              onClick={() => setTextModeOpen(false)}
              aria-label="Tutup kolom ketik perintah"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-lg text-ink-muted hover:bg-canvas hover:text-ink"
            >
              ×
            </button>
          </form>
        )}

        <div className="hidden max-w-full items-center gap-1 rounded-card border border-line bg-surface p-1 shadow-float xl:inline-flex">
          <button
            type="button"
            onClick={handlePrimaryPillClick}
            aria-pressed={standbyEnabled}
            title={
              standbyEnabled
                ? "Ketuk untuk langsung bicara perintah (atau ucapkan Halo AksesKu)"
                : 'Aktifkan mode siaga "Halo AksesKu"'
            }
            className={`inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-xs font-bold transition-colors sm:px-3.5 sm:text-sm ${
              isArmed
                ? "bg-focus text-ink"
                : standbyEnabled
                  ? "bg-score-very text-white"
                  : "bg-primary text-white hover:bg-primary-hover"
            }`}
          >
            <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center">
              {(standbyEnabled || isArmed) && (
                <span
                  aria-hidden="true"
                  className={`absolute inline-flex h-full w-full rounded-pill ${
                    isArmed ? "bg-ink/25" : "bg-surface/40"
                  }`}
                />
              )}
              <span
                aria-hidden="true"
                className={`relative inline-flex h-2 w-2 rounded-pill ${
                  isArmed ? "bg-ink" : "bg-surface"
                }`}
              />
            </span>
            <span className="whitespace-nowrap sm:hidden">
              {isArmed
                ? "Mendengarkan…"
                : standbyEnabled
                  ? "Siaga aktif"
                  : "Halo AksesKu"}
            </span>
            <span className="hidden whitespace-nowrap sm:inline">
              {isArmed
                ? "Mendengarkan perintahmu…"
                : standbyEnabled
                  ? 'Siaga: "Halo AksesKu"'
                  : 'Aktifkan "Halo AksesKu"'}
            </span>
          </button>
          {standbyEnabled && (
            <button
              type="button"
              onClick={toggleStandby}
              aria-label="Matikan mode siaga Halo AksesKu"
              title="Matikan mode siaga"
              className="inline-flex h-11 w-11 items-center justify-center rounded-control text-lg font-bold text-ink-muted hover:bg-canvas hover:text-ink"
            >
              ×
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      data-voice-skip="true"
      className="fixed bottom-[calc(6.5rem+env(safe-area-inset-bottom))] right-3 z-[560] flex w-[min(360px,calc(100vw-1.5rem))] flex-col items-end gap-2 xl:bottom-5 xl:right-5 xl:w-[min(340px,calc(100vw-1.5rem))]"
    >
      {(interimText || statusText) && (
        <div
          aria-live="polite"
          className="flex w-full items-start gap-2 rounded-card border border-line bg-surface px-3 py-2 text-xs font-bold text-ink shadow-float"
        >
          <span
            aria-hidden="true"
            className={`mt-2.5 h-2 w-2 shrink-0 rounded-pill ${
              isArmed
                ? "bg-focus"
                : standbyEnabled
                  ? "bg-score-very"
                  : "bg-primary"
            }`}
          />
          <span className="flex-1 py-2.5 leading-snug">
            {interimText ? `… ${interimText}` : statusText}
          </span>
          <button
            type="button"
            onClick={() => {
              setInterimText(null);
              setStatusText(null);
            }}
            aria-label="Tutup notifikasi suara"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-lg text-ink-muted hover:bg-canvas hover:text-ink"
          >
            ×
          </button>
        </div>
      )}

      {helpOpen && (
        <div
          role="region"
          aria-label="Panduan perintah suara Halo AksesKu"
          className="w-full space-y-2 rounded-card border border-line bg-surface p-3.5 text-xs text-ink shadow-float"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-display text-base font-bold text-ink">
              Perintah suara &ldquo;Halo AksesKu&rdquo;
            </p>
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              aria-label="Tutup panduan perintah suara"
              className="inline-flex h-11 w-11 items-center justify-center rounded-control text-lg text-ink-muted hover:bg-canvas hover:text-ink"
            >
              ×
            </button>
          </div>
          <ul className="space-y-1 text-xs leading-snug text-ink-muted">
            <li>
              <strong className="text-ink">&ldquo;Buka peta / pemindai / rencana rute / moderasi&rdquo;</strong>
            </li>
            <li>
              <strong className="text-ink">&ldquo;Cari rumah sakit di Cilegon&rdquo;</strong> ·{" "}
              <strong className="text-ink">&ldquo;Buka rincian&rdquo;</strong> ·{" "}
              <strong className="text-ink">&ldquo;Lokasi saya&rdquo;</strong>
            </li>
            <li>
              <strong className="text-ink">&ldquo;Nyalakan kamera&rdquo;</strong> ·{" "}
              <strong className="text-ink">&ldquo;Mode menyeberang&rdquo;</strong> ·{" "}
              <strong className="text-ink">&ldquo;Nyalakan senter&rdquo;</strong>
            </li>
            <li>
              <strong className="text-ink">&ldquo;Ganti profil tunanetra / kursi roda / tuli / lansia&rdquo;</strong>
            </li>
            <li>
              <strong className="text-ink">&ldquo;Klik [nama tombol apa saja]&rdquo;</strong> ·{" "}
              <strong className="text-ink">&ldquo;Kirim formulir&rdquo;</strong> ·{" "}
              <strong className="text-ink">&ldquo;Bacakan halaman ini&rdquo;</strong>
            </li>
          </ul>
        </div>
      )}

      {textModeOpen && (
        <form
          onSubmit={handleTextSubmit}
          className="flex w-full items-center gap-1.5 rounded-card border border-line bg-surface p-2 shadow-float"
        >
          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder='Ketik perintah, mis. "Buka peta"'
            aria-label="Ketik perintah suara global"
            className="min-h-11 min-w-0 flex-1 rounded-control border border-line-strong bg-canvas px-3 text-base text-ink"
          />
          <button
            type="submit"
            className="min-h-11 shrink-0 rounded-control bg-primary px-3 text-sm font-bold text-white hover:bg-primary-hover"
          >
            Kirim
          </button>
          <button
            type="button"
            onClick={() => setTextModeOpen(false)}
            aria-label="Tutup kolom ketik perintah"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-lg text-ink-muted hover:bg-canvas hover:text-ink"
          >
            ×
          </button>
        </form>
      )}

      <div className="hidden max-w-full items-center gap-1 rounded-card border border-line bg-surface p-1 shadow-float xl:inline-flex">
        <button
          type="button"
          onClick={handlePrimaryPillClick}
          aria-pressed={standbyEnabled}
          title={
            standbyEnabled
              ? "Ketuk untuk langsung bicara perintah (atau ucapkan Halo AksesKu)"
              : 'Aktifkan mode siaga terus-menerus dengan kata panggil "Halo AksesKu" (Alt+M)'
          }
          className={`inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-xs font-bold transition-colors sm:px-4 sm:text-sm ${
            isArmed
              ? "bg-focus text-ink"
              : standbyEnabled
                ? "bg-score-very text-white"
                : "bg-primary text-white hover:bg-primary-hover"
          }`}
        >
          {standbyEnabled || isArmed ? (
            <span className="relative flex h-3 w-3 shrink-0 items-center justify-center">
              <span
                aria-hidden="true"
                className={`absolute inline-flex h-full w-full rounded-pill ${
                  isArmed ? "bg-ink/25" : "bg-surface/40"
                }`}
              />
              <span
                aria-hidden="true"
                className={`relative inline-flex h-2 w-2 rounded-pill ${
                  isArmed ? "bg-ink" : "bg-surface"
                }`}
              />
            </span>
          ) : (
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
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
          )}
          <span className="whitespace-nowrap sm:hidden">
            {isArmed
              ? "Mendengarkan…"
              : scannerCameraActive && standbyEnabled
                ? "Suara AR aktif"
                : standbyEnabled
                  ? "Siaga aktif"
                  : "Halo AksesKu"}
          </span>
          <span className="hidden whitespace-nowrap sm:inline">
            {isArmed
              ? "Mendengarkan…"
              : scannerCameraActive && standbyEnabled
                ? "Suara AR aktif (ketuk untuk perintah)"
                : standbyEnabled
                  ? 'Siaga: "Halo AksesKu"'
                  : '"Halo AksesKu"'}
          </span>
        </button>

        {standbyEnabled && (
          <button
            type="button"
            onClick={toggleStandby}
            aria-label="Matikan mode siaga Halo AksesKu"
            title="Matikan mode siaga"
            className="inline-flex h-11 w-11 items-center justify-center rounded-control text-lg font-bold text-ink-muted hover:bg-canvas hover:text-ink"
          >
            ×
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setHelpOpen(false);
            setTextModeOpen((v) => !v);
          }}
          aria-expanded={textModeOpen}
          aria-label="Ketik perintah suara global"
          title="Ketik perintah suara (alternatif mikrofon)"
          className={`inline-flex h-11 w-11 items-center justify-center rounded-control text-sm font-bold transition-colors ${
            textModeOpen
              ? "bg-primary-tint text-primary"
              : "text-ink-muted hover:bg-canvas hover:text-ink"
          }`}
        >
          Aa
        </button>

        <button
          type="button"
          onClick={() => {
            setTextModeOpen(false);
            setHelpOpen((v) => !v);
          }}
          aria-expanded={helpOpen}
          aria-label="Panduan perintah suara Halo AksesKu"
          title="Lihat contoh perintah suara"
          className={`inline-flex h-11 w-11 items-center justify-center rounded-control text-base font-bold transition-colors ${
            helpOpen
              ? "bg-primary-tint text-primary"
              : "text-ink-muted hover:bg-canvas hover:text-ink"
          }`}
        >
          ?
        </button>
      </div>
    </div>
  );
}
