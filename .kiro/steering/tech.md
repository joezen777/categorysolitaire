---
inclusion: always
---
# Tech

- npm only. React, TypeScript, Vite, MUI, `@dnd-kit/core`, Vitest. Commit the lockfile.
- New app lives in `app/`. Run all npm commands from `app/`.
- Checks (all must pass before work is called done): `npm ci`, `npm run build`, `npm test`.
- Audio: native Web Audio API, procedural, started after a user gesture. No audio files.
- Shell: WSL2 Ubuntu bash only. Never PowerShell.
- Keep dependencies minimal. No new dependency without a one-line reason in the commit message.
