---
inclusion: always
---
# Workflow and source control

Branch: `kirocrew.auto.spec`. Never push to `main` (it auto-deploys). Push only this branch, and only when the user says so.

1. Log every user command first: append to `docs/COMMAND-LOG.md` (UTC time, verbatim command, one-line outcome). Commit it with the work it triggered.
2. Commit after each coherent change, before the next edit. Message: `[tokens-est:N] [kind:implementation|fix|test|docs] short description`.
3. Stage exact paths. No `git add -A`. No amend, squash, rebase, force push, or `--no-verify`.
4. Fix failures in a new commit.
5. Do not edit `README.md`, `AGENTS.md`, `experiment.json`, or `experiments/**` evidence unless asked. Put run notes in `app/README.md`.
6. Report: HEAD sha, what works, what is incomplete, checks actually run and results. Never claim a check passed unrun.
7. Ignore `node_modules/`, `dist/`, `.vite/`, logs, secrets.
