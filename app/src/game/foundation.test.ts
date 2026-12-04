import { describe, expect, it } from 'vitest';
import { tryMove } from './moves';
import { foundationCounter } from './selectors';
import { makeState } from './testUtils';
import type { Card, GameState, Loc } from './types';

const mk = (id: string, categoryTitle: string, isTitle: boolean): Card => ({
  id,
  categoryTitle,
  itemName: isTitle ? categoryTitle : `item-${id}`,
  isTitle,
});
const DECK: Card[] = [
  mk('a0', 'Alpha', true), mk('a1', 'Alpha', false), mk('a2', 'Alpha', false), mk('a3', 'Alpha', false),
  mk('b0', 'Beta', true), mk('b1', 'Beta', false), mk('b2', 'Beta', false),
  mk('c0', 'Gamma', true), mk('c1', 'Gamma', false),
];
type Col = [string, boolean][];
const st = (l: { draft?: string[]; tableau?: Col[]; foundation?: ({ titleId: string; itemIds: string[] } | null)[] }): GameState =>
  makeState(
    {
      source: [],
      draft: l.draft ?? [],
      tableau: l.tableau ?? [[], [], [], [], []],
      foundation: l.foundation ?? [null, null, null, null, null],
    },
    DECK,
  );
const draft: Loc = { zone: 'draft' };
const slot = (n: number): Loc => ({ zone: 'foundation', slot: n });
const col = (c: number, index = 0): Loc => ({ zone: 'tableau', col: c, index });

describe('foundation moves', () => {
  it('AC-7: an item is legal in a slot holding its category title', () => {
    const s = st({ draft: ['a1'], foundation: [null, { titleId: 'a0', itemIds: [] }, null, null, null] });
    const r = tryMove(s, draft, slot(1));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.foundation[1]).toEqual({ titleId: 'a0', itemIds: ['a1'] });
      expect(r.state.draft).toEqual([]);
    }
  });

  it('AC-7: a tableau bottom item can go to its category slot', () => {
    const s = st({
      tableau: [[['b1', false], ['a1', true]], [], [], [], []],
      foundation: [{ titleId: 'a0', itemIds: [] }, null, null, null, null],
    });
    const r = tryMove(s, col(0, 1), slot(0));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.foundation[0]?.itemIds).toEqual(['a1']);
  });

  it('AC-7: an item is illegal in an empty slot', () => {
    const s = st({ draft: ['a1'] });
    for (let n = 0; n < 5; n++) {
      const r = tryMove(s, draft, slot(n));
      expect(r.ok).toBe(false);
      expect(r.state).toBe(s);
    }
  });

  it('AC-7: an item is illegal in a slot with another category', () => {
    const s = st({ draft: ['a1'], foundation: [{ titleId: 'b0', itemIds: [] }, null, null, null, null] });
    const r = tryMove(s, draft, slot(0));
    expect(r.ok).toBe(false);
    expect(r.state).toBe(s);
  });

  it('AC-7: a multi-card run cannot go to a slot', () => {
    const s = st({
      tableau: [[['a1', true], ['a2', true]], [], [], [], []],
      foundation: [{ titleId: 'a0', itemIds: [] }, null, null, null, null],
    });
    const r = tryMove(s, col(0, 0), slot(0));
    expect(r.ok).toBe(false);
    expect(r.state).toBe(s);
  });

  it('AC-7: the right slot is chosen among several categories', () => {
    const s = st({
      draft: ['b1'],
      foundation: [{ titleId: 'a0', itemIds: [] }, { titleId: 'b0', itemIds: [] }, null, null, null],
    });
    expect(tryMove(s, draft, slot(0)).ok).toBe(false);
    expect(tryMove(s, draft, slot(1)).ok).toBe(true);
  });
});

describe('reveal after a move', () => {
  it('AC-9: moving the bottom card flips the new bottom card face up', () => {
    const s = st({ tableau: [[['b1', false], ['a1', true]], [], [], [], []] });
    const r = tryMove(s, col(0, 1), col(1));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.tableau[0]).toEqual([{ id: 'b1', faceUp: true }]);
      expect(r.events).toContainEqual({ type: 'revealed', cardId: 'b1' });
    }
  });

  it('AC-9: moving a run flips the card under it', () => {
    const s = st({ tableau: [[['b1', false], ['b2', false], ['a1', true], ['a2', true]], [], [], [], []] });
    const r = tryMove(s, col(0, 2), col(2));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.tableau[0].map((c) => c.faceUp)).toEqual([false, true]);
      expect(r.events).toContainEqual({ type: 'revealed', cardId: 'b2' });
    }
  });

  it('AC-9: an already face-up card stays face up and is not reported as revealed', () => {
    const s = st({ tableau: [[['b1', true], ['a1', true]], [], [], [], []] });
    const r = tryMove(s, col(0, 1), col(1));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.tableau[0]).toEqual([{ id: 'b1', faceUp: true }]);
      expect(r.events.some((e) => e.type === 'revealed')).toBe(false);
    }
  });

  it('AC-9: moving from the draft reveals nothing and an emptied column stays empty', () => {
    const s = st({ draft: ['a1'], tableau: [[['a2', true]], [], [], [], []] });
    const r = tryMove(s, draft, col(0));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.events.some((e) => e.type === 'revealed')).toBe(false);
    const s2 = st({ tableau: [[['a1', true]], [], [], [], []] });
    const r2 = tryMove(s2, col(0), col(1));
    expect(r2.ok).toBe(true);
    if (r2.ok) expect(r2.state.tableau[0]).toEqual([]);
  });
});

describe('foundation counter', () => {
  it('AC-10: counter is null for an empty slot', () => {
    expect(foundationCounter(st({}), 0)).toBeNull();
  });

  it('AC-10: counter starts at 0/total for a title in the slot', () => {
    const s = st({ foundation: [{ titleId: 'a0', itemIds: [] }, null, null, null, null] });
    expect(foundationCounter(s, 0)).toEqual({ title: 'Alpha', collected: 0, total: 3 });
  });

  it('AC-10: x rises by one for each item added through tryMove', () => {
    let s = st({
      draft: ['a1', 'a2'],
      tableau: [[['b1', true]], [], [], [], []],
      foundation: [{ titleId: 'a0', itemIds: [] }, null, null, null, null],
    });
    const seen: number[] = [];
    for (let i = 0; i < 2; i++) {
      const r = tryMove(s, draft, slot(0));
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      s = r.state;
      seen.push(foundationCounter(s, 0)!.collected);
    }
    expect(seen).toEqual([1, 2]);
    expect(foundationCounter(s, 0)).toEqual({ title: 'Alpha', collected: 2, total: 3 });
  });

  it('AC-10: a rejected item does not change the counter', () => {
    const s = st({ draft: ['b1'], foundation: [{ titleId: 'a0', itemIds: ['a1'] }, null, null, null, null] });
    const r = tryMove(s, draft, slot(0));
    expect(r.ok).toBe(false);
    expect(foundationCounter(r.state, 0)?.collected).toBe(1);
  });
});
