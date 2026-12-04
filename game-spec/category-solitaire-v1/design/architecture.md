# Architecture: Category Solitaire v1

AC numbers are those in TASK.md (AC-1..AC-18, already numbered).

## Components

All paths under `app/`. Only `app/` and `game-spec/` change. Rules are pure TS with no React, timers or audio.

| Path | Role |
|---|---|
| `package.json`, `package-lock.json`, `tsconfig*.json`, `vite.config.ts`, `index.html` | Vite + React + TS strict. Scripts: `dev`, `build` (`tsc -b && vite build`), `test` (`vitest run`). Deps: react, react-dom, @mui/material, @emotion/react, @emotion/styled, @dnd-kit/core. Dev: vite, @vitejs/plugin-react, typescript, vitest, @types/react, @types/react-dom. No other deps (no icons package, no testing-library, no @types/node: tests use `import.meta.glob(..., {query:'?raw'})`). |
| `src/decks/starter.json` | Deck data (FR-1/2): array of `{id, categoryTitle, itemName, isTitle}`. Title card: `isTitle:true`, `itemName` equals `categoryTitle`. 86 entries, ids `c01`.. unique. |
| `src/decks/index.ts` | `parseDeck`, `buildCatalog`, `activeDeck` (the only import of `starter.json`). |
| `src/game/types.ts` | Shared types. |
| `src/game/config.ts` | `DEFAULT_CONFIG = { tableauSizes:[4,5,6,7,8], foundationSlots:5, pointsPerCategory:100 }`. |
| `src/game/deal.ts` | `shuffle`, `newGame`. |
| `src/game/draw.ts` | `drawCard`, `recycleDraft`. |
| `src/game/moves.ts` | `tryMove`, `legalTargets`, `isPickable`. |
| `src/game/selectors.ts` | `getCard`, `foundationCounter`, `isWon`, `totalCards`. |
| `src/game/input.ts` | `resolveTap`, `resolveDrop`. Both call `tryMove`. |
| `src/audio/sound.ts` | Web Audio engine, outside rules. |
| `src/ui/effects.ts` | `createEffectScheduler`: cancellable timers (glitter, restart safety). |
| `src/ui/layout.ts` | `columnLayout`: pure stack offsets. |
| `src/ui/useGame.ts` | Hook: holds `GameState`, calls game functions, forwards events to audio and glitter. |
| `src/ui/App.tsx`, `Board.tsx`, `CardView.tsx`, `Piles.tsx`, `FoundationRow.tsx`, `TableauColumn.tsx`, `MenuCog.tsx`, `WinModal.tsx`, `QuitScreen.tsx`, `src/main.tsx`, `src/ui/theme.ts` | Presentation and dnd-kit wiring (`DndContext`, `useDraggable`, `useDroppable`). No rule logic. |
| `README.md` | Run, test, swap deck, `isTitle` field (AC-18). |

Data shapes (`src/game/types.ts`):

```ts
export interface Card { id: string; categoryTitle: string; itemName: string; isTitle: boolean }
export interface Catalog {
  cards: Readonly<Record<string, Card>>;
  totals: Readonly<Record<string, number>>;   // categoryTitle -> item count (isTitle=false), derived
  categories: readonly string[];              // categoryTitle in deck order
}
export interface TableauCard { id: string; faceUp: boolean }
export interface FoundationSlot { titleId: string; itemIds: string[] }
export interface GameState {
  catalog: Catalog;                           // immutable, shared across states
  source: string[];                           // top = last element; always face down
  draft: string[];                            // top = last element; always face up
  tableau: TableauCard[][];                   // bottom card = last element
  foundation: (FoundationSlot | null)[];
  score: number;
  clearedCategories: string[];
  phase: 'playing' | 'won' | 'quit';
}
export type Loc =
  | { zone: 'draft' }
  | { zone: 'tableau'; col: number; index: number }   // as `to`, `index` is ignored
  | { zone: 'foundation'; slot: number };              // as `from`: never movable
export type IllegalReason =
  | 'invalid-source' | 'face-down' | 'not-a-run' | 'same-place' | 'bad-target' | 'game-over';
export type GameEvent =
  | { type: 'moved' }
  | { type: 'revealed'; cardId: string }
  | { type: 'cleared'; category: string; slot: number; cardIds: string[]; points: number }
  | { type: 'won' };
export type MoveResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; state: GameState; reason: IllegalReason };   // state is the same reference passed in
```

Rule decisions in code (from TASK.md): title card is always a run of one (A-8: nothing lands on a title card). Foundation accepts one card per move. Cards in a foundation slot do not move out. Cleared category is removed at once by the engine; glitter is a UI overlay driven by the `cleared` event.

## Interfaces

All functions are pure unless noted. None mutate their arguments. Importers use these exact paths.

`src/decks/index.ts`
```ts
export function parseDeck(raw: unknown): Card[];           // throws Error on: non-array, missing/mistyped field, duplicate id, category without title or with 0 items, >1 title per category
export function buildCatalog(deck: readonly Card[]): Catalog;
export const activeDeck: Card[];                           // parseDeck(starter.json)
```

`src/game/deal.ts`
```ts
export interface GameConfig { tableauSizes: readonly number[]; foundationSlots: number; pointsPerCategory: number }
// from config.ts: export const DEFAULT_CONFIG: GameConfig
export function shuffle<T>(items: readonly T[], rng: () => number): T[];   // Fisher-Yates on a copy; rng returns [0,1)
export function newGame(deck: readonly Card[], rng?: () => number, config?: GameConfig): GameState;
// rng default Math.random, config default DEFAULT_CONFIG. Shuffles ids, deals tableauSizes[i] cards to column i, last card of each column faceUp, rest of cards -> source (all ids exactly once). score 0, phase 'playing', foundation = foundationSlots nulls. Throws Error if deck.length < sum(tableauSizes).
```

`src/game/draw.ts`
```ts
export function drawCard(state: GameState): GameState;      // source non-empty: pop source top, push on draft. Otherwise returns `state` (same ref). Same ref if phase !== 'playing'.
export function recycleDraft(state: GameState): GameState;  // only when source empty and draft non-empty: source = [...draft].reverse(), draft = []. Otherwise same ref.
```
Order contract: draft `[a,b,c]` (a drawn first) recycles to source `[c,b,a]`, so `a` draws first again.

`src/game/moves.ts`
```ts
export function tryMove(state: GameState, from: Loc, to: Loc): MoveResult;
export function legalTargets(state: GameState, from: Loc): Loc[];   // every `to` for which tryMove is ok; tableau targets use index = max(0, col.length-1)
export function isPickable(state: GameState, from: Loc): boolean;   // from is a valid movable source (face-up; run valid)
```
`tryMove` contract: validates the whole move first. On illegal returns `{ok:false, state, reason}` with `state === input`. Rules:
- `from` draft: top card only. `from` tableau: card at `index` must be faceUp, and cards `index..end` must be all items of one category (or a single title card at the end).
- Title to: empty tableau column; tableau column whose bottom is a face-up item of the same category; empty foundation slot (single card).
- Item or run to: empty tableau column; column whose bottom is a face-up item of the same category. Single item to foundation slot holding its category title.
- Same column as source, `from` foundation, bad indexes, `phase !== 'playing'`: illegal.
- Success: moves the group atomically keeping order, reveals the new bottom card of the source column if face down (event `revealed`), adds `{type:'moved'}`. If a foundation slot reaches `itemIds.length === totals[category]`: slot -> null, `score += pointsPerCategory`, category appended to `clearedCategories`, event `cleared` (cardIds = title + items). If `isWon` afterwards: `phase='won'`, event `won`.
- Foundation item count rule: `itemIds` grows by one per accepted item.

`src/game/selectors.ts`
```ts
export function getCard(state: GameState, id: string): Card;
export function foundationCounter(state: GameState, slot: number): { title: string; collected: number; total: number } | null;  // null when slot empty
export function isWon(state: GameState): boolean;          // source, draft, every tableau column, every foundation slot all empty
export function totalCards(state: GameState): number;      // cards across source, draft, tableau, foundation
export function quitGame(state: GameState): GameState;     // phase 'quit'
```

`src/game/input.ts`
```ts
export interface TapOutcome {
  selection: Loc | null;                       // new selection
  result: MoveResult | null;                   // set only when a move was attempted
  kind: 'select' | 'deselect' | 'move' | 'illegal' | 'ignore';
}
export function resolveTap(state: GameState, selection: Loc | null, tapped: Loc): TapOutcome;
// no selection: tapped pickable -> select, else ignore. selection === tapped -> deselect. Else tryMove(state, selection, tapped): ok -> 'move', selection null; not ok -> 'illegal', selection null (A-7).
export function resolveDrop(state: GameState, from: Loc, to: Loc): MoveResult;   // = tryMove(state, from, to)
```

`src/audio/sound.ts` (impure, outside rules)
```ts
export type SoundKind = 'error' | 'warning' | 'success';
export interface SoundEngine {
  resume(): void;                  // call from a user gesture; creates/resumes AudioContext; no-op if unsupported
  play(kind: SoundKind): void;     // no-op when muted, unsupported, or not resumed; never throws
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  dispose(): void;                 // closes context
}
export function createSoundEngine(createContext?: () => AudioContext | null): SoundEngine;   // default factory uses window.AudioContext ?? webkitAudioContext; muted starts false
```

`src/ui/effects.ts`
```ts
export interface EffectScheduler { schedule(fn: () => void, ms: number): void; cancelAll(): void; pending(): number }
export function createEffectScheduler(): EffectScheduler;   // setTimeout based; cancelAll clears all and drops fn; a fired timer removes itself
```

`src/ui/layout.ts`
```ts
export interface StackMetrics { cardHeight: number; faceDownStep: number; faceUpStep: number }
export function columnLayout(faceUp: readonly boolean[], m: StackMetrics): { tops: number[]; height: number };
// tops[0]=0; tops[i]=tops[i-1] + (faceUp[i-1] ? faceUpStep : faceDownStep); height = (n===0 ? cardHeight : tops[n-1]+cardHeight). The last card shows full height; covered cards show a strip of faceUpStep.
```

`src/ui/useGame.ts`
```ts
export interface GameApi {
  state: GameState; selection: Loc | null; glitter: { slot: number; title: string }[]; muted: boolean;
  draw(): void; recycle(): void; tap(loc: Loc): void; drop(from: Loc, to: Loc): MoveResult;
  restart(): void; quit(): void; toggleSound(): void;
}
export function useGame(deck?: Card[]): GameApi;   // default activeDeck
```
`restart` calls `scheduler.cancelAll()`, clears glitter and selection, then `newGame`. Unmount cancels timers and disposes audio. Events map to sound: illegal -> `error` (drop) or `warning` (tap target), `cleared` -> `success` + glitter ~1000 ms (A-9).

UI components (props use only game types):
```ts
// src/ui/App.tsx
export default function App(): JSX.Element;
// src/ui/CardView.tsx
export interface CardViewProps { card: Card; faceUp: boolean; compact?: boolean; selected?: boolean; legalTarget?: boolean; totalInCategory?: number }
export function CardView(props: CardViewProps): JSX.Element;      // title card shows categoryTitle + total; item shows itemName; compact = label strip
```
Stable DOM hooks for browser checks: `data-testid` = `source`, `draft`, `slot-<n>`, `col-<n>`, `card-<id>`, `score`, `menu-button`, `win-modal`.

## Plan

1. Scaffold Vite React TS app, deps, lockfile, tsconfig strict, vitest config - `app/package.json`, `app/package-lock.json`, `app/tsconfig*.json`, `app/vite.config.ts`, `app/index.html` - covers: AC-17 - verify: `cd app && npm ci && npm run build`
2. Types and config - `app/src/game/types.ts`, `config.ts` - covers: AC-3 - verify: `cd app && npx tsc -b`
3. Starter deck JSON and `parseDeck`/`buildCatalog` with tests - `app/src/decks/starter.json`, `index.ts`, `deck.test.ts` - covers: AC-1, AC-2 - verify: `cd app && npx vitest run src/decks`
4. Shuffle and deal with tests - `app/src/game/deal.ts`, `deal.test.ts` - covers: AC-3, AC-2 - verify: `cd app && npx vitest run src/game/deal.test.ts`
5. Selectors with tests - `app/src/game/selectors.ts`, `selectors.test.ts` - covers: AC-10, AC-12 - verify: `cd app && npx vitest run src/game/selectors.test.ts`
6. Draw and recycle with tests - `app/src/game/draw.ts`, `draw.test.ts` - covers: AC-4 - verify: `cd app && npx vitest run src/game/draw.test.ts`
7. `tryMove` title-card and item rules, group move, illegal no-change - `app/src/game/moves.ts`, `moves.test.ts` - covers: AC-5, AC-6, AC-8 - verify: `cd app && npx vitest run src/game/moves.test.ts`
8. Foundation rules, reveal - `app/src/game/moves.ts`, `foundation.test.ts` - covers: AC-7, AC-9, AC-10 - verify: `cd app && npx vitest run src/game/foundation.test.ts`
9. Clear, score once, win - `app/src/game/moves.ts`, `clear.test.ts` - covers: AC-11, AC-12 - verify: `cd app && npx vitest run src/game/clear.test.ts`
10. `legalTargets`, `isPickable` - `app/src/game/moves.ts`, `moves.test.ts` - covers: AC-5..7 - verify: `cd app && npx vitest run src/game`
11. Shared input resolvers (tap and drop) with tests - `app/src/game/input.ts`, `input.test.ts` - covers: AC-13 - verify: `cd app && npx vitest run src/game/input.test.ts`
12. Sound engine with tests (fake AudioContext) - `app/src/audio/sound.ts`, `sound.test.ts` - covers: AC-14, AC-15 - verify: `cd app && npx vitest run src/audio`
13. Effect scheduler with tests - `app/src/ui/effects.ts`, `effects.test.ts` - covers: AC-11 - verify: `cd app && npx vitest run src/ui/effects.test.ts`
14. Stack layout with tests - `app/src/ui/layout.ts`, `layout.test.ts` - covers: AC-16 - verify: `cd app && npx vitest run src/ui/layout.test.ts`
15. `useGame` hook - `app/src/ui/useGame.ts` - covers: AC-11, AC-13, AC-14 - verify: `cd app && npm run build`
16. Theme, `CardView`, face and back designs - `app/src/ui/theme.ts`, `CardView.tsx` - covers: AC-12, AC-16 - verify: `cd app && npm run build`
17. Source/draft piles and foundation row with counter and glitter overlay - `app/src/ui/Piles.tsx`, `FoundationRow.tsx` - covers: AC-10, AC-11 - verify: `cd app && npm run build`
18. Tableau columns with absolute positioning - `app/src/ui/TableauColumn.tsx` - covers: AC-16 - verify: `cd app && npm run build`
19. Board, dnd-kit wiring, tap selection, bounce back - `app/src/ui/Board.tsx`, `App.tsx`, `main.tsx` - covers: AC-13, AC-8 - verify: `cd app && npm run build`
20. Cog menu, quit screen, win modal, focus handling - `app/src/ui/MenuCog.tsx`, `QuitScreen.tsx`, `WinModal.tsx` - covers: AC-12, AC-14 - verify: `cd app && npm run build`
21. Static checks (no audio files, no network calls, README present) - `app/src/static.test.ts` - covers: AC-15, AC-17, AC-18 - verify: `cd app && npx vitest run src/static.test.ts`
22. README - `app/README.md` - covers: AC-18 - verify: `cd app && npx vitest run src/static.test.ts`
23. Full gate - covers: AC-17 - verify: `cd app && npm ci && npm run build && npm test && (npm run dev -- --host 127.0.0.1 --port 5173 & sleep 5; curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5173/; kill %1)`
24. Browser checks at 390px and 1280px: drag, tap, bounce, menu, win, no horizontal scroll - covers: AC-8, AC-12, AC-13, AC-14, AC-16 - verify: manual browser run, record results in `game-spec/category-solitaire-v1/progress/`

## AC map

| AC | Test file | Test name prefix |
|---|---|---|
| AC-1 | `app/src/decks/deck.test.ts` | `AC-1:` |
| AC-2 | `app/src/decks/deck.test.ts`, `app/src/game/deal.test.ts` | `AC-2:` |
| AC-3 | `app/src/game/deal.test.ts` | `AC-3:` |
| AC-4 | `app/src/game/draw.test.ts` | `AC-4:` |
| AC-5 | `app/src/game/moves.test.ts` | `AC-5:` |
| AC-6 | `app/src/game/moves.test.ts` | `AC-6:` |
| AC-7 | `app/src/game/foundation.test.ts` | `AC-7:` |
| AC-8 | `app/src/game/moves.test.ts` (deep-equal state); bounce + sound by browser check (step 24) | `AC-8:` |
| AC-9 | `app/src/game/foundation.test.ts` | `AC-9:` |
| AC-10 | `app/src/game/selectors.test.ts`, `app/src/game/foundation.test.ts`; UI by browser check | `AC-10:` |
| AC-11 | `app/src/game/clear.test.ts`, `app/src/ui/effects.test.ts` | `AC-11:` |
| AC-12 | `app/src/game/clear.test.ts`; modal by browser check | `AC-12:` |
| AC-13 | `app/src/game/input.test.ts`; 390px drag and tap by browser check | `AC-13:` |
| AC-14 | `app/src/audio/sound.test.ts` (muted = no oscillator); menu by browser check | `AC-14:` |
| AC-15 | `app/src/static.test.ts`, `app/src/audio/sound.test.ts` | `AC-15:` |
| AC-16 | `app/src/ui/layout.test.ts`; widths by browser check | `AC-16:` |
| AC-17 | `app/src/static.test.ts` (no network APIs in src); `npm ci`, `build`, `test`, `curl` by step 23 | `AC-17:` |
| AC-18 | `app/src/static.test.ts` (README mentions run, test, swap deck, `isTitle`) | `AC-18:` |

Test helper `app/src/game/testUtils.ts` (not a test file): `makeState(partial)` builds a `GameState` from a small deck; `seqRng(seed)` gives a deterministic `rng`. Test writers and coder both use it. Signatures: `export function seqRng(seed: number): () => number; export function makeState(layout: { source?: string[]; draft?: string[]; tableau?: [string, boolean][][]; foundation?: ({ titleId: string; itemIds: string[] } | null)[]; score?: number }, deck?: Card[]): GameState;` (tableau pairs are `[cardId, faceUp]`; `deck` defaults to `activeDeck`; foundation padded with null to 5).

## Decisions

- UI folder is `app/src/ui/`, not `components/` - `platform-structure.md` and the rules/UX steering globs name `ui/`; `coding-standards.md` says `components/`. `ui/` wins (two files vs one); it is the same layer.
- `tryMove(state, from, to)` takes no catalog argument - catalog lives inside `GameState`, so the signature matches the spec exactly.
- Explicit `isTitle` field in the deck - spec asks for an explicit marker; category totals derive from items, nothing hardcoded.
- Engine clears a full category at once; glitter is a UI overlay - keeps rules pure and score awarded once; restart cancels the scheduler.
- Foundation takes one card per move and cards never leave it - spec allows only title/item placing there; avoids undefined rules.
- Tableau target is the column, `index` ignored - the rule only depends on the bottom card, never DOM position.
- `phase` in state for won/quit - one authoritative state; `restart` builds a fresh state.
- No testing-library or jsdom - UI behavior is covered by browser checks per steering; keeps deps minimal. Static checks use `import.meta.glob` raw imports.
- `deal` throws if deck has fewer cards than the tableau needs - alt decks (AC-2) need at least 30 cards.
- Icons: cog is a text/SVG glyph in a MUI `IconButton`, no `@mui/icons-material` - fewer deps.

## Open questions

None.
