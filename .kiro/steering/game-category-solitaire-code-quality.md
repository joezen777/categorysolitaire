---
inclusion: always
---
# Code structure and game correctness

Imported from the "Steering: code structure and game correctness" section of `AGENTS.md` on `claude.cli.opus-5-5.steering` (same file on the sonnet branch).

- Use React, Vite and MUI. Keep deck data, game rules/state transitions, presentation, input handling and audio separate. Prefer small cohesive modules and direct composition. No single component holds the whole game. No speculative framework layers.
- One authoritative game state. Stable unique card ids. Title/item roles are explicit. Derive counts and completion from the deck data. Do not scatter category names, item totals or deck-specific conditions through components. A replacement deck is a data change.
- Express legal moves and transitions as pure functions. Validate the whole move before changing state. Move groups atomically. Never mutate React state in place. Never use DOM position as game truth. An illegal input leaves card order, revealed state and score unchanged.
- Drag-and-drop and tap-to-move use the same validation and transition path. Reveal the newly exposed tableau card after the move. Recycle the stock in the specified order. Award 100 points once per completed category. Decide victory from the full remaining state.
- Timers, audio contexts, listeners and animations stay outside the rule engine and are cleaned up. Rapid taps, repeated drops, or a restart during completion must not duplicate cards, award points twice, or leave delayed effects on a new game.
- Smallest dependency set that meets the prompt. Commit the lockfile. No backend, accounts, online services, persistence, external audio downloads or unrelated features. No unsafe HTML injection, broad error suppression, placeholder controls or silent failure.
