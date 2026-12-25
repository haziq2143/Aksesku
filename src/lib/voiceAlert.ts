/**
 * Smart Spatial Voice & Haptic Engine untuk AksesKu Live AR Scanner.
 * - Web Audio API StereoPannerNode (-0.8 kiri, 0 tengah, +0.8 kanan)
 * - Web Speech Synthesis (id-ID, rate 1.05) dengan cooldown 5 detik per topik
 * - Interupsi instan untuk bahaya tingkat tinggi (DANGER)
 * - Haptic vibration & adaptasi profil (Tuli -> mode visual-only tanpa suara)
 */

import type { ProfileApiCode } from "@/config/scoring";
import { IndonesianAudioPlayer } from "./indonesian-tts";
import type { ArAlertStatus, ArPosition, ArScanMode } from "./localDetector";

const DEFAULT_COOLDOWN_MS = 5000;
const DANGER_COOLDOWN_MS = 3500;
const POST_SPEECH_PAUSE_MS = 1800;
const MAX_SPEECH_LOCK_MS = 9000;

function pickIndonesianVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  const idVoices = voices.filter((v) => {
    const lang = v.lang.toLowerCase().replace("_", "-");
    const name = v.name.toLowerCase();
    return (
      lang === "id" ||
      lang.startsWith("id-") ||
      name.includes("indones") ||
      name.includes("gadis") ||
      name.includes("ardi")
    );
  });
  if (idVoices.length > 0) {
    return (
      idVoices.find((v) => /google|natural|online|gadis|ardi/i.test(v.name)) ??
      idVoices[0]
    );
  }
  return (
    voices.find((v) => v.lang.toLowerCase().startsWith("ms")) ?? null
  );
}

export function panValueForPosition(position: ArPosition): number {
  if (position === "left") return -0.8;
  if (position === "right") return 0.8;
  return 0;
}

export class SpatialVoiceAlertEngine {
  private audioCtx: AudioContext | null = null;
  private cooldownMap = new Map<string, number>();
  private cloudPlayer = new IndonesianAudioPlayer();
  private currentUtterance: SpeechSynthesisUtterance | null = null;
  private speakingNow = false;
  private lastSpeechFinishedAt = 0;
  private safetyUnlockTimer: number | null = null;
  private fallbackSpeak: ((text: string) => void) | null = null;
  private unlocked = false;

  setFallbackSpeaker(fn: ((text: string) => void) | null): void {
    this.fallbackSpeak = fn;
  }

  isSpeaking(): boolean {
    if (this.speakingNow || this.cloudPlayer.isPlaying()) return true;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      return window.speechSynthesis.speaking || window.speechSynthesis.pending;
    }
    return false;
  }

  private markSpeechStarted(): void {
    this.speakingNow = true;
    if (this.safetyUnlockTimer !== null) {
      window.clearTimeout(this.safetyUnlockTimer);
    }
    // Pengaman bila event onend tidak terpanggil oleh browser HP
    this.safetyUnlockTimer = window.setTimeout(() => {
      this.markSpeechFinished();
    }, MAX_SPEECH_LOCK_MS);
  }

  private markSpeechFinished(): void {
    if (this.safetyUnlockTimer !== null) {
      window.clearTimeout(this.safetyUnlockTimer);
      this.safetyUnlockTimer = null;
    }
    this.speakingNow = false;
    this.lastSpeechFinishedAt = Date.now();
  }

  /**
   * Harus dipanggil di dalam event klik pengguna ("Mulai Pindai & Aktifkan Suara")
   * untuk memenuhi kebijakan autoplay Web Audio, HTMLAudioElement, & SpeechSynthesis di HP.
   */
  unlock(): void {
    if (typeof window === "undefined") return;
    this.unlocked = true;

    // 1. Unlock reusable HTMLAudioElement untuk /api/tts di Chrome Android & Safari iOS
    this.cloudPlayer.unlock();

    // 2. Unlock Web Audio API (StereoPannerNode)
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (AudioCtor) {
      if (!this.audioCtx || this.audioCtx.state === "closed") {
        this.audioCtx = new AudioCtor();
      }
      if (this.audioCtx.state === "suspended") {
        void this.audioCtx.resume();
      }
    }

    // 3. Prime SpeechSynthesis
    if ("speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined") {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.resume();
      try {
        const primer = new SpeechSynthesisUtterance(" ");
        primer.volume = 0;
        primer.lang = "id-ID";
        window.speechSynthesis.speak(primer);
      } catch {
        // Abaikan
      }
    }
  }

  /**
   * Memainkan ping radar spasial singkat di speaker kiri (-0.8), tengah (0), atau kanan (+0.8).
   */
  playSpatialPing(position: ArPosition, status: ArAlertStatus): void {
    if (typeof window === "undefined" || !this.unlocked) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches && status === "SAFE") {
      return;
    }

    try {
      const AudioCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtor) return;
      if (!this.audioCtx || this.audioCtx.state === "closed") {
        this.audioCtx = new AudioCtor();
      }
      if (this.audioCtx.state === "suspended") {
        void this.audioCtx.resume();
      }

      const ctx = this.audioCtx;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      const freq =
        status === "DANGER" ? 880 : status === "WARNING" ? 660 : 520;
      const duration = status === "DANGER" ? 0.16 : 0.11;

      osc.type = status === "DANGER" ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, now);
      if (status === "DANGER") {
        osc.frequency.setValueAtTime(1040, now + 0.08);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(
        status === "DANGER" ? 0.18 : 0.11,
        now + 0.015
      );
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);

      if (typeof ctx.createStereoPanner === "function") {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(panValueForPosition(position), now);
        gain.connect(panner);
        panner.connect(ctx.destination);
      } else {
        gain.connect(ctx.destination);
      }

      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Abaikan bila perangkat tidak mengizinkan Web Audio
    }
  }

  /**
   * Memicu umpan balik suara spasial + getaran HP sesuai profil pengguna & status bahaya.
   * Mengembalikan true jika alert benar-benar diputar (tidak sedang cooldown).
   */
  triggerAlert(input: {
    topic: string;
    text: string;
    status: ArAlertStatus;
    position: ArPosition;
    profile: ProfileApiCode;
    mode: ArScanMode;
    force?: boolean;
  }): boolean {
    if (typeof window === "undefined") return false;

    const now = Date.now();
    const cooldown =
      input.status === "DANGER" ? DANGER_COOLDOWN_MS : DEFAULT_COOLDOWN_MS;
    const lastFired = this.cooldownMap.get(input.topic) ?? 0;

    if (!input.force && now - lastFired < cooldown) {
      return false;
    }

    // KUNCI ANTI-TIMPA KETAT:
    // Jangan pernah memotong/menimpa kalimat yang masih diucapkan!
    // Tunggu sampai kalimat selesai tuntas + jeda 1,8 detik (kecuali klik manual force=true).
    if (
      !input.force &&
      (this.isSpeaking() || now - this.lastSpeechFinishedAt < POST_SPEECH_PAUSE_MS)
    ) {
      return false;
    }

    this.cooldownMap.set(input.topic, now);

    // Getaran HP (Haptic feedback)
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      if (input.status === "DANGER") {
        navigator.vibrate(
          input.mode === "crosswalk"
            ? [320, 90, 320, 90, 320]
            : [240, 80, 240]
        );
      } else if (input.status === "WARNING") {
        navigator.vibrate([150, 80, 150]);
      }
    }

    // Profil Tuli: nonaktifkan audio/suara sepenuhnya (hanya visual kontras tinggi + getar)
    if (input.profile === "deaf") {
      return true;
    }

    if (!this.unlocked) {
      if (this.fallbackSpeak) {
        this.markSpeechStarted();
        this.fallbackSpeak(input.text);
        return true;
      }
      return false;
    }

    // Ping spasial sebelum kalimat peringatan
    this.playSpatialPing(input.position, input.status);

    // Pembacaan suara Bahasa Indonesia (dengan fallback silang speechSynthesis <-> /api/tts)
    const cleaned = input.text.replace(/\s+/g, " ").trim();
    if (!cleaned) return true;

    const speakViaWebSpeech = (voice: SpeechSynthesisVoice | null) => {
      if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
        this.markSpeechFinished();
        return;
      }
      const synth = window.speechSynthesis;
      if (input.force) {
        synth.cancel();
      }
      const utterance = new SpeechSynthesisUtterance(cleaned);
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      } else {
        utterance.lang = "id-ID";
      }
      utterance.rate = 1.05;
      utterance.pitch = 1;
      utterance.volume = 1;
      this.currentUtterance = utterance;
      this.markSpeechStarted();
      utterance.onend = () => {
        if (this.currentUtterance === utterance) {
          this.currentUtterance = null;
        }
        this.markSpeechFinished();
      };
      utterance.onerror = () => {
        if (this.currentUtterance === utterance) {
          this.currentUtterance = null;
        }
        this.markSpeechFinished();
      };
      synth.resume();
      synth.speak(utterance);
    };

    const voice = pickIndonesianVoice();
    if (!voice) {
      if (input.force) {
        this.cloudPlayer.stop();
        if ("speechSynthesis" in window) {
          window.speechSynthesis.cancel();
        }
      }
      this.markSpeechStarted();
      this.cloudPlayer.play(cleaned, {
        onEnd: () => {
          this.markSpeechFinished();
        },
        onError: () => {
          // Jika /api/tts gagal/diblokir autoplay (mis. kamera dinyalakan via suara),
          // fallback ke VoiceGuideProvider yang sudah ter-unlock atau speechSynthesis bawaan
          if (this.fallbackSpeak) {
            this.fallbackSpeak(cleaned);
            this.markSpeechFinished();
          } else {
            speakViaWebSpeech(null);
          }
        },
      });
      return true;
    }

    if (input.force) {
      this.cloudPlayer.stop();
    }
    speakViaWebSpeech(voice);
    return true;
  }

  stopSpeech(): void {
    this.cloudPlayer.stop();
    this.currentUtterance = null;
    this.markSpeechFinished();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  resetCooldowns(): void {
    this.cooldownMap.clear();
  }

  /**
   * Wajib dipanggil saat komponen unmount untuk mencegah memory leak AudioContext.
   */
  dispose(): void {
    this.stopSpeech();
    this.cloudPlayer.dispose();
    this.currentUtterance = null;
    this.cooldownMap.clear();
    if (this.audioCtx && this.audioCtx.state !== "closed") {
      void this.audioCtx.close().catch(() => undefined);
    }
    this.audioCtx = null;
  }
}
