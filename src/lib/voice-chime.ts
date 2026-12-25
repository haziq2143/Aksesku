"use client";

export type VoiceChimeKind = "wake" | "confirm" | "off";

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === "suspended") {
    void sharedAudioCtx.resume().catch(() => undefined);
  }
  return sharedAudioCtx;
}

/**
 * Memainkan nada singkat ramah telinga (mirip chime asisten suara)
 * memakai Web Audio API bawaan browser — tanpa file MP3 eksternal.
 */
export function playVoiceChime(kind: VoiceChimeKind): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes: Array<{ freq: number; start: number; duration: number }> =
    kind === "wake"
      ? [
          // Nada naik lembut "ding-dong!" seperti asisten suara saat terpanggil
          { freq: 523.25, start: 0, duration: 0.11 }, // C5
          { freq: 783.99, start: 0.1, duration: 0.18 }, // G5
        ]
      : kind === "confirm"
        ? [
            { freq: 659.25, start: 0, duration: 0.09 }, // E5
            { freq: 987.77, start: 0.08, duration: 0.15 }, // B5
          ]
        : [
            // Nada turun lembut saat mode siaga dimatikan
            { freq: 659.25, start: 0, duration: 0.1 }, // E5
            { freq: 440.0, start: 0.09, duration: 0.16 }, // A4
          ];

  for (const note of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(note.freq, now + note.start);

    gain.gain.setValueAtTime(0.0001, now + note.start);
    gain.gain.exponentialRampToValueAtTime(0.16, now + note.start + 0.02);
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      now + note.start + note.duration
    );

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + note.start);
    osc.stop(now + note.start + note.duration + 0.02);
  }
}
