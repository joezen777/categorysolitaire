---
inclusion: manual
---
# Feature: level streak reward (shared)

Include with `#feature-rewards-streak` when a game has levels.
- Win 7 levels in a row: grant a large coin prize. Streak length and prize are config, not constants in code.
- A loss, quit, or restart resets the streak.
- Pure module `app/src/features/rewards/`: `recordResult(state, "win"|"loss") -> state`, `claimPrize(state)`. No React inside.
- Prize is granted once per completed streak. Test: 6 wins, 7th wins, loss resets, double claim blocked.
- Storage is behind an interface (local now, account later).
