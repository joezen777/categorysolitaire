import { describe, expect, it } from 'vitest';
import { tryMove } from './moves';
import { isWon, totalCards } from './selectors';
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
const st = (l: { draft?: string[]; tableau?: Col[]; foundation?: ({ titleId: string; itemIds: string[] } | null)[]; score?: number }): GameState =>
  makeState(
    {
      source: [],
      draft: l.draft ?? [],
      tableau: l.tableau ?? [[], [], [], [], []],
      foundation: l.foundation ?? [null, null, null, null, null],
      score: l.score ?? 0,
    },
    DECK,
  );
const draft: Loc = { zone: 'draft' };
const slot = (n: number): Loc => ({ zone: 'foundation', slot: n });

describe('category clear', () => {
  const nearlyDone = () =>
    st({
      draft: ['a3'],
      tableau: [[['b1', true]], [], [], [], []],
      foundation: [{ titleId: 'a0', itemIds: ['a1', 'a2'] }, null, null, null, null],
    });

  it('AC-11: the last item clears the stack, frees the slot and adds 100', () => {
    const before = nearlyDone();
    const r = tryMove(before, draft, slot(0));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.foundation[0]).toBeNull();
    expect(r.state.score).toBe(100);
    expect(r.state.clearedCategories).toEqual(['Alpha']);
    expect(r.state.draft).toEqual([]);
    expect(totalCards(r.state)).toBe(totalCards(before) - 4);
  });

  it('AC-11: the cleared event names the category, slot, cards and points once', () => {
    const r = tryMove(nearlyDone(), draft, slot(0));
    if (!r.ok) throw new Error('expected ok');
    const cleared = r.events.filter((e) => e.type === 'cleared');
    expect(cleared).toHaveLength(1);
    const e = cleared[0];
    if (e.type !== 'cleared') throw new Error('type');
    expect(e.category).toBe('Alpha');
    expect(e.slot).toBe(0);
    expect(e.points).toBe(100);
    expect([...e.cardIds].sort()).toEqual(['a0', 'a1', 'a2', 'a3']);
  });

  it('AC-11: an item below the total does not clear or score', () => {
    const s = st({ draft: ['a2'], foundation: [{ titleId: 'a0', itemIds: ['a1'] }, null, null, null, null], tableau: [[['b1', true]], [], [], [], []] });
    const r = tryMove(s, draft, slot(0));
    if (!r.ok) throw new Error('expected ok');
    expect(r.state.score).toBe(0);
    expect(r.state.foundation[0]).toEqual({ titleId: 'a0', itemIds: ['a1', 'a2'] });
    expect(r.events.some((e) => e.type === 'cleared')).toBe(false);
  });

  it('AC-11: repeating the same move adds no more points', () => {
    const first = tryMove(nearlyDone(), draft, slot(0));
    if (!first.ok) throw new Error('expected ok');
    const again = tryMove(first.state, draft, slot(0));
    expect(again.ok).toBe(false);
    expect(again.state.score).toBe(100);
    expect(again.state.clearedCategories).toEqual(['Alpha']);
  });

  it('AC-11: the freed slot accepts a new title and a second clear adds another 100', () => {
    const first = tryMove(nearlyDone(), draft, slot(0));
    if (!first.ok) throw new Error('expected ok');
    const s: GameState = {
      ...first.state,
      draft: ['c0'],
    };
    const placed = tryMove(s, draft, slot(0));
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    expect(placed.state.foundation[0]).toEqual({ titleId: 'c0', itemIds: [] });
    expect(placed.state.score).toBe(100);
    const withItem = { ...placed.state, draft: ['c1'] };
    const done = tryMove(withItem, draft, slot(0));
    expect(done.ok).toBe(true);
    if (done.ok) {
      expect(done.state.score).toBe(200);
      expect(done.state.clearedCategories).toEqual(['Alpha', 'Gamma']);
    }
  });

  it('AC-11: a clear works for items coming from the tableau', () => {
    const s = st({
      tableau: [[['b1', false], ['a3', true]], [], [], [], []],
      foundation: [null, { titleId: 'a0', itemIds: ['a1', 'a2'] }, null, null, null],
    });
    const r = tryMove(s, { zone: 'tableau', col: 0, index: 1 }, slot(1));
    if (!r.ok) throw new Error('expected ok');
    expect(r.state.score).toBe(100);
    expect(r.state.foundation[1]).toBeNull();
    expect(r.state.tableau[0]).toEqual([{ id: 'b1', faceUp: true }]);
  });
});

describe('win', () => {
  it('AC-12: the final clear sets won, emits a won event and keeps the score', () => {
    const s = st({ draft: ['c1'], foundation: [{ titleId: 'c0', itemIds: [] }, null, null, null, null], score: 1200 });
    const r = tryMove(s, draft, slot(0));
    if (!r.ok) throw new Error('expected ok');
    expect(r.state.score).toBe(1300);
    expect(r.state.phase).toBe('won');
    expect(isWon(r.state)).toBe(true);
    expect(r.events.some((e) => e.type === 'won')).toBe(true);
  });

  it('AC-12: a clear with cards left elsewhere is not a win', () => {
    const foundation = [{ titleId: 'c0', itemIds: [] }, null, null, null, null];
    for (const s of [
      st({ foundation, draft: ['c1'], tableau: [[['b1', true]], [], [], [], []] }),
      st({ foundation, draft: ['b1', 'c1'] }),
    ]) {
      const r = tryMove(s, draft, slot(0));
      if (!r.ok) throw new Error('expected ok');
      expect(r.state.phase).toBe('playing');
      expect(r.events.some((e) => e.type === 'won')).toBe(false);
      expect(isWon(r.state)).toBe(false);
    }
  });

  it('AC-12: no move is accepted after the game is won', () => {
    const s = st({ draft: ['c1'], foundation: [{ titleId: 'c0', itemIds: [] }, null, null, null, null] });
    const won = tryMove(s, draft, slot(0));
    if (!won.ok) throw new Error('expected ok');
    const after = tryMove({ ...won.state, draft: ['a1'] }, draft, { zone: 'tableau', col: 0, index: 0 });
    expect(after.ok).toBe(false);
    expect(won.state.score).toBe(100);
  });
});
