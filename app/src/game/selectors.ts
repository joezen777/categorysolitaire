import type { Card, GameState } from './types';

export function getCard(state: GameState, id: string): Card {
  const c = state.catalog.cards[id];
  if (!c) throw new Error(`Unknown card ${id}`);
  return c;
}

export function foundationCounter(
  state: GameState,
  slot: number,
): { title: string; collected: number; total: number } | null {
  const s = state.foundation[slot];
  if (!s) return null;
  const title = getCard(state, s.titleId).categoryTitle;
  return { title, collected: s.itemIds.length, total: state.catalog.totals[title] ?? 0 };
}

export function isWon(state: GameState): boolean {
  return (
    state.source.length === 0 &&
    state.draft.length === 0 &&
    state.tableau.every((c) => c.length === 0) &&
    state.foundation.every((s) => s === null)
  );
}

export function totalCards(state: GameState): number {
  return (
    state.source.length +
    state.draft.length +
    state.tableau.reduce((n, c) => n + c.length, 0) +
    state.foundation.reduce((n, s) => n + (s ? 1 + s.itemIds.length : 0), 0)
  );
}

export function quitGame(state: GameState): GameState {
  return { ...state, phase: 'quit' };
}
