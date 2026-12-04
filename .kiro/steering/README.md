# Steering layout

Name prefix = scope. Reuse `core-`, `platform-`, `feature-` across games; copy only `game-<name>-` for a new game.

| Prefix | Scope | Loaded |
|---|---|---|
| `core-` | workflow, replay log (every game) | always |
| `platform-` | stack, structure, deploy | always |
| `feature-` | shared optional features | manual (`#name`) |
| `game-<name>-` | one game's product and rules | always / by file match |
| `shell-rules.md` | WSL shell rule | always |
