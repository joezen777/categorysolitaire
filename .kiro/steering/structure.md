---
inclusion: always
---
# Structure

```
app/src/decks/starter.json   array of { id, categoryTitle, itemName }, 15 categories
app/src/game/                pure rule functions + state transitions (no React)
app/src/ui/                  components, hooks (drag + tap use the same move path)
app/src/audio/               Web Audio engine
app/README.md                run, test, swap decks
```
- Deck is data only. No category names or counts in components.
- One authoritative game state. Stable unique card ids. Title/item role is explicit.
- Validate the whole move first. Illegal move changes nothing. Groups move atomically.
- Timers, audio, listeners stay outside the rule engine and are cleaned up. Restart must cancel pending effects.
- The existing QA harness (`scripts/qa/`, `qa/`, `tests/qa-*`) is not part of the app. Do not edit it unless asked.
