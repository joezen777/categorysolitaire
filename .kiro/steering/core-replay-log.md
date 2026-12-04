---
inclusion: always
---
# Replay log and conversation record (all games)

Goal: rerun the same product-owner requests on other branches (other IDEs, models, coding styles) and compare real outcomes.

## Prompt log: `docs/replay/prompts.jsonl`
Append one JSON line per user request, verbatim, before acting. Fields:
- `seq` integer, increasing
- `utc` ISO time
- `kind`: `feature` (product request, replayable), `setup` (repo/tooling, not replayable), `question`
- `replayable` boolean. True only for `feature` requests that make sense on a bare branch.
- `prompt` exact text, no edits
- `commits` array of short SHAs the prompt produced (fill in on the next commit)
- `outcome` one line

Product features given to the product-owner agent are always `replayable: true`. Write the prompt so it stands alone (no "like before"). If the user's wording depends on earlier context, add `context` with the missing facts; never alter `prompt`.

## Conversation record: `docs/conversations/YYYY-MM-DD-<branch>.md`
Per turn append: user message (verbatim), then the agent's final report. Commit with the task. Do not paste secrets, tokens, or key values.

## Replay
`docs/replay/prompts.jsonl` filtered to `replayable: true`, in `seq` order, is the script for other branches. Each branch records its own log and per-commit `[tokens-est:N]`, so results compare.
