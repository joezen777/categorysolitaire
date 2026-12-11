# QA harness variant: AgentCore Browser + Bedrock vision

This repo has three QA harness variants. They are independent, and their results are never mixed:

| Variant | Where | Browser | Who reads the board | Who lists, chooses and judges moves | Runs on |
|---|---|---|---|---|---|
| Playwright evaluator | `qa/`, `scripts/qa-*.mjs` | local Chromium (or AgentCore) | Ollama vision or DOM | code (`scripts/qa/oracle.mjs`) | any machine |
| Nova Act | `qa-harness-nova-act/` | Nova Act's Chromium | the Nova Act agent | the agent | Kiro Crew instance |
| **AgentCore Browser** | `qa-harness-agentcore-browser/` (this folder) | Amazon Bedrock AgentCore Browser | Bedrock vision model (default `qwen.qwen3-vl-235b-a22b`) | code (the same oracle) | Amazon Bedrock AgentCore Runtime |

This variant is the Playwright evaluator's loop moved into AWS:
- **Same loop, oracle and ledger.** `run.mjs` calls `scripts/qa-evaluate.mjs` `run(config, {observe})`. Move listing
  (`candidates`), legality by rule ID, the choice (`chooseAction`), the two-read settle check, the confirmed and suspected
  findings and the `POLICY_EXHAUSTED` stop are the same code as the Playwright variant.
- **Different eyes.** `bedrock-observer.mjs` sends each screenshot to a Bedrock vision model through the Converse API,
  using the prompt in `prompts/observer.txt`. That prompt is word for word the Playwright observer's prompt, checked by a
  test. Bedrock returns token counts, so every run records vision calls and input/output tokens.
- **Different browser.** AgentCore Browser through the existing `scripts/qa/agentcore_bridge.py`. It needs a URL the
  browser can reach (a live card site), not a local build.

The runner that hosts it is in kirazygamecreator,
[`scripts/agentcore-qa/`](https://github.com/joezen777/kirazygamecreator/tree/main/scripts/agentcore-qa). That runner
owns the AWS side: the AgentCore Runtime container, its execution role and the results bucket, all in the
kirazygamecreator AWS account. It fetches this repo at the requested ref (default `main`) before every run and records
the commit. No AWS resource or credential belongs to this repo.

## Files
| File | What it controls |
|---|---|
| `harness.json` | `format_version` (1), `harness_version`, the Bedrock model and inference settings, the AgentCore browser id and region, default budgets (games, device, input, steps, seconds) and the `idle_passes` stop rule, pinned runtime dependencies |
| `prompts/observer.txt` | What the vision model is asked. Placeholders: `{{deck}}` (the known deck from `scripts/qa/deck.mjs`), `{{width}}` and `{{height}}` (viewport in CSS px). Whitespace is collapsed |
| `bedrock-observer.mjs` | The Converse call. It extracts the JSON from the reply, scales 0..1000 coordinates to pixels, and records usage and provider replies next to each screenshot. If a reply is not valid JSON, it first applies ONE narrow repair: `"point": [x, y,` followed by the next key gets its missing `]`. Qwen3-VL drops that bracket systematically, at the same coordinate, even at temperature 0. Each repair is counted in `vision_usage.jsonRepairs`. Anything else gets a corrective re-ask, up to `observer.json_retries` (1): the model sees its own reply and the parse error. Each re-ask is counted in `jsonRetries` and kept as `*.provider-retryN.json`. Repeating the identical prompt would repeat the slip. The Ollama path gets this protection from Ollama's JSON mode, which Bedrock Converse doesn't offer for this model |
| `run.mjs` | CLI entry point: builds the `qa-evaluate` config from `harness.json` and the flags, then writes `harness-run.json` (harness version and commit, model, counts, vision usage) next to the usual `report.json` / `index.html` |

## Running by hand (outside AgentCore Runtime)
```sh
npm ci && npm install --no-save @aws-sdk/client-bedrock-runtime@3.1186.0
python3 -m venv .qa-venv && .qa-venv/bin/pip install -r qa/requirements-agentcore.txt
AWS_PROFILE=opensearchdev QA_PYTHON=.qa-venv/bin/python node qa-harness-agentcore-browser/run.mjs \
  --url https://claude-vibe-solitaire.cardbrdbx.com/ --output qa-results/agentcore-smoke --max-steps 20
```
- Use the account that pays for AI usage (`opensearchdev`), never the account that hosts the board.
- The usual way to run it is the kirazygamecreator runner, which runs it in AgentCore Runtime.

## Outcomes and evidence
The same as the Playwright evaluator (`qa/README.md`): `VALID_OBSERVED_WIN`, `WIN_CLAIM_WITH_VIOLATIONS`,
`WIN_CLAIM_UNVERIFIED`, `INCOMPLETE` and `NOT_STARTED`. Compare only runs with the same `harness_version`, model and
budgets.

### Harness 1.4.0 changes
- **Observer model:** `us.meta.llama4-maverick-17b-instruct-v1:0`, a Bedrock cross-region inference profile.
  - On the same screenshot it read the board in about 2.6 s, against 18–24 s for Qwen3-VL, and scored 11–12 of 17
    checks against 10 for Qwen3-VL.
  - It was also the only fast model that saw the draft card. Qwen3-VL, Nova Lite/Pro/2 Lite, Pixtral Large and
    Gemma 3 27B were benchmarked too.
- **`prompts/observer-addendum.txt`:** lines appended after the shared prompt, so `prompts/observer.txt` stays word for
  word the Playwright prompt. They cover three things:
  - Coordinates must be plain integers. Maverick sometimes wrote `1000 / 393 * 83`.
  - Face-down counts are null unless exact. Every model miscounted the stacked edges.
  - A title card's "N items" caption is not a foundation count. It caused most of the false R13 findings.
- **`defaults.suspect_only` (`--suspect-only`):** every rule finding is reported as *suspected*. The two settle reads
  come from the same model on nearly the same image, so their agreement doesn't verify a finding. A win with any
  finding stays `WIN_CLAIM_UNVERIFIED`.
- **`defaults.idle_actions` 100 (`--idle-actions`):** see below.

### When a game stops (`defaults.idle_passes`, 2 since harness 1.1.0; `defaults.idle_actions`, 100 since 1.4.0)
- **The 2-pass rule.** A pass ends at each recycle of the deck. A successful card move resets the count. On the 2nd
  recycle with no successful card move in between, the game stops with `POLICY_EXHAUSTED` and
  `stopRule: "2 deck passes without a successful card move"`. This follows the rule catalog's "two unchanged recycle
  cycles". A refused or unchanged move doesn't count as progress.
- **Why it replaces the board-fingerprint stop here.** The Playwright loop stops when the observed board has no untried
  legal action left. Harness 1.0.0's first AgentCore run showed a vision misread fooling that check: the model missed
  the draft card, so a new board looked like an exhausted one. With `idle_passes` on, the loop draws or recycles again
  instead (a new screenshot, a new reading). It stops only when nothing at all is legal, the 2-pass rule triggers, or a
  budget runs out.
- **The board's counters must be readable.** The rule needs the model to see the stock as empty; that's when a recycle
  happens. If it never does, the action and time budgets stop the game (`ACTION_BUDGET` or `WALL_TIME_BUDGET`).
- **The default budget is 90 minutes per game** (`max_seconds` 5400, since 1.3.0). Each action takes about 30 s,
  because it needs two Qwen3-VL board reads. One pass is at least 56 draws plus the moves, so harness 1.2.0's 1500 s
  never completed a pass. The AgentCore Browser session is sized to the budget plus 5 minutes (it was a fixed 30
  minutes, which closed the browser mid-game).
- **The progress rule (`idle_actions` 100, since 1.4.0).** The game also stops with `POLICY_EXHAUSTED` after 100 actions
  without *progress*: an accepted move to a foundation, out of the waste, or one that takes a column's last face-up
  cards (a reveal). Draws and tableau shuffles don't count. Harness 1.3.0 showed why it's needed: 143 actions in 90
  minutes, mostly unconfirmed tableau moves on boards that looked new because of noisy reads, only 48 draws, and no
  recycle, so the 2-pass rule never fired.
- **Other stops:** `WIN_CLAIM`, the action budget and the wall-time budget. Each game row records `stopRule` and
  `passes` (`limit`, `idlePasses`, `recycles`).
- **Not proof of an unwinnable deal.** The game itself allows unlimited recycles (R03). Solvability stays UNKNOWN.

## Changing the harness
Edit on `feature/main/<topic>` and merge into `main` (AGENTS.md). Bump `harness_version` whenever the observer would
behave differently: a prompt, model, inference setting or budget change. Changes to `scripts/qa/oracle.mjs` affect
both this variant and the Playwright variant; the runner records the harness commit, so the results show the change.
