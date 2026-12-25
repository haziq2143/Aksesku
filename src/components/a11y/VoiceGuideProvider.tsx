"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { IndonesianAudioPlayer } from "@/lib/indonesian-tts";

type VoiceGuideContextValue = {
  supported: boolean;
  enabled: boolean;
  speaking: boolean;
  lastSpokenText: string;
  hasIndonesianVoice: boolean;
  activeVoiceName: string | null;
  toggleEnabled: () => void;
  speak: (text: string, options?: { force?: boolean }) => void;
  stop: () => void;
};

const STORAGE_KEY = "aksesku_voice_guide_enabled";

const VoiceGuideContext = createContext<VoiceGuideContextValue>({
  supported: false,
  enabled: false,
  speaking: false,
  lastSpokenText: "",
  hasIndonesianVoice: false,
  activeVoiceName: null,
  toggleEnabled: () => undefined,
  speak: () => undefined,
  stop: () => undefined,
});

function isIndonesianVoice(v: SpeechSynthesisVoice): boolean {
  const lang = v.lang.toLowerCase().replace("_", "-");
  const name = v.name.toLowerCase();
  return (
    lang === "id" ||
    lang.startsWith("id-") ||
    name.includes("indones") ||
    name.includes("gadis") ||
    name.includes("ardi") ||
    name.includes("andika") ||
    name.includes("damayanti")
  );
}

function pickIndonesianVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;

  const indonesianVoices = voices.filter(isIndonesianVoice);
  if (indonesianVoices.length > 0) {
    // Prioritaskan suara natural/Google/Microsoft Online Bahasa Indonesia
    const preferred = indonesianVoices.find((v) => {
      const name = v.name.toLowerCase();
      return (
        name.includes("google") ||
        name.includes("natural") ||
        name.includes("gadis") ||
        name.includes("ardi") ||
        name.includes("online")
      );
    });
    return preferred ?? indonesianVoices[0];
  }

  // Fallback terdekat: Bahasa Melayu jika paket suara Indonesia belum terpasang di OS
  const malayFallback = voices.find((v) => {
    const lang = v.lang.toLowerCase().replace("_", "-");
    return lang === "ms" || lang.startsWith("ms-") || v.name.toLowerCase().includes("malay");
  });
  return malayFallback ?? null;
}

function getAccessibleLabel(el: HTMLElement): string {
  const ariaLabel = el.getAttribute("aria-label")?.trim();
  if (ariaLabel) return ariaLabel;

  const labelledBy = el.getAttribute("aria-labelledby");
  if (labelledBy) {
    const parts = labelledBy
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent?.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts.join(" ");
  }

  if (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
  ) {
    if (el.id) {
      const associated = document.querySelector<HTMLLabelElement>(
        `label[for="${CSS.escape(el.id)}"]`
      );
      if (associated?.textContent?.trim()) {
        return associated.textContent.trim();
      }
    }
    const parentLabel = el.closest("label");
    if (parentLabel?.textContent?.trim()) {
      return parentLabel.textContent.trim();
    }
    if ("placeholder" in el && el.placeholder) {
      return el.placeholder;
    }
  }

  return (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 140);
}

function describeFocusedElement(el: HTMLElement): string | null {
  if (el.getAttribute("aria-hidden") === "true") return null;

  const tag = el.tagName.toLowerCase();
  const role = el.getAttribute("role");
  const label = getAccessibleLabel(el);
  if (!label) return null;

  if (role === "radio" || (tag === "input" && (el as HTMLInputElement).type === "radio")) {
    const checked =
      el.getAttribute("aria-checked") === "true" ||
      (el instanceof HTMLInputElement && el.checked);
    return `Pilihan ${label}${checked ? ", sedang dipilih" : ""}`;
  }

  if (role === "tab") {
    const selected = el.getAttribute("aria-selected") === "true";
    return `Tab ${label}${selected ? ", aktif" : ""}`;
  }

  if (tag === "a") {
    return `Tautan ${label}`;
  }

  if (tag === "button" || role === "button") {
    const pressed = el.getAttribute("aria-pressed");
    return `Tombol ${label}${pressed === "true" ? ", aktif" : ""}`;
  }

  if (tag === "select") {
    const select = el as HTMLSelectElement;
    const current = select.options[select.selectedIndex]?.text ?? "";
    return `Pilihan ${label}${current ? `, saat ini ${current}` : ""}`;
  }

  if (tag === "input" || tag === "textarea") {
    return `Kolom isian ${label}`;
  }

  return label;
}

export function VoiceGuideProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [lastSpokenText, setLastSpokenText] = useState("");
  const [hasIndonesianVoice, setHasIndonesianVoice] = useState(false);
  const [activeVoiceName, setActiveVoiceName] = useState<string | null>(null);
  const enabledRef = useRef(false);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speakTimerRef = useRef<number | null>(null);
  const cloudPlayerRef = useRef<IndonesianAudioPlayer | null>(null);

  useEffect(() => {
    const player = new IndonesianAudioPlayer();
    cloudPlayerRef.current = player;
    return () => {
      player.stop();
      cloudPlayerRef.current = null;
    };
  }, []);

  // Deteksi dukungan Web Speech API, dengarkan voiceschanged, dan muat preferensi tersimpan
  useEffect(() => {
    const hasSpeech =
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      typeof SpeechSynthesisUtterance !== "undefined";

    function syncVoices() {
      if (!hasSpeech) return;
      const list = window.speechSynthesis.getVoices();
      voicesRef.current = list;
      const picked = pickIndonesianVoice(list);
      setHasIndonesianVoice(picked !== null && isIndonesianVoice(picked));
      setActiveVoiceName(picked?.name ?? null);
    }

    const timer = window.setTimeout(() => {
      setSupported(hasSpeech);
      if (hasSpeech) {
        try {
          const saved = window.localStorage.getItem(STORAGE_KEY) === "1";
          enabledRef.current = saved;
          setEnabled(saved);
        } catch {
          // Abaikan bila localStorage tidak tersedia
        }
        syncVoices();
      }
    }, 0);

    if (hasSpeech) {
      window.speechSynthesis.addEventListener("voiceschanged", syncVoices);
    }

    return () => {
      window.clearTimeout(timer);
      if (hasSpeech) {
        window.speechSynthesis.removeEventListener("voiceschanged", syncVoices);
      }
    };
  }, []);

  const stop = useCallback(() => {
    if (speakTimerRef.current !== null) {
      window.clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
    utteranceRef.current = null;
    cloudPlayerRef.current?.stop();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, []);

  const speak = useCallback(
    (text: string, options?: { force?: boolean }) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        return;
      }
      if (!options?.force && !enabledRef.current) {
        return;
      }

      const cleaned = text.replace(/\s+/g, " ").trim();
      if (!cleaned) return;
      setLastSpokenText(cleaned);

      const synth = window.speechSynthesis;

      if (speakTimerRef.current !== null) {
        window.clearTimeout(speakTimerRef.current);
        speakTimerRef.current = null;
      }

      const freshVoices = synth.getVoices();
      if (freshVoices.length > 0) {
        voicesRef.current = freshVoices;
      }

      const runUtterance = (
        voice: SpeechSynthesisVoice | null,
        allowFallback: boolean
      ) => {
        const utterance = new SpeechSynthesisUtterance(cleaned);
        if (voice) {
          utterance.voice = voice;
          utterance.lang = voice.lang;
        } else {
          utterance.lang = "id-ID";
        }
        utterance.rate = 0.98;
        utterance.pitch = 1;
        utterance.volume = 1;

        // Simpan referensi di ref agar tidak dihapus GC Chromium di tengah kalimat
        utteranceRef.current = utterance;

        utterance.onstart = () => setSpeaking(true);
        utterance.onend = () => {
          if (utteranceRef.current === utterance) {
            utteranceRef.current = null;
          }
          setSpeaking(false);
        };
        utterance.onerror = (event) => {
          if (event.error === "canceled" || event.error === "interrupted") {
            setSpeaking(false);
            return;
          }
          // Jika suara online/terpilih gagal (mis. offline/network), fallback otomatis ke suara lokal/default
          if (allowFallback && voice !== null) {
            const localId =
              voicesRef.current.find(
                (v) => v.localService && isIndonesianVoice(v)
              ) ?? null;
            runUtterance(localId, false);
            return;
          }
          setSpeaking(false);
        };

        synth.resume();
        synth.speak(utterance);
      };

      const selectedVoice = pickIndonesianVoice(voicesRef.current);

      // Jika browser (mis. Opera/Brave di Windows) tidak punya paket suara Bahasa Indonesia,
      // paksa gunakan audio Bahasa Indonesia alami via /api/tts agar tidak terbaca logat Inggris!
      if (!selectedVoice && cloudPlayerRef.current) {
        if (synth.speaking || synth.pending) {
          synth.cancel();
        }
        cloudPlayerRef.current.play(cleaned, {
          onStart: () => setSpeaking(true),
          onEnd: () => setSpeaking(false),
          onError: () => {
            // Fallback terakhir ke Web Speech bawaan jika sedang offline
            runUtterance(null, false);
          },
        });
        return;
      }

      cloudPlayerRef.current?.stop();

      if (synth.speaking || synth.pending) {
        synth.cancel();
        // Jeda singkat mencegah bug Chromium saat cancel() + speak() di tick yang sama
        speakTimerRef.current = window.setTimeout(() => {
          speakTimerRef.current = null;
          runUtterance(selectedVoice, true);
        }, 60);
      } else {
        runUtterance(selectedVoice, true);
      }
    },
    []
  );

  const toggleEnabled = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }

    const next = !enabledRef.current;
    enabledRef.current = next;
    setEnabled(next);

    try {
      window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
    } catch {
      // Abaikan bila localStorage tidak tersedia
    }

    if (next) {
      cloudPlayerRef.current?.unlock();
      speak(
        "Mode suara AksesKu aktif. Gunakan tombol Tab untuk mendengar setiap menu dan tombol, atau tekan tombol Bacakan ringkasan pada halaman tempat. Tekan Control kapan saja untuk menghentikan suara.",
        { force: true }
      );
    } else {
      stop();
    }
  }, [speak, stop]);

  // Pintasan keyboard global: Alt+S (toggle Mode Suara) & Control (hentikan suara)
  useEffect(() => {
    if (!supported) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.altKey && event.key.toLowerCase() === "s") {
        event.preventDefault();
        toggleEnabled();
        return;
      }
      if (event.key === "Control") {
        stop();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [supported, toggleEnabled, stop]);

  // Saat Mode Suara aktif: bacakan judul halaman baru saat berpindah route
  useEffect(() => {
    if (!supported || !enabled) return;

    const timer = window.setTimeout(() => {
      const h1 = document.querySelector("h1")?.textContent?.trim();
      if (h1) {
        speak(`Halaman ${h1}`, { force: true });
      }
    }, 180);

    return () => window.clearTimeout(timer);
  }, [pathname, supported, enabled, speak]);

  // Saat Mode Suara aktif: bacakan elemen interaktif yang difokuskan lewat keyboard/touch
  useEffect(() => {
    if (!supported || !enabled) return;

    function handleFocusIn(event: FocusEvent) {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.dataset.voiceSkip === "true") return;

      const text = describeFocusedElement(target);
      if (text) {
        speak(text);
      }
    }

    document.addEventListener("focusin", handleFocusIn);
    return () => document.removeEventListener("focusin", handleFocusIn);
  }, [supported, enabled, speak]);

  return (
    <VoiceGuideContext.Provider
      value={{
        supported,
        enabled,
        speaking,
        lastSpokenText,
        hasIndonesianVoice,
        activeVoiceName,
        toggleEnabled,
        speak,
        stop,
      }}
    >
      {children}
    </VoiceGuideContext.Provider>
  );
}

export function useVoiceGuide() {
  return useContext(VoiceGuideContext);
}
