import type { GameState } from './types';

export function drawCard(state: GameState): GameState {
  if (state.phase !== 'playing' || state.source.length === 0) return state;
  const source = state.source.slice(0, -1);
  const top = state.source[state.source.length - 1];
  return { ...state, source, draft: [...state.draft, top] };
}

export function recycleDraft(state: GameState): GameState {
  if (state.phase !== 'playing' || state.source.length > 0 || state.draft.length === 0) return state;
  return { ...state, source: [...state.draft].reverse(), draft: [] };
}
