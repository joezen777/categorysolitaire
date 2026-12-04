import type { Card, GameState } from './types';
import { buildCatalog } from '../decks';
import { DEFAULT_CONFIG } from './config';

export interface GameConfig {
  tableauSizes: readonly number[];
  foundationSlots: number;
  pointsPerCategory: number;
}

export function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function newGame(
  deck: readonly Card[],
  rng: () => number = Math.random,
  config: GameConfig = DEFAULT_CONFIG,
): GameState {
  const need = config.tableauSizes.reduce((a, b) => a + b, 0);
  if (deck.length < need) throw new Error(`Deck needs at least ${need} cards`);
  const catalog = buildCatalog(deck);
  const ids = shuffle(
    deck.map((c) => c.id),
    rng,
  );
  let pos = 0;
  const tableau = config.tableauSizes.map((size) => {
    const col = ids.slice(pos, pos + size).map((id, i, arr) => ({ id, faceUp: i === arr.length - 1 }));
    pos += size;
    return col;
  });
  return {
    catalog,
    source: ids.slice(pos),
    draft: [],
    tableau,
    foundation: Array.from({ length: config.foundationSlots }, () => null),
    score: 0,
    clearedCategories: [],
    phase: 'playing',
  };
}
