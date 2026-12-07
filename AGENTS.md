# AGENTS.md

Rules for anyone (human or AI agent) changing code in this repository. This file is identical on every branch.

## How the repo is organised
- `main` holds the shared infrastructure only: the board and deploy scripts, the QA player, workflows, the app-branch config and frozen experiment results. It contains no app.
- Each app lives in its own long-lived **app branch** (one per card on the board), for example `claude.vibe`, `codex.vibe`, `develop.kiro.vibe` or `kirocrew.auto.spec`.
- Each card's back shows one stat row per **tag** on its app branch (see Tags).

## Branching and merge rules (required)
1. **Never commit code directly to an app branch or to `main`.** Every code change starts on a new branch.
2. **Use these branch prefixes, created from the app branch you are changing:**
   - `feature/<app-branch>/<short-topic>` for new capability or improvements, for example `feature/claude.vibe/add-hint-button`.
   - `hotfix/<app-branch>/<short-topic>` for urgent fixes to something that already works, for example `hotfix/claude.vibe/fix-draw-count`.
   Do not name a branch `<app-branch>/<topic>`: git cannot have both.
3. **Merge the branch back into that same app branch** with a pull request whose base is the app branch. Use a merge commit or a squash merge so the merge is visible to the QA workflow. Keep the `feature/` or `hotfix/` prefix on the pull request's head branch: the card back counts merges by those prefixes.
4. **Never merge an app branch into `main`.** `main` is not an app and must never receive app code, directly or through a pull request.
5. **Never merge one app branch into another.** Apps stay independent so their results remain comparable.
6. **Changes to the board, deploy scripts, QA player, workflows or config go on `feature/main/<short-topic>` (or `hotfix/main/<short-topic>`) merged into `main`.** Never put app code in such a branch.
7. **Do not alter frozen experiment results** (`experiments/*/results.json`). New work means a new branch, not a rewrite of a recorded result.
8. **No force-pushes and no history rewrites** on `main` or on any app branch.

## Tags
- A tag marks an app version that gets its own row on the card back. Name it `<app-branch>/<tag-name>`, for example `claude.vibe/first` or `claude.vibe/v2`.
- Tags are added **manually by the owner**, on the commit that represents that version. Every existing app branch already has `<app-branch>/first`.
- Never move or delete a tag. Rows are ordered by commit date, oldest first, so the card shows how the app changes over time.

## After a merge
- The QA player runs against the updated app branch at iPhone 15 Pro resolution (393x852). Read its result in the workflow run summary and fix problems on a new `feature/` or `hotfix/` branch.

## Commits (required)
- **Commit after every completed task.** One task, one commit. Do not batch several tasks into one commit and do not leave finished work uncommitted.
- **Prefix every commit message with the tokens used for that task:** `[tokens-est:N] [kind:<setup|implementation|docs|fix|test|...>] message`. N is your best estimate of the tokens the task consumed (include sub-agents). If you truly cannot estimate it, write `[tokens-est:unknown]`; never invent a precise-looking number.
- Add `[skip ci]` only to commits that must not trigger a workflow or a deploy.

## Never commit
Secrets, access keys, AWS account numbers or email addresses.
