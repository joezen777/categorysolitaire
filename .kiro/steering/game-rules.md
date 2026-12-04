---
inclusion: fileMatch
fileMatchPattern: "app/src/game/**,app/src/ui/**"
---
# Game rules (must be covered by tests)

- Title card goes to: empty column, item card of same category, or empty foundation slot.
- Item card goes to: item of same category, empty column, or foundation with same category title/item.
- Only face-up cards move. A stacked same-category sequence moves as one unit.
- After a move, reveal the new bottom card of the source column.
- Draw one card to draft. Empty source: tap slot to recycle, order inverted.
- Foundation shows `title x/y`. Full category: glitter, success sound, +100 once, slot freed.
- Win when draw, draft and tableau are all cleared.
- Illegal move: error sound, card returns, state and score unchanged.
- Tests: 4/5/6/7/8 deal, recycle inversion, legal/illegal moves, group move, auto-flip, counter, one-time scoring, win.
