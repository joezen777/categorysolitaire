export type SoundKind = 'error' | 'warning' | 'success';
export interface SoundEngine {
  resume(): void;
  play(kind: SoundKind): void;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  dispose(): void;
}

type Note = { freq: number; start: number; dur: number; type: OscillatorType; gain: number; slideTo?: number };

const SOUNDS: Record<SoundKind, Note[]> = {
  error: [
    { freq: 180, start: 0, dur: 0.18, type: 'sawtooth', gain: 0.18, slideTo: 110 },
    { freq: 120, start: 0.12, dur: 0.2, type: 'sawtooth', gain: 0.18, slideTo: 80 },
  ],
  warning: [
    { freq: 440, start: 0, dur: 0.09, type: 'square', gain: 0.1 },
    { freq: 330, start: 0.11, dur: 0.12, type: 'square', gain: 0.1 },
  ],
  success: [
    { freq: 523.25, start: 0, dur: 0.14, type: 'triangle', gain: 0.2 },
    { freq: 659.25, start: 0.12, dur: 0.14, type: 'triangle', gain: 0.2 },
    { freq: 783.99, start: 0.24, dur: 0.14, type: 'triangle', gain: 0.2 },
    { freq: 1046.5, start: 0.36, dur: 0.4, type: 'triangle', gain: 0.2 },
  ],
};

function defaultFactory(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  return Ctor ? new Ctor() : null;
}

export function createSoundEngine(createContext: () => AudioContext | null = defaultFactory): SoundEngine {
  let ctx: AudioContext | null = null;
  let muted = false;
  let resumed = false;

  return {
    resume() {
      try {
        if (!ctx) ctx = createContext();
        if (!ctx) return;
        resumed = true;
        if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
      } catch {
        ctx = null;
      }
    },
    play(kind) {
      if (muted || !ctx || !resumed) return;
      try {
        const t0 = ctx.currentTime;
        for (const n of SOUNDS[kind]) {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = n.type;
          const s = t0 + n.start;
          osc.frequency.setValueAtTime(n.freq, s);
          if (n.slideTo) osc.frequency.linearRampToValueAtTime(n.slideTo, s + n.dur);
          g.gain.setValueAtTime(0.0001, s);
          g.gain.exponentialRampToValueAtTime(n.gain, s + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, s + n.dur);
          osc.connect(g);
          g.connect(ctx.destination);
          osc.start(s);
          osc.stop(s + n.dur + 0.02);
        }
      } catch {
        /* audio is best effort; never break the game */
      }
    },
    setMuted(m) {
      muted = m;
    },
    isMuted() {
      return muted;
    },
    dispose() {
      const c = ctx;
      ctx = null;
      resumed = false;
      if (c) void c.close().catch(() => undefined);
    },
  };
}
