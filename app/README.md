# Category Solitaire

Mobile-first solitaire where cards are categories (a title card plus item cards). React, TypeScript, Vite, MUI, `@dnd-kit/core`, Vitest.

## Run

```bash
cd app
npm ci
npm run dev        # dev server
npm run build      # type check and production build
```

## Test

```bash
npm test           # vitest run, picks up src/**/*.test.ts(x)
```

## Swap the deck

The deck is one JSON array in `src/decks/starter.json`. Each entry:

```json
{ "id": "c01", "categoryTitle": "King", "itemName": "King", "isTitle": true }
```

- `id`: unique string.
- `categoryTitle`: category name, shared by the title card and its items.
- `itemName`: text shown on the card. For a title card it equals `categoryTitle`.
- `isTitle`: `true` marks the single title card of a category. Items use `false`.

Rules: each category has exactly one title card and at least one item. Counts such as "x/y" are derived from the items. The deck needs at least 30 cards (4+5+6+7+8 tableau cards). Replace the file and nothing else changes.

## Layout

- `src/decks/` deck data and parsing
- `src/game/` pure rules (`tryMove` is shared by drag and tap)
- `src/audio/` Web Audio sounds (procedural, no audio files)
- `src/ui/` React components and input wiring
