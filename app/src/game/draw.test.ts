import { describe, expect, it } from 'vitest';
import { activeDeck } from '../decks';
import { newGame } from './deal';
import { drawCard, recycleDraft } from './draw';
import { makeState, seqRng } from './testUtils';
import type { Card } from './types';

const deck: Card[] = ['a0', 'a1', 'a2', 'a3', 'a4'].map((id, i) => ({
  id,
  categoryTitle: 'Alpha',
  itemName: i === 0 ? 'Alpha' : `item-${id}`,
  isTitle: i === 0,
}));

const empty = { tableau: [[], [], [], [], []] as [string, boolean][][] };

describe('draw', () => {
  it('AC-4: draw moves the top source card to the draft', () => {
    const s = makeState({ ...empty, source: ['a1', 'a2', 'a3'], draft: [] }, deck);
    const n = drawCard(s);
    expect(n.source).toEqual(['a1', 'a2']);
    expect(n.draft).toEqual(['a3']);
    expect(s.source).toEqual(['a1', 'a2', 'a3']);
    expect(s.draft).toEqual([]);
  });

  it('AC-4: successive draws stack on the draft top', () => {
    let s = makeState({ ...empty, source: ['a1', 'a2', 'a3'], draft: [] }, deck);
    s = drawCard(drawCard(s));
    expect(s.draft).toEqual(['a3', 'a2']);
    expect(s.source).toEqual(['a1']);
  });

  it('AC-4: drawing from an empty source changes nothing', () => {
    const s = makeState({ ...empty, source: [], draft: ['a1'] }, deck);
    expect(drawCard(s)).toBe(s);
  });

  it('AC-4: draw does nothing when the game is not playing', () => {
    const s = { ...makeState({ ...empty, source: ['a1'], draft: [] }, deck), phase: 'won' as const };
    expect(drawCard(s)).toBe(s);
  });

  it('AC-4: recycle reverses the draft into the source and empties the draft', () => {
    const s = makeState({ ...empty, source: [], draft: ['a1', 'a2', 'a3'] }, deck);
    const n = recycleDraft(s);
    expect(n.source).toEqual(['a3', 'a2', 'a1']);
    expect(n.draft).toEqual([]);
    expect(s.draft).toEqual(['a1', 'a2', 'a3']);
  });

  it('AC-4: after recycle the first drawn card is drawn first again', () => {
    let s = makeState({ ...empty, source: ['a3', 'a2', 'a1'], draft: [] }, deck);
    const firstPass: string[] = [];
    while (s.source.length) {
      s = drawCard(s);
      firstPass.push(s.draft[s.draft.length - 1]);
    }
    expect(firstPass).toEqual(['a1', 'a2', 'a3']);
    s = recycleDraft(s);
    const secondPass: string[] = [];
    while (s.source.length) {
      s = drawCard(s);
      secondPass.push(s.draft[s.draft.length - 1]);
    }
    expect(secondPass).toEqual(firstPass);
  });

  it('AC-4: recycle is refused while the source has cards or the draft is empty', () => {
    const a = makeState({ ...empty, source: ['a1'], draft: ['a2'] }, deck);
    expect(recycleDraft(a)).toBe(a);
    const b = makeState({ ...empty, source: [], draft: [] }, deck);
    expect(recycleDraft(b)).toBe(b);
  });

  it('AC-4: a full real game cycles all 56 source cards and keeps every id', () => {
    let s = newGame(activeDeck, seqRng(21));
    const order = [...s.source].reverse();
    for (let i = 0; i < 56; i++) s = drawCard(s);
    expect(s.source).toHaveLength(0);
    expect(s.draft).toEqual(order);
    s = recycleDraft(s);
    expect(s.draft).toHaveLength(0);
    expect(s.source).toHaveLength(56);
    s = drawCard(s);
    expect(s.draft).toEqual([order[0]]);
  });
});
