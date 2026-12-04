import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEffectScheduler } from './effects';

describe('effect scheduler', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('AC-11: a scheduled effect fires once after its delay and then is no longer pending', () => {
    const s = createEffectScheduler();
    const fn = vi.fn();
    s.schedule(fn, 1000);
    expect(s.pending()).toBe(1);
    vi.advanceTimersByTime(999);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(s.pending()).toBe(0);
    vi.advanceTimersByTime(5000);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('AC-11: cancelAll (restart during glitter) drops every pending effect', () => {
    const s = createEffectScheduler();
    const a = vi.fn();
    const b = vi.fn();
    s.schedule(a, 1000);
    s.schedule(b, 300);
    expect(s.pending()).toBe(2);
    s.cancelAll();
    expect(s.pending()).toBe(0);
    vi.advanceTimersByTime(10000);
    expect(a).not.toHaveBeenCalled();
    expect(b).not.toHaveBeenCalled();
  });

  it('AC-11: effects scheduled after cancelAll still run', () => {
    const s = createEffectScheduler();
    const old = vi.fn();
    const fresh = vi.fn();
    s.schedule(old, 500);
    s.cancelAll();
    s.schedule(fresh, 500);
    vi.advanceTimersByTime(500);
    expect(old).not.toHaveBeenCalled();
    expect(fresh).toHaveBeenCalledTimes(1);
  });

  it('AC-11: cancelAll on an empty scheduler is safe', () => {
    const s = createEffectScheduler();
    expect(() => s.cancelAll()).not.toThrow();
    expect(s.pending()).toBe(0);
  });

  it('AC-11: effects fire in time order and each leaves the pending list', () => {
    const s = createEffectScheduler();
    const order: number[] = [];
    s.schedule(() => order.push(2), 200);
    s.schedule(() => order.push(1), 100);
    vi.advanceTimersByTime(100);
    expect(s.pending()).toBe(1);
    vi.advanceTimersByTime(100);
    expect(order).toEqual([1, 2]);
    expect(s.pending()).toBe(0);
  });
});
