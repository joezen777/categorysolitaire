import { describe, expect, it } from 'vitest';
import { columnLayout } from './layout';

const m = { cardHeight: 100, faceDownStep: 10, faceUpStep: 25 };

describe('columnLayout', () => {
  it('AC-16: an empty column has one card height and no tops', () => {
    expect(columnLayout([], m)).toEqual({ tops: [], height: 100 });
  });

  it('AC-16: a single card sits at top 0 with full height', () => {
    expect(columnLayout([true], m)).toEqual({ tops: [0], height: 100 });
  });

  it('AC-16: face-down cards step by faceDownStep, face-up by faceUpStep', () => {
    const r = columnLayout([false, false, true, true], m);
    expect(r.tops).toEqual([0, 10, 20, 45]);
    expect(r.height).toBe(145);
  });

  it('AC-16: covered face-up cards leave a strip of faceUpStep for their label', () => {
    const r = columnLayout([true, true, true], m);
    expect(r.tops).toEqual([0, 25, 50]);
    expect(r.tops[1] - r.tops[0]).toBe(m.faceUpStep);
    expect(r.height).toBe(150);
  });

  it('AC-16: a standard 8-card deal column fits a known height', () => {
    const r = columnLayout([false, false, false, false, false, false, false, true], m);
    expect(r.tops).toEqual([0, 10, 20, 30, 40, 50, 60, 70]);
    expect(r.height).toBe(170);
  });

  it('AC-16: the last card always shows its full height', () => {
    const faceUp = [false, true, false, true, true];
    const r = columnLayout(faceUp, m);
    expect(r.height - r.tops[r.tops.length - 1]).toBe(m.cardHeight);
  });

  it('AC-16: input is not mutated and metrics scale the result', () => {
    const faceUp = [false, true];
    const copy = [...faceUp];
    const r = columnLayout(faceUp, { cardHeight: 200, faceDownStep: 20, faceUpStep: 50 });
    expect(faceUp).toEqual(copy);
    expect(r).toEqual({ tops: [0, 20], height: 220 });
  });
});
