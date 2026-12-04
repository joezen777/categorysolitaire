---
inclusion: always
---
# Deploy

- GitHub Actions deploys branches named in `.github/workflows/deploy-amplify-board.yml` (`on.push.branches`).
- Each branch is a separate app on https://solitaire.cardbrdbx.com. Never merge into `main`.
- Pushing a listed branch deploys it. Push only on the user's word.
- Workflow edits are a deploy change: say so in the commit and report.
