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
| `harness.json` | `format_version` (1), `harness_version`, the Bedrock model and inference settings, the AgentCore browser id and region, default budgets (games, device, input, steps, seconds), pinned runtime dependencies |
| `prompts/observer.txt` | What the vision model is asked. Placeholders: `{{deck}}` (the known deck from `scripts/qa/deck.mjs`), `{{width}}` and `{{height}}` (viewport in CSS px). Whitespace is collapsed |
| `bedrock-observer.mjs` | The Converse call. It extracts the JSON from the reply, scales 0..1000 coordinates to pixels, and records usage and provider replies next to each screenshot. If a reply is not valid JSON, it asks again on the same screenshot up to `observer.json_retries` times (1); each retry is counted (`vision_usage.jsonRetries`) and kept as `*.provider-retryN.json`. The Ollama path gets the same protection from Ollama's JSON mode, which Bedrock Converse doesn't offer for this model |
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
`WIN_CLAIM_UNVERIFIED`, `INCOMPLETE` and `NOT_STARTED`. Stops include `POLICY_EXHAUSTED` (no untried legal move), the
action budget and the wall-time budget. Compare only runs with the same `harness_version`, model and budgets.

## Changing the harness
Edit on `feature/main/<topic>` and merge into `main` (AGENTS.md). Bump `harness_version` whenever the observer would
behave differently: a prompt, model, inference setting or budget change. Changes to `scripts/qa/oracle.mjs` affect
both this variant and the Playwright variant; the runner records the harness commit, so the results show the change.
