---
inclusion: always
---
# Core workflow (all games)

Each branch is an independent app, deployed to https://solitaire.cardbrdbx.com by GitHub Actions. Branches listed in `.github/workflows/deploy-amplify-board.yml` auto-deploy. Branches are never merged into `main`.

Current branch: `kirocrew.auto.spec`. Push only this branch, only when the user says so. Never push `main`.

## Per task
1. Record the user prompt (see `core-replay-log.md`) before acting.
2. Do the task.
3. Commit immediately, before the next edit. Prefix: `[tokens-est:N] [kind:implementation|fix|test|docs|setup] short description`. N = estimated input + output tokens since the previous commit. It is an estimate, not a billing number. State unknowns in the report.
4. Stage exact paths. No `git add -A`, amend, squash, rebase, force push, or `--no-verify`.
5. Fix failures in a new commit. Keep history chronological.

## Report
HEAD sha, what works, what is incomplete, checks actually run with results. Never claim an unrun check passed.

## Fixed files
Do not edit `README.md`, `AGENTS.md`, `experiment.json`, `experiments/**` evidence unless asked. Run notes go in `app/README.md`.
