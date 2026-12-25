/**
 * Fallback pemutar suara Bahasa Indonesia berbasis /api/tts (audio/mpeg)
 * untuk browser yang tidak memiliki paket suara id-ID bawaan OS (mis. Opera/Brave di Windows).
 */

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

    // Potong kalimat super panjang per kata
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

  stop(): void {
    this.activeSessionId += 1;
    this.queue = [];
    if (this.audio) {
      this.audio.onended = null;
      this.audio.onerror = null;
      this.audio.pause();
      this.audio.currentTime = 0;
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

    const sessionId = this.activeSessionId;
    this.queue = chunks;
    let started = false;

    const playNext = () => {
      if (sessionId !== this.activeSessionId) return;
      const chunk = this.queue.shift();
      if (!chunk) {
        this.audio = null;
        callbacks?.onEnd?.();
        return;
      }

      const audio = new Audio(`/api/tts?q=${encodeURIComponent(chunk)}`);
      audio.playbackRate = 1.04;
      this.audio = audio;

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
