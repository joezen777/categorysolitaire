---
inclusion: always
---
# Post-deploy QA (all games)

Every deploy of a branch runs the `qa-report` job in `.github/workflows/deploy-amplify-board.yml`.
- Script: `scripts/qa/deploy-report.mjs`. Reads this branch's baseball card on the dashboard (stats must match the deployed commit), inventories the app at phone and desktop sizes, then runs operator-defined checks.
- Operator checks live in `qa/deploy-checks.json`. Define them with the QA agent. Do not invent checks.
- Output: `docs/qa-runs/<branch>/<sha7>/` (`report.md`, `report.json`, screenshots). The job uploads it as an artifact and commits it to the branch with `[skip ci]`.
- Do not hand-edit `docs/qa-runs/`. Pull before you push, since CI adds commits.
- Add a new branch to the QA job by changing its `if:` condition, and say so in the commit.
