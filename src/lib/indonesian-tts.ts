/**
 * Fallback pemutar suara Bahasa Indonesia berbasis /api/tts (audio/mpeg)
 * dengan reusable HTMLAudioElement agar 100% lolos kebijakan autoplay
 * di Chrome Android, Safari iOS, dan Opera Desktop.
 */

// 44-byte silent WAV data URI untuk membuka kunci autoplay HTMLAudioElement saat user tap
const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

export function splitTtsChunks(text: string, maxLen = 175): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const sentences = cleaned.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    if (!sentence) continue;
    if ((current ? `${current} ${sentence}` : sentence).length <= maxLen) {
      current = current ? `${current} ${sentence}` : sentence;
      continue;
    }

    if (current) {
      chunks.push(current);
      current = "";
    }

    if (sentence.length <= maxLen) {
      current = sentence;
      continue;
    }

    const words = sentence.split(" ");
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (next.length <= maxLen) {
        current = next;
      } else {
        if (current) chunks.push(current);
        current = word.slice(0, maxLen);
      }
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

export class IndonesianAudioPlayer {
  private audio: HTMLAudioElement | null = null;
  private queue: string[] = [];
  private activeSessionId = 0;
  private playing = false;

  isPlaying(): boolean {
    return this.playing;
  }

  private ensureAudioElement(): HTMLAudioElement | null {
    if (typeof window === "undefined") return null;
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.preload = "auto";
    }
    return this.audio;
  }

  /**
   * Wajib dipanggil di dalam event klik pengguna agar Chrome Android & Safari iOS
   * mengizinkan pemutaran audio berikutnya dari loop radar / setTimeout.
   */
  unlock(): void {
    const audio = this.ensureAudioElement();
    if (!audio) return;
    try {
      audio.src = SILENT_WAV_DATA_URI;
      audio.volume = 0.01;
      const p = audio.play();
      if (p) {
        void p
          .then(() => {
            audio.pause();
            audio.currentTime = 0;
            audio.volume = 1;
          })
          .catch(() => {
            audio.volume = 1;
          });
      }
    } catch {
      audio.volume = 1;
    }
  }

  stop(): void {
    this.activeSessionId += 1;
    this.queue = [];
    this.playing = false;
    if (this.audio) {
      this.audio.onplay = null;
      this.audio.onended = null;
      this.audio.onerror = null;
      this.audio.pause();
      try {
        this.audio.currentTime = 0;
      } catch {
        // Abaikan
      }
    }
  }

  dispose(): void {
    this.stop();
    if (this.audio) {
      this.audio.src = "";
      this.audio = null;
    }
  }

  play(
    text: string,
    callbacks?: {
      onStart?: () => void;
      onEnd?: () => void;
      onError?: () => void;
    }
  ): void {
    if (typeof window === "undefined") return;
    this.stop();

    const chunks = splitTtsChunks(text);
    if (chunks.length === 0) {
      callbacks?.onEnd?.();
      return;
    }

    const audio = this.ensureAudioElement();
    if (!audio) {
      callbacks?.onError?.();
      return;
    }

    const sessionId = this.activeSessionId;
    this.queue = chunks;
    let started = false;

    const playNext = () => {
      if (sessionId !== this.activeSessionId) return;
      const chunk = this.queue.shift();
      if (!chunk) {
        this.playing = false;
        callbacks?.onEnd?.();
        return;
      }

      this.playing = true;
      audio.volume = 1;
      audio.playbackRate = 1.04;
      audio.src = `/api/tts?q=${encodeURIComponent(chunk)}`;

      audio.onplay = () => {
        if (sessionId !== this.activeSessionId) return;
        if (!started) {
          started = true;
          callbacks?.onStart?.();
        }
      };
      audio.onended = () => {
        if (sessionId !== this.activeSessionId) return;
        playNext();
      };
      audio.onerror = () => {
        if (sessionId !== this.activeSessionId) return;
        this.stop();
        callbacks?.onError?.();
      };

      void audio.play().catch(() => {
        if (sessionId !== this.activeSessionId) return;
        this.stop();
        callbacks?.onError?.();
      });
    };

    playNext();
  }
}
