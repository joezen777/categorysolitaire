---
inclusion: always
---
# Platform structure (all games)

```
app/src/decks|levels/   game content as data (swappable)
app/src/game/           pure rules and state transitions, no React
app/src/ui/             components and input hooks
app/src/audio/          Web Audio engine
app/src/features/       shared modules: rewards, auth (see feature-*.md)
app/README.md           run, test, swap content
```
- Content is data. No game-specific names or counts in components.
- One authoritative state. Stable ids. Validate a whole move before changing state; illegal input changes nothing.
- Timers, audio, listeners stay outside the rule engine and are cleaned up. Restart cancels pending effects.
- Cross-game features live in `app/src/features/<name>/` behind a small interface so a game can adopt or skip them.
- The QA harness (`scripts/qa/`, `qa/`, `tests/qa-*`) is not part of the app. Do not edit it unless asked.
