import type { Card, GameEvent, GameState, IllegalReason, Loc, MoveResult, TableauCard } from './types';
import { getCard, isWon } from './selectors';
import { DEFAULT_CONFIG } from './config';

type Pick = { ok: true; ids: string[]; cards: Card[] } | { ok: false; reason: IllegalReason };

function pick(state: GameState, from: Loc): Pick {
  if (from.zone === 'draft') {
    const id = state.draft[state.draft.length - 1];
    if (id === undefined) return { ok: false, reason: 'invalid-source' };
    return { ok: true, ids: [id], cards: [getCard(state, id)] };
  }
  if (from.zone === 'tableau') {
    const col = state.tableau[from.col];
    if (!col || !Number.isInteger(from.index) || from.index < 0 || from.index >= col.length) {
      return { ok: false, reason: 'invalid-source' };
    }
    const group = col.slice(from.index);
    if (!group[0].faceUp) return { ok: false, reason: 'face-down' };
    if (group.some((c) => !c.faceUp)) return { ok: false, reason: 'not-a-run' };
    const cards = group.map((c) => getCard(state, c.id));
    if (cards[0].isTitle) {
      if (cards.length > 1) return { ok: false, reason: 'not-a-run' };
    } else if (cards.some((c) => c.isTitle || c.categoryTitle !== cards[0].categoryTitle)) {
      return { ok: false, reason: 'not-a-run' };
    }
    return { ok: true, ids: group.map((c) => c.id), cards };
  }
  return { ok: false, reason: 'invalid-source' };
}

function targetOk(state: GameState, from: Loc, cards: Card[], to: Loc): IllegalReason | null {
  const head = cards[0];
  if (to.zone === 'tableau') {
    const col = state.tableau[to.col];
    if (!col) return 'bad-target';
    if (from.zone === 'tableau' && from.col === to.col) return 'same-place';
    if (col.length === 0) return null;
    const bottom = col[col.length - 1];
    const b = getCard(state, bottom.id);
    if (bottom.faceUp && !b.isTitle && b.categoryTitle === head.categoryTitle) return null;
    return 'bad-target';
  }
  if (to.zone === 'foundation') {
    if (cards.length !== 1) return 'bad-target';
    if (!Number.isInteger(to.slot) || to.slot < 0 || to.slot >= state.foundation.length) return 'bad-target';
    const slot = state.foundation[to.slot];
    if (slot === null) return head.isTitle ? null : 'bad-target';
    if (head.isTitle) return 'bad-target';
    return getCard(state, slot.titleId).categoryTitle === head.categoryTitle ? null : 'bad-target';
  }
  return 'bad-target';
}

export function tryMove(state: GameState, from: Loc, to: Loc): MoveResult {
  if (state.phase !== 'playing') return { ok: false, state, reason: 'game-over' };
  const p = pick(state, from);
  if (!p.ok) return { ok: false, state, reason: p.reason };
  const bad = targetOk(state, from, p.cards, to);
  if (bad) return { ok: false, state, reason: bad };

  const events: GameEvent[] = [{ type: 'moved' }];
  let source = state.source;
  let draft = state.draft;
  let tableau: TableauCard[][] = state.tableau.slice();
  let foundation = state.foundation.slice();
  let score = state.score;
  let clearedCategories = state.clearedCategories;

  // remove from origin
  if (from.zone === 'draft') {
    draft = draft.slice(0, -1);
  } else if (from.zone === 'tableau') {
    let rest = tableau[from.col].slice(0, from.index);
    if (rest.length > 0 && !rest[rest.length - 1].faceUp) {
      const last = rest[rest.length - 1];
      rest = [...rest.slice(0, -1), { id: last.id, faceUp: true }];
      events.push({ type: 'revealed', cardId: last.id });
    }
    tableau[from.col] = rest;
  }

  // add to destination
  if (to.zone === 'tableau') {
    tableau[to.col] = [...tableau[to.col], ...p.ids.map((id) => ({ id, faceUp: true }))];
  } else if (to.zone === 'foundation') {
    const head = p.cards[0];
    const slot = foundation[to.slot];
    if (slot === null) {
      foundation[to.slot] = { titleId: head.id, itemIds: [] };
    } else {
      const itemIds = [...slot.itemIds, head.id];
      const category = head.categoryTitle;
      if (itemIds.length === state.catalog.totals[category]) {
        const points = DEFAULT_CONFIG.pointsPerCategory;
        foundation[to.slot] = null;
        score += points;
        clearedCategories = [...clearedCategories, category];
        events.push({ type: 'cleared', category, slot: to.slot, cardIds: [slot.titleId, ...itemIds], points });
      } else {
        foundation[to.slot] = { titleId: slot.titleId, itemIds };
      }
    }
  }

  let next: GameState = { ...state, source, draft, tableau, foundation, score, clearedCategories };
  if (isWon(next)) {
    next = { ...next, phase: 'won' };
    events.push({ type: 'won' });
  }
  return { ok: true, state: next, events };
}

export function legalTargets(state: GameState, from: Loc): Loc[] {
  const out: Loc[] = [];
  state.tableau.forEach((col, c) => {
    const to: Loc = { zone: 'tableau', col: c, index: Math.max(0, col.length - 1) };
    if (tryMove(state, from, to).ok) out.push(to);
  });
  state.foundation.forEach((_, s) => {
    const to: Loc = { zone: 'foundation', slot: s };
    if (tryMove(state, from, to).ok) out.push(to);
  });
  return out;
}

export function isPickable(state: GameState, from: Loc): boolean {
  return state.phase === 'playing' && pick(state, from).ok;
}
