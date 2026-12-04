# Steering layout

Name prefix = scope. Reuse `core-`, `platform-`, `feature-` across games; copy only `game-<name>-` for a new game.

| Prefix | Scope | Loaded |
|---|---|---|
| `core-` | workflow, replay log (every game) | always |
| `platform-` | stack, structure, deploy | always |
| `feature-` | shared optional features | manual (`#name`) |
| `game-<name>-` | one game's product and rules | always / by file match |
| `shell-rules.md` | WSL shell rule | always |

Imported from `claude.cli.opus-5-5.steering` `AGENTS.md`: `game-category-solitaire-code-quality.md`, `game-category-solitaire-ux.md`, `platform-validation.md`. Its measurement/scope section is covered by `core-workflow.md`. Its "no subagents" rule is not imported: this run is multi-agent.

Steering files live on `kirocrew.auto.spec` only. Never commit them to `main`.
