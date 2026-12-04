export interface Card {
  id: string;
  categoryTitle: string;
  itemName: string;
  isTitle: boolean;
}
export interface Catalog {
  cards: Readonly<Record<string, Card>>;
  totals: Readonly<Record<string, number>>;
  categories: readonly string[];
}
export interface TableauCard {
  id: string;
  faceUp: boolean;
}
export interface FoundationSlot {
  titleId: string;
  itemIds: string[];
}
export interface GameState {
  catalog: Catalog;
  source: string[];
  draft: string[];
  tableau: TableauCard[][];
  foundation: (FoundationSlot | null)[];
  score: number;
  clearedCategories: string[];
  phase: 'playing' | 'won' | 'quit';
}
export type Loc =
  | { zone: 'draft' }
  | { zone: 'tableau'; col: number; index: number }
  | { zone: 'foundation'; slot: number };
export type IllegalReason =
  | 'invalid-source'
  | 'face-down'
  | 'not-a-run'
  | 'same-place'
  | 'bad-target'
  | 'game-over';
export type GameEvent =
  | { type: 'moved' }
  | { type: 'revealed'; cardId: string }
  | { type: 'cleared'; category: string; slot: number; cardIds: string[]; points: number }
  | { type: 'won' };
export type MoveResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; state: GameState; reason: IllegalReason };
