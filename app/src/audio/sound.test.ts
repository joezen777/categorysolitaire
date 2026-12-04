import { describe, expect, it, vi } from 'vitest';
import { createSoundEngine, type SoundKind } from './sound';

function param() {
  return {
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  };
}

function fakeContext() {
  const counts = { oscillators: 0, buffers: 0, closed: 0, resumed: 0 };
  const node = () => ({ connect: vi.fn((n?: unknown) => n), disconnect: vi.fn() });
  const ctx = {
    currentTime: 0,
    sampleRate: 44100,
    state: 'running',
    destination: {},
    createOscillator: () => {
      counts.oscillators++;
      return { ...node(), type: 'sine', frequency: param(), detune: param(), start: vi.fn(), stop: vi.fn(), onended: null };
    },
    createGain: () => ({ ...node(), gain: param() }),
    createBiquadFilter: () => ({ ...node(), type: 'lowpass', frequency: param(), Q: param(), gain: param() }),
    createBuffer: () => {
      counts.buffers++;
      return { getChannelData: () => new Float32Array(4410) };
    },
    createBufferSource: () => ({ ...node(), buffer: null, start: vi.fn(), stop: vi.fn(), onended: null }),
    resume: vi.fn(() => {
      counts.resumed++;
      return Promise.resolve();
    }),
    close: vi.fn(() => {
      counts.closed++;
      return Promise.resolve();
    }),
  };
  return { ctx, counts };
}

const kinds: SoundKind[] = ['error', 'warning', 'success'];
const sounded = (c: { oscillators: number; buffers: number }) => c.oscillators + c.buffers;

describe('sound engine', () => {
  it.each(kinds)('AC-14: %s plays through the Web Audio context after resume', (kind) => {
    const { ctx, counts } = fakeContext();
    const e = createSoundEngine(() => ctx as unknown as AudioContext);
    e.resume();
    e.play(kind);
    expect(sounded(counts)).toBeGreaterThan(0);
  });

  it('AC-14: sound starts unmuted and setMuted toggles isMuted', () => {
    const { ctx } = fakeContext();
    const e = createSoundEngine(() => ctx as unknown as AudioContext);
    expect(e.isMuted()).toBe(false);
    e.setMuted(true);
    expect(e.isMuted()).toBe(true);
    e.setMuted(false);
    expect(e.isMuted()).toBe(false);
  });

  it('AC-14: muted makes no sound, unmuting restores it', () => {
    const { ctx, counts } = fakeContext();
    const e = createSoundEngine(() => ctx as unknown as AudioContext);
    e.resume();
    e.setMuted(true);
    for (const k of kinds) e.play(k);
    expect(sounded(counts)).toBe(0);
    e.setMuted(false);
    e.play('success');
    expect(sounded(counts)).toBeGreaterThan(0);
  });

  it('AC-14: nothing plays before a user gesture calls resume', () => {
    const { ctx, counts } = fakeContext();
    const e = createSoundEngine(() => ctx as unknown as AudioContext);
    e.play('error');
    expect(sounded(counts)).toBe(0);
  });

  it('AC-14: an unsupported browser (no context) never throws', () => {
    const e = createSoundEngine(() => null);
    expect(() => {
      e.resume();
      for (const k of kinds) e.play(k);
      e.setMuted(true);
      e.dispose();
    }).not.toThrow();
  });

  it('AC-14: play never throws even if the context fails', () => {
    const { ctx } = fakeContext();
    ctx.createOscillator = () => {
      throw new Error('boom');
    };
    ctx.createBuffer = () => {
      throw new Error('boom');
    };
    const e = createSoundEngine(() => ctx as unknown as AudioContext);
    e.resume();
    expect(() => e.play('error')).not.toThrow();
  });

  it('AC-14: dispose closes the context', () => {
    const { ctx, counts } = fakeContext();
    const e = createSoundEngine(() => ctx as unknown as AudioContext);
    e.resume();
    e.dispose();
    expect(counts.closed).toBe(1);
  });

  it('AC-15: sounds are generated with oscillators from the context, not loaded files', () => {
    const { ctx, counts } = fakeContext();
    const e = createSoundEngine(() => ctx as unknown as AudioContext);
    e.resume();
    e.play('error');
    e.play('warning');
    e.play('success');
    expect(counts.oscillators).toBeGreaterThanOrEqual(3);
  });
});
