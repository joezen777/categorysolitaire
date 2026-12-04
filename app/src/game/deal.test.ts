import { describe, expect, it } from 'vitest';
import { activeDeck, buildCatalog, parseDeck } from '../decks';
import { newGame, shuffle } from './deal';
import { drawCard, recycleDraft } from './draw';
import { foundationCounter, isWon, totalCards } from './selectors';
import { tryMove } from './moves';
import { makeState, seqRng } from './testUtils';
import type { Card, GameState } from './types';

function allIds(s: GameState): string[] {
  return [...s.source, ...s.draft, ...s.tableau.flat().map((c) => c.id)];
}

// 6 categories with 3..8 items => 39 cards, different counts from starter.
function altDeck(): Card[] {
  const raw: Card[] = [];
  for (let k = 0; k < 6; k++) {
    raw.push({ id: `k${k}t`, categoryTitle: `Cat${k}`, itemName: `Cat${k}`, isTitle: true });
    for (let i = 0; i < k + 3; i++) {
      raw.push({ id: `k${k}i${i}`, categoryTitle: `Cat${k}`, itemName: `thing ${k}-${i}`, isTitle: false });
    }
  }
  return parseDeck(JSON.parse(JSON.stringify(raw)));
}

describe('deal', () => {
  it('AC-3: new game has columns 4/5/6/7/8, only last card face up, source 56', () => {
    const s = newGame(activeDeck, seqRng(7));
    expect(s.tableau.map((c) => c.length)).toEqual([4, 5, 6, 7, 8]);
    for (const col of s.tableau) {
      col.forEach((c, i) => expect(c.faceUp).toBe(i === col.length - 1));
    }
    expect(s.source).toHaveLength(56);
    expect(s.draft).toHaveLength(0);
  });

  it('AC-3: all 86 ids appear exactly once', () => {
    const s = newGame(activeDeck, seqRng(3));
    const ids = allIds(s);
    expect(ids).toHaveLength(86);
    expect(new Set(ids).size).toBe(86);
    expect([...ids].sort()).toEqual(activeDeck.map((c) => c.id).sort());
    expect(totalCards(s)).toBe(86);
  });

  it('AC-3: initial scalars are score 0, playing, five empty slots', () => {
    const s = newGame(activeDeck, seqRng(3));
    expect(s.score).toBe(0);
    expect(s.phase).toBe('playing');
    expect(s.foundation).toEqual([null, null, null, null, null]);
    expect(s.clearedCategories).toEqual([]);
    expect(isWon(s)).toBe(false);
  });

  it('AC-3: same seed gives same deal, different seed gives different deal', () => {
    const a = newGame(activeDeck, seqRng(11));
    const b = newGame(activeDeck, seqRng(11));
    const c = newGame(activeDeck, seqRng(12));
    expect(allIds(a)).toEqual(allIds(b));
    expect(allIds(a)).not.toEqual(allIds(c));
  });

  it('AC-3: newGame works with the default rng and does not mutate the deck', () => {
    const copy = JSON.parse(JSON.stringify(activeDeck));
    const s = newGame(activeDeck);
    expect(s.source).toHaveLength(56);
    expect(activeDeck).toEqual(copy);
  });

  it('AC-3: shuffle returns a permutation without mutating its input', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const out = shuffle(input, seqRng(5));
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect([...out].sort((x, y) => x - y)).toEqual(input);
    expect(out).not.toBe(input);
  });

  it('AC-3: newGame throws when the deck cannot fill the tableau', () => {
    const tiny: Card[] = [
      { id: 'a0', categoryTitle: 'A', itemName: 'A', isTitle: true },
      { id: 'a1', categoryTitle: 'A', itemName: 'x', isTitle: false },
    ];
    expect(() => newGame(tiny, seqRng(1))).toThrow();
  });

  it('AC-2: an alternate deck deals with no code change', () => {
    const deck = altDeck();
    expect(deck).toHaveLength(39);
    const s = newGame(deck, seqRng(9));
    expect(s.tableau.map((c) => c.length)).toEqual([4, 5, 6, 7, 8]);
    expect(s.source).toHaveLength(9);
    expect(new Set(allIds(s)).size).toBe(39);
    expect(s.catalog.totals).toEqual({ Cat0: 3, Cat1: 4, Cat2: 5, Cat3: 6, Cat4: 7, Cat5: 8 });
  });

  it('AC-2: an alternate deck can be played: draw, recycle and clear a category', () => {
    const deck = altDeck();
    let s = newGame(deck, seqRng(9));
    const first = s.source[s.source.length - 1];
    s = drawCard(s);
    expect(s.draft).toEqual([first]);
    while (s.source.length > 0) s = drawCard(s);
    s = recycleDraft(s);
    expect(s.draft).toHaveLength(0);
    expect(s.source).toHaveLength(9);
    expect(s.source[s.source.length - 1]).toBe(first);

    const cat = buildCatalog(deck);
    expect(cat.totals['Cat0']).toBe(3);
    const near = makeState(
      {
        source: [],
        draft: ['k0i2'],
        tableau: [[['k1t', true]], [], [], [], []],
        foundation: [{ titleId: 'k0t', itemIds: ['k0i0', 'k0i1'] }, null, null, null, null],
      },
      deck,
    );
    expect(foundationCounter(near, 0)).toEqual({ title: 'Cat0', collected: 2, total: 3 });
    const r = tryMove(near, { zone: 'draft' }, { zone: 'foundation', slot: 0 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.score).toBe(100);
      expect(r.state.foundation[0]).toBeNull();
    }
  });
});
