import type { Card, GameState } from './types';
import { activeDeck, buildCatalog } from '../decks';

export function seqRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeState(
  layout: {
    source?: string[];
    draft?: string[];
    tableau?: [string, boolean][][];
    foundation?: ({ titleId: string; itemIds: string[] } | null)[];
    score?: number;
  },
  deck: Card[] = activeDeck,
): GameState {
  const foundation = [...(layout.foundation ?? [])];
  while (foundation.length < 5) foundation.push(null);
  return {
    catalog: buildCatalog(deck),
    source: layout.source ?? [],
    draft: layout.draft ?? [],
    tableau: (layout.tableau ?? []).map((col) => col.map(([id, faceUp]) => ({ id, faceUp }))),
    foundation,
    score: layout.score ?? 0,
    clearedCategories: [],
    phase: 'playing',
  };
}
