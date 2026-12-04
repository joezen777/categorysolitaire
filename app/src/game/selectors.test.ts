import { describe, expect, it } from 'vitest';
import { activeDeck } from '../decks';
import { newGame } from './deal';
import { foundationCounter, getCard, isWon, quitGame, totalCards } from './selectors';
import { makeState, seqRng } from './testUtils';
import type { Card } from './types';

const mk = (id: string, categoryTitle: string, isTitle: boolean): Card => ({
  id,
  categoryTitle,
  itemName: isTitle ? categoryTitle : `item-${id}`,
  isTitle,
});
const DECK: Card[] = [mk('a0', 'Alpha', true), mk('a1', 'Alpha', false), mk('a2', 'Alpha', false), mk('b0', 'Beta', true), mk('b1', 'Beta', false)];
const none = { source: [], draft: [], tableau: [[], [], [], [], []] as [string, boolean][][] };

describe('selectors', () => {
  it('AC-10: counter reports title, collected and derived total', () => {
    const s = makeState({ ...none, foundation: [{ titleId: 'b0', itemIds: ['b1'] }, { titleId: 'a0', itemIds: ['a1'] }, null, null, null] }, DECK);
    expect(foundationCounter(s, 0)).toEqual({ title: 'Beta', collected: 1, total: 1 });
    expect(foundationCounter(s, 1)).toEqual({ title: 'Alpha', collected: 1, total: 2 });
    expect(foundationCounter(s, 2)).toBeNull();
  });

  it('AC-10: counter totals in a real deal come from the deck', () => {
    const s = newGame(activeDeck, seqRng(2));
    const title = activeDeck.find((c) => c.isTitle)!;
    const expected = activeDeck.filter((c) => !c.isTitle && c.categoryTitle === title.categoryTitle).length;
    const withSlot = { ...s, foundation: [{ titleId: title.id, itemIds: [] }, null, null, null, null] };
    expect(foundationCounter(withSlot, 0)).toEqual({ title: title.categoryTitle, collected: 0, total: expected });
  });

  it('AC-12: isWon is true only when every zone is empty', () => {
    expect(isWon(makeState(none, DECK))).toBe(true);
    expect(isWon(makeState({ ...none, source: ['a1'] }, DECK))).toBe(false);
    expect(isWon(makeState({ ...none, draft: ['a1'] }, DECK))).toBe(false);
    expect(isWon(makeState({ ...none, tableau: [[], [], [['a1', true]], [], []] }, DECK))).toBe(false);
    expect(isWon(makeState({ ...none, foundation: [null, null, null, { titleId: 'a0', itemIds: [] }, null] }, DECK))).toBe(false);
  });

  it('AC-3: totalCards counts every zone and getCard looks up by id', () => {
    const s = makeState(
      { source: ['a1'], draft: ['a2'], tableau: [[['b0', true]], [], [], [], []], foundation: [{ titleId: 'a0', itemIds: [] }, null, null, null, null] },
      DECK,
    );
    expect(totalCards(s)).toBe(4);
    expect(getCard(s, 'b0')).toEqual(DECK[3]);
    expect(totalCards(newGame(activeDeck, seqRng(1)))).toBe(86);
  });

  it('AC-14: quitGame sets phase quit without changing cards or score', () => {
    const s = newGame(activeDeck, seqRng(1));
    const q = quitGame(s);
    expect(q.phase).toBe('quit');
    expect(q.source).toEqual(s.source);
    expect(q.score).toBe(s.score);
    expect(s.phase).toBe('playing');
  });
});
