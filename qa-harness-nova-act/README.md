# QA harness variant: Amazon Nova Act

This repo has three QA harness variants. They are independent, and their results are never mixed:

| Variant | Where | Player | Runs on |
|---|---|---|---|
| Playwright evaluator | `qa/`, `scripts/qa-*.mjs` | scripted Playwright + Ollama vision or DOM observer | this repo's workflows / a local machine |
| **Nova Act** | `qa-harness-nova-act/` (this folder) | Amazon Nova Act browser agent | the Kiro Crew instance (kirazygamecreator repo) |
| AgentCore Browser | `qa-harness-agentcore-browser/` | Playwright evaluator loop + oracle, Bedrock vision observer, AgentCore Browser | Amazon Bedrock AgentCore Runtime (kirazygamecreator repo) |

This folder holds only the **game-specific part** of the Nova Act variant: what the agent is told, the reply shapes,
the evidence patterns, the device and budgets, and the report format. The runner that executes it is
[`scripts/nova-qa/run.py` in kirazygamecreator](https://github.com/joezen777/kirazygamecreator/tree/main/scripts/nova-qa).
That runner owns the AWS side (its own Nova Act workflow definition in the kirazygamecreator AWS account), the
browser, the device emulation and the in-process static host. No AWS resource or credential belongs to this repo.

The runner reads this folder from a clean clone of `origin/main` (`~/workplace/qa-harness/qa-harness-nova-act` on the
Kiro Crew instance, refreshed by its `pipeline-setup.sh`), never from an app branch. Every report records the
harness commit and `harness_version`, so a change here is visible in every later result.

## Files
| File | What it controls |
|---|---|
| `harness.json` | Manifest: `format_version` (the runner refuses formats it does not know), `harness_version`, device, default budgets, evidence patterns, report columns, and the paths below |
| `prompts/rules.txt` | The game rules as the agent sees them |
| `prompts/orient.txt` | Act 1: look, do not move, report whether the board loaded |
| `prompts/move.txt` | Acts 2..N: one legal move in a fixed preference order, then report |
| `schemas/orient.schema.json`, `schemas/move.schema.json` | JSON schema of each act's reply (passed to `act_get`) |
| `report/report.schema.json` | Shape of the `report.json` the runner writes |

## Prompt syntax
- Plain text. When the runner loads a file, it joins its lines and collapses runs of whitespace into single spaces, so
  wrap lines freely.
- Placeholders are `{{name}}`. The runner fills in:
  - `{{rules}}`: the text of `prompts/rules.txt`. Required in `orient.txt` and `move.txt`.
  - `{{recent_moves}}`: `Previous moves (newest last): a | b | c.` (the last `evidence.recent_moves` moves). Empty on the
    first move. Required in `move.txt`.
- An unknown placeholder makes the runner stop with BLOCKED instead of sending a literal `{{...}}` to the agent.
- `tests/qa-harness-nova-act.test.mjs` checks all of the above, so `npm test` fails if the folder becomes inconsistent.

## Evidence (harness.json `evidence`)
- `win_text_regex` (case-insensitive) in the page text after an act: the outcome is WIN.
- `score_regex`: group 1 is the score. A rise that is not a multiple of `category_points` is a *confirmed* finding.
- The agent's `anomaly` replies are *suspected* findings only, each citing its act id and screenshot.

## Outcomes
WIN, INCOMPLETE (budget used without a win; the expected result at the default 25 acts, because a full game needs
about 100 moves), BLOCKED, BUILD_FAILED. INCOMPLETE is a valid result and never blocks a merge.

## Changing the harness
1. Edit the files on `feature/main/<topic>` and merge into `main`, like any other QA change (AGENTS.md).
2. Bump `harness_version` whenever the agent would behave differently (any prompt, schema, budget or evidence change).
   Bump `format_version` only for a change that an older runner cannot read. In that case, update the runner first.
3. Compare Nova Act results only at an equal `harness_version` (report.json `harness`).
