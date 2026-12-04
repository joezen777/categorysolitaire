---
inclusion: always
---
# Post-deploy QA (all games)

Every deploy of a branch runs the `qa-report` job in `.github/workflows/deploy-amplify-board.yml`.
- The QA player lives on `main` only: `scripts/qa/deploy-report.mjs`. The job checks `main` out into `.qa-player/` and runs that copy. Never add the player or its checks to a game branch. Change it on `main`.
- It reads this branch's baseball card on the dashboard (stats must match the deployed commit), inventories the app at phone and desktop sizes, then runs operator-defined checks.
- Operator checks live on `main` in `qa/deploy-checks.json`. Define them with the QA agent. Do not invent checks.
- Output: `docs/qa-runs/<branch>/<sha7>/` (`report.md`, `report.json`, screenshots). The job uploads it as an artifact and commits it to the branch with `[skip ci]`.
- `report.json` has `summary: { passed, cosmeticBugs, logicBugs, uiBugs, wins }`. `null` means not measured. Optional `findings: [{ category: "cosmetic"|"logic"|"ui", ... }]` is counted when `summary` has no number.
- The dashboard on `main` (`scripts/qa-history.mjs`) reads these files and shows one row per deploy commit on each baseball card, with tokens since the previous deploy. Keep the report format stable.
- Do not hand-edit `docs/qa-runs/`. Pull before you push, since CI adds commits.
- Add a new branch to the QA job by changing its `if:` condition, and say so in the commit.
