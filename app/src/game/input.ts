import type { GameState, Loc, MoveResult } from './types';
import { isPickable, tryMove } from './moves';

export interface TapOutcome {
  selection: Loc | null;
  result: MoveResult | null;
  kind: 'select' | 'deselect' | 'move' | 'illegal' | 'ignore';
}

function sameLoc(a: Loc, b: Loc): boolean {
  if (a.zone !== b.zone) return false;
  if (a.zone === 'draft') return true;
  if (a.zone === 'tableau' && b.zone === 'tableau') return a.col === b.col && a.index === b.index;
  if (a.zone === 'foundation' && b.zone === 'foundation') return a.slot === b.slot;
  return false;
}

export function resolveTap(state: GameState, selection: Loc | null, tapped: Loc): TapOutcome {
  if (selection === null) {
    return isPickable(state, tapped)
      ? { selection: tapped, result: null, kind: 'select' }
      : { selection: null, result: null, kind: 'ignore' };
  }
  if (sameLoc(selection, tapped)) return { selection: null, result: null, kind: 'deselect' };
  const result = tryMove(state, selection, tapped);
  return { selection: null, result, kind: result.ok ? 'move' : 'illegal' };
}

export function resolveDrop(state: GameState, from: Loc, to: Loc): MoveResult {
  return tryMove(state, from, to);
}
