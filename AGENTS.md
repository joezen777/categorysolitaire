# AGENTS.md

Rules for anyone (human or AI agent) changing code in this repository. This file is identical on every branch.

## How the repo is organised
- `main` holds the shared infrastructure only: the board and deploy scripts, the QA player, workflows and frozen experiment results. It contains no app.
- Each app lives in its own long-lived **app branch** (one per card on the board), for example `claude.vibe`, `codex.vibe`, `develop.kiro.vibe` or `kirocrew.auto.spec`.

## Branching and merge rules (required)
1. **Never commit code directly to an app branch or to `main`.** Every code change starts on a new change branch.
2. **Create the change branch from the app branch you are changing**, named `change/<app-branch>/<short-topic>` (for example `change/claude.vibe/add-hint-button`). Do not name a branch `<app-branch>/<topic>`: git cannot have both.
3. **Merge the change branch back into that same app branch** with a pull request whose base is the app branch. Use a merge commit or a squash merge so the merge is visible to the QA workflow.
4. **Never merge an app branch into `main`.** `main` is not an app and must never receive app code, directly or through a pull request.
5. **Never merge one app branch into another.** Apps stay independent so their results remain comparable.
6. **Changes to the board, deploy scripts, QA player or workflows go on a change branch that is merged into `main`** (`change/main/<short-topic>`). Never put app code in such a branch.
7. **Do not alter frozen experiment results** (`experiments/*/results.json`). New work means a new change branch, not a rewrite of a recorded result.
8. **No force-pushes and no history rewrites** on `main` or on any app branch.

## After a merge
- The QA player runs against the updated app branch at iPhone 15 Pro resolution (393x852). Read its result in the workflow run summary and fix problems on a new change branch.

## Commits (required)
- **Commit after every completed task.** One task, one commit. Do not batch several tasks into one commit and do not leave finished work uncommitted.
- **Prefix every commit message with the tokens used for that task:** `[tokens-est:N] [kind:<setup|implementation|docs|fix|test|...>] message`. N is your best estimate of the tokens the task consumed (include sub-agents). If you truly cannot estimate it, write `[tokens-est:unknown]`; never invent a precise-looking number.
- Add `[skip ci]` only to commits that must not trigger a workflow or a deploy.

## Never commit
Secrets, access keys, AWS account numbers or email addresses.
