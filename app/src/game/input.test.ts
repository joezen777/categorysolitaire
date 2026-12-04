import { describe, expect, it } from 'vitest';
import { resolveDrop, resolveTap } from './input';
import { tryMove } from './moves';
import { makeState } from './testUtils';
import type { Card, GameState, Loc } from './types';

const mk = (id: string, categoryTitle: string, isTitle: boolean): Card => ({
  id,
  categoryTitle,
  itemName: isTitle ? categoryTitle : `item-${id}`,
  isTitle,
});
const DECK: Card[] = [
  mk('a0', 'Alpha', true), mk('a1', 'Alpha', false), mk('a2', 'Alpha', false),
  mk('b0', 'Beta', true), mk('b1', 'Beta', false),
];
const base = (): GameState =>
  makeState(
    {
      source: [],
      draft: ['a2'],
      tableau: [[['b1', false], ['a1', true]], [['b0', true]], [], [['a0', true]], []],
      foundation: [null, null, null, null, null],
    },
    DECK,
  );
const draft: Loc = { zone: 'draft' };
const col = (c: number, index = 0): Loc => ({ zone: 'tableau', col: c, index });

const cases: [string, Loc, Loc, boolean][] = [
  ['legal draft to column', draft, col(0, 1), true],
  ['legal draft to empty column', draft, col(2), true],
  ['legal tableau to empty column', col(0, 1), col(2), true],
  ['illegal draft onto title', draft, col(1), false],
  ['illegal tableau to same column', col(0, 1), col(0), false],
  ['illegal item to empty slot', draft, { zone: 'foundation', slot: 0 }, false],
];

describe('input: drag and tap share tryMove', () => {
  it.each(cases)('AC-13: drop equals tryMove for %s', (_n, from, to, ok) => {
    const s = base();
    const viaDrop = resolveDrop(s, from, to);
    const direct = tryMove(s, from, to);
    expect(viaDrop.ok).toBe(ok);
    expect(viaDrop).toEqual(direct);
  });

  it.each(cases)('AC-13: tap-select then tap-target equals drop for %s', (_n, from, to, ok) => {
    const s = base();
    const first = resolveTap(s, null, from);
    expect(first.kind).toBe('select');
    expect(first.selection).toEqual(from);
    expect(first.result).toBeNull();
    const second = resolveTap(s, first.selection, to);
    const drop = resolveDrop(s, from, to);
    expect(second.kind).toBe(ok ? 'move' : 'illegal');
    expect(second.selection).toBeNull();
    expect(second.result).toEqual(drop);
    expect(second.result?.ok).toBe(ok);
    if (!ok) expect(second.result?.state).toBe(s);
  });

  it('AC-13: tapping the selected location again deselects', () => {
    const s = base();
    const out = resolveTap(s, draft, draft);
    expect(out.kind).toBe('deselect');
    expect(out.selection).toBeNull();
    expect(out.result).toBeNull();
  });

  it('AC-13: tapping a non-pickable card with no selection is ignored', () => {
    const s = base();
    const out = resolveTap(s, null, col(0, 0));
    expect(out.kind).toBe('ignore');
    expect(out.selection).toBeNull();
    expect(out.result).toBeNull();
  });

  it('AC-13: tapping an empty draft with no selection is ignored', () => {
    const s = makeState({ source: [], draft: [], tableau: [[], [], [], [], []] }, DECK);
    expect(resolveTap(s, null, draft).kind).toBe('ignore');
  });
});
