import { describe, expect, it } from 'vitest';
import { isPickable, legalTargets, tryMove } from './moves';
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
const st = (layout: { draft?: string[]; tableau?: Col[]; foundation?: ({ titleId: string; itemIds: string[] } | null)[] }): GameState =>
  makeState(
    {
      source: [],
      draft: layout.draft ?? [],
      tableau: layout.tableau ?? [[], [], [], [], []],
      foundation: layout.foundation ?? [null, null, null, null, null],
    },
    DECK,
  );
const col = (c: number, index = 0): Loc => ({ zone: 'tableau', col: c, index });
const draft: Loc = { zone: 'draft' };
const slot = (n: number): Loc => ({ zone: 'foundation', slot: n });
const ids = (s: GameState, c: number) => s.tableau[c].map((x) => x.id);

describe('title card moves', () => {
  it('AC-5: a title is legal on an empty column', () => {
    const s = st({ draft: ['a0'], tableau: [[['b1', true]], [], [], [], []] });
    const r = tryMove(s, draft, col(1));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(ids(r.state, 1)).toEqual(['a0']);
      expect(r.state.draft).toEqual([]);
    }
  });

  it('AC-5: a title is legal on an item of its own category', () => {
    const s = st({ draft: ['a0'], tableau: [[['a1', true]], [['b1', true]], [], [], []] });
    const r = tryMove(s, draft, col(0));
    expect(r.ok).toBe(true);
    if (r.ok) expect(ids(r.state, 0)).toEqual(['a1', 'a0']);
  });

  it('AC-5: a title from a tableau column is legal on an empty foundation slot', () => {
    const s = st({ tableau: [[['b1', false], ['a0', true]], [], [], [], []] });
    const r = tryMove(s, col(0, 1), slot(2));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.foundation[2]).toEqual({ titleId: 'a0', itemIds: [] });
      expect(ids(r.state, 0)).toEqual(['b1']);
    }
  });

  it('AC-5: a title is illegal on an item of another category', () => {
    const s = st({ draft: ['a0'], tableau: [[['b1', true]], [['b2', true]], [['c1', true]], [['c0', true]], [['b0', true]]] });
    const r = tryMove(s, draft, col(0));
    expect(r.ok).toBe(false);
    expect(r.state).toBe(s);
  });

  it('AC-5: a title is illegal on another title card', () => {
    const s = st({ draft: ['a0'], tableau: [[['b0', true]], [['b2', true]], [['c1', true]], [['c0', true]], [['b1', true]]] });
    for (const c of [0, 3]) {
      const r = tryMove(s, draft, col(c));
      expect(r.ok).toBe(false);
      expect(r.state).toBe(s);
    }
  });

  it('AC-5: a title is illegal on an occupied foundation slot', () => {
    const s = st({ draft: ['a0'], foundation: [{ titleId: 'b0', itemIds: [] }, null, null, null, null] });
    const r = tryMove(s, draft, slot(0));
    expect(r.ok).toBe(false);
    expect(r.state).toBe(s);
  });

  it('AC-5: nothing may land on a title card in the tableau', () => {
    const s = st({ draft: ['a1'], tableau: [[['a0', true]], [['b1', true]], [['b2', true]], [['c1', true]], [['c0', true]]] });
    expect(tryMove(s, draft, col(0)).ok).toBe(false);
  });
});

describe('item card moves', () => {
  it('AC-6: an item is legal on an item of the same category', () => {
    const s = st({ draft: ['a2'], tableau: [[['a1', true]], [], [], [], []] });
    const r = tryMove(s, draft, col(0));
    expect(r.ok).toBe(true);
    if (r.ok) expect(ids(r.state, 0)).toEqual(['a1', 'a2']);
  });

  it('AC-6: an item is legal on an empty column', () => {
    const s = st({ draft: ['a2'], tableau: [[['b1', true]], [], [], [], []] });
    const r = tryMove(s, draft, col(3));
    expect(r.ok).toBe(true);
    if (r.ok) expect(ids(r.state, 3)).toEqual(['a2']);
  });

  it('AC-6: an item is illegal on an item of another category', () => {
    const s = st({ draft: ['a2'], tableau: [[['b1', true]], [['b2', true]], [['c1', true]], [['c0', true]], [['b0', true]]] });
    for (let c = 0; c < 5; c++) {
      const r = tryMove(s, draft, col(c));
      expect(r.ok).toBe(false);
      expect(r.state).toBe(s);
    }
  });

  it('AC-6: a same-category face-up run moves as one unit in order', () => {
    const s = st({
      tableau: [[['b1', false], ['a1', true], ['a2', true]], [['a3', true]], [], [], []],
    });
    expect(isPickable(s, col(0, 1))).toBe(true);
    const r = tryMove(s, col(0, 1), col(1));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(ids(r.state, 1)).toEqual(['a3', 'a1', 'a2']);
      expect(ids(r.state, 0)).toEqual(['b1']);
    }
  });

  it('AC-6: a run can move to an empty column', () => {
    const s = st({ tableau: [[['a1', true], ['a2', true]], [], [], [], []] });
    const r = tryMove(s, col(0, 0), col(4));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(ids(r.state, 4)).toEqual(['a1', 'a2']);
      expect(ids(r.state, 0)).toEqual([]);
    }
  });

  it('AC-6: a mixed-category run cannot move', () => {
    const s = st({ tableau: [[['a1', true], ['b1', true]], [['a3', true]], [], [], []] });
    expect(isPickable(s, col(0, 0))).toBe(false);
    const r = tryMove(s, col(0, 0), col(1));
    expect(r.ok).toBe(false);
    expect(r.state).toBe(s);
  });

  it('AC-6: a run that includes a face-down card cannot move', () => {
    const s = st({ tableau: [[['a1', false], ['a2', true]], [['a3', true]], [], [], []] });
    expect(isPickable(s, col(0, 0))).toBe(false);
    const r = tryMove(s, col(0, 0), col(1));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('face-down');
  });

  it('AC-6: legalTargets lists exactly the targets tryMove accepts', () => {
    const s = st({ draft: ['a2'], tableau: [[['a1', true]], [['b1', true]], [], [['c1', true]], []] });
    const targets = legalTargets(s, draft);
    const key = (l: Loc) => JSON.stringify(l);
    const okCols = [0, 2, 4];
    for (let c = 0; c < 5; c++) {
      const accepted = tryMove(s, draft, col(c)).ok;
      expect(accepted).toBe(okCols.includes(c));
      expect(targets.some((t) => t.zone === 'tableau' && t.col === c)).toBe(accepted);
    }
    expect(new Set(targets.map(key)).size).toBe(targets.length);
  });
});

describe('illegal moves leave state untouched', () => {
  const cases: [string, () => { s: GameState; from: Loc; to: Loc }][] = [
    ['item onto wrong category', () => ({ s: st({ draft: ['a1'], tableau: [[['b1', true]], [], [], [], []] }), from: draft, to: col(0) })],
    ['face-down card as source', () => ({ s: st({ tableau: [[['a1', false], ['b1', true]], [['b2', true]], [], [], []] }), from: col(0, 0), to: col(1) })],
    ['same column', () => ({ s: st({ tableau: [[['a1', true]], [], [], [], []] }), from: col(0), to: col(0) })],
    ['out of range column', () => ({ s: st({ draft: ['a1'] }), from: draft, to: col(9) })],
    ['empty draft source', () => ({ s: st({}), from: draft, to: col(0) })],
    ['out of range index', () => ({ s: st({ tableau: [[['a1', true]], [], [], [], []] }), from: col(0, 5), to: col(1) })],
    ['from foundation', () => ({ s: st({ foundation: [{ titleId: 'a0', itemIds: ['a1'] }, null, null, null, null] }), from: slot(0), to: col(0) })],
    ['title onto occupied slot', () => ({ s: st({ draft: ['a0'], foundation: [{ titleId: 'b0', itemIds: [] }, null, null, null, null] }), from: draft, to: slot(0) })],
    ['item onto empty slot', () => ({ s: st({ draft: ['a1'] }), from: draft, to: slot(0) })],
    ['game not playing', () => ({ s: { ...st({ draft: ['a1'] }), phase: 'won' as const }, from: draft, to: col(0) })],
  ];

  it.each(cases)('AC-8: %s', (_name, build) => {
    const { s, from, to } = build();
    const before = JSON.parse(JSON.stringify(s));
    const r = tryMove(s, from, to);
    expect(r.ok).toBe(false);
    expect(r.state).toBe(s);
    expect(JSON.parse(JSON.stringify(r.state))).toEqual(before);
    expect(r.state.score).toBe(before.score);
    if (!r.ok) expect(typeof r.reason).toBe('string');
  });

  it('AC-8: a legal move does not mutate the input state', () => {
    const s = st({ draft: ['a2'], tableau: [[['a1', true]], [], [], [], []] });
    const before = JSON.parse(JSON.stringify(s));
    const r = tryMove(s, draft, col(0));
    expect(r.ok).toBe(true);
    expect(JSON.parse(JSON.stringify(s))).toEqual(before);
    if (r.ok) expect(r.state).not.toBe(s);
  });
});
