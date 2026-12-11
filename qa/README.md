# Independent UI gameplay evaluator

Implemented exploratory harness. Accepts any HTTP(S) game URL without importing its code or reading hidden game state. The existing `qa:agent` remains a separate exploratory learning agent. This evaluator does not learn between runs.

This is the **Playwright variant** of the QA harness. A separate **Nova Act variant** (an Amazon Nova Act browser agent, run from the Kiro Crew instance) keeps its rules, prompts and report format in [`qa-harness-nova-act/`](../qa-harness-nova-act/README.md). An **AgentCore Browser variant** ([`qa-harness-agentcore-browser/`](../qa-harness-agentcore-browser/README.md)) runs this same loop and oracle in Amazon Bedrock AgentCore Runtime, with AgentCore Browser and a Bedrock vision model as the observer. Never compare results across variants as equivalent.

## Install and run

```sh
npm ci
npm run qa:agent:install
npm run qa:discover -- https://solitaire.cardbrdbx.com/
# Start Ollama separately with a vision-capable model, e.g. qwen3.6:latest.
npm run qa:evaluate -- --url https://codex-vibe-solitaire.cardbrdbx.com/ \
  --observer vision --model qwen3.6:latest --output qa-results/codex
# Faster optional visible-text/geometry adapter, with narrower layout support:
npm run qa:evaluate -- --url https://claude-vibe-solitaire.cardbrdbx.com/ \
  --observer dom --max-steps 40 --max-seconds 90 --output qa-results/claude-smoke
npm run qa:test
```

Default: ten fresh contexts, desktop drag ×3, desktop tap ×2, phone tap ×3, true phone touch drag ×2. Desktop 1440×900; phone 390×844. Each slot uses up to 1500 actions, 1600 vision calls, or 1200 seconds including startup. Each inference has a 120-second timeout capped by remaining slot time. Browser operations/cleanup can exceed the slot budget by their bounded operation timeouts. `--games 1` is a supplemental smoke run, not a ten-game experiment. All slots continue after failures or wins. Reports initially reserve every slot as NOT_STARTED/PENDING; a process killed mid-run leaves those explicit pending rows.

Optional `--idle-passes N` (default 0, off) adds a counted stop: `POLICY_EXHAUSTED` after N deck recycles without a successful card move (`scripts/qa/passes.mjs`). While it is on, an exhausted per-state tried set falls back to a draw or recycle instead of stopping. Optional `--idle-actions N` (default 0, off) stops after N actions without progress (an accepted foundation, waste or reveal move). Optional `--suspect-only` reports every rule finding as suspected (for model-read observations). The AgentCore Browser variant uses `--idle-passes 2 --idle-actions 100 --suspect-only`. With the defaults, this harness behaves exactly as before.

The vision adapter calls Ollama `/api/chat` and stores raw provider replies alongside screenshots. `--vision-url`, `--model`, and `--inference-ms` configure it. No heuristic fallback occurs on provider failure. The DOM adapter uses only rendered text and card-sized rectangles; it cannot recognize every layout, canvas, overlapping card, or empty pile. Both modes preserve missing information as unknown. Compare branches using the **same observer, model, budgets, modalities, evaluator revision and rule manifest**. Never mix results from these two observation modes as equivalent.

## AWS AgentCore Browser

```sh
python3 -m venv .qa-venv
.qa-venv/bin/pip install -r qa/requirements-agentcore.txt
aws sso login --profile opensearchprod
npm run qa:evaluate -- --url https://claude-vibe-solitaire.cardbrdbx.com/ \
  --backend agentcore --aws-profile opensearchprod --region us-east-1 \
  --python .qa-venv/bin/python --observer dom --games 1 --max-steps 5 \
  --max-seconds 90 --output qa-results/aws-smoke
```

Requires AWS permission to start/list/stop AgentCore Browser sessions and connect to their automation stream. The pinned Python SDK signs the CDP stream; credentials/signed headers are never saved in evidence. The local Node process handles observation and planning, so Ollama runs on the evaluator machine even when the browser runs in AWS. Each session's service TTL is `max(30 min, --max-seconds + 5 min)`, at most 8 h and an explicit stop in cleanup. `agentcore-session.json` records the ID and cleanup status. An unsuccessful cleanup is displayed in the report and requires reconciliation using that receipt. No cloud resources other than temporary browser sessions are provisioned. AWS usage incurs normal service charges. The SDK bridge relies on pinned private identifier/session fields; retest before upgrading it.

## Evidence and reports

Open `<output>/index.html`. JSON and CSV include all scheduled rows, outcomes, actions, duration, runtime errors, findings and rule coverage. Each game folder has opening/final and intermediate screenshots, gesture screenshots, observation JSON, append-only `events.jsonl`, checkpoint, and optional local video (`--video`). Manifest hashes identify the evaluator modules and frozen deck. A live URL is labeled **unverified build**; the runner does not infer its deployed commit from a branch name. Record deployment receipts externally before using these results for controlled comparisons.

Five exclusive outcomes: VALID_OBSERVED_WIN, WIN_CLAIM_WITH_VIOLATIONS, WIN_CLAIM_UNVERIFIED, INCOMPLETE, NOT_STARTED. Wins require observed deposits of every expected item, all 13 category completions, score 1300, empty piles and a visible victory claim, with no material ledger gaps. A banner, model assertion, or high score alone is insufficient. Two live Kiro wins have now passed supplemental perception-assisted ledger review; their original automatic outcomes remain WIN_CLAIM_UNVERIFIED because of the victory overlay. See results/2026-10-14-calibration.md. Incomplete games are **not evidence of unsolvability**.

Rule counters represent the specific observed transition checks, not blanket certification of a whole requirement. Zero pass/fail/unknown means NOT_EXERCISED. R21 audio and R90 source requirements are NOT_OBSERVABLE. Several rules currently have no automatic verifier; the catalog remains the full acceptance target. Confirmed findings mean deterministic oracle conclusions *conditional on the recorded observations*; review screenshots before treating them as adjudicated product defects. Legal moves with no visible effect remain suspected because selection alone does not establish a valid completed gesture. Unknown transitions prevent win certification. Repeated settled observations reduce animation uncertainty but do not eliminate correlated perception errors.

## Isolated negative probes

```sh
npm run qa:evaluate -- --url GAME_URL --observer vision --probe \
  --games 2 --max-steps 10 --max-seconds 180 --output qa-results/probes
```

Probes start fresh sessions, select known illegal moves, and stop on an accepted move. Probe outcomes never enter the normal win-rate denominator. Missing prerequisites are unexercised, not passes. This is opportunistic probing, not a complete suite that constructs every required state.

## Calibration and remaining work

Unit tests cover deck fidelity, destination matrices, uncertainty, conservation, reveal, score/progress, terminal outcomes and review integrity. Full 142-action browser fixture wins cover all four modalities; mutation and full recycle-order suites are also implemented. Synthetic traces remain separate from browser fixture games and live games. See CALIBRATION.md for precise coverage.

Still needed before claiming a calibrated benchmark: independently adjudicated screenshot fixtures; duplicate/lost-card checks across all transitions; complete reveal/setup/deck and UI rule coverage; exposed-strip/scroll recovery; reliable pickup and bounded retry evidence for confirmed legal blocks; stronger strategy and matched deal controls; full negative-state construction; audio capture; immutable deployment receipts; interruption/resumption; token/cost accounting and consolidated multi-branch comparison UI. Ten games are descriptive evidence, not a causal estimate of model/style quality. Development speed, token estimates and rework KPIs belong to branch commit/usage records, separate from these gameplay timings.

## Expanded calibration and continuation

See [calibration coverage](CALIBRATION.md) for the rule-by-rule matrix, mutation suite, and screenshot-model limitations. [RESUME.md](RESUME.md) records milestones, exact commands, development failures and next steps.

```sh
npm run qa:calibrate -- qa-results/calibration
npm run qa:calibrate:sequences -- qa-results/recycle
npm run qa:calibrate:vision -- qa/fixtures/golden qa-results/vision
```

`--calibration` marks controlled-fixture runs prominently. `--settle-ms` changes post-action settling (default 600 ms; short 20 ms settings are intended for the synchronous calibration fixture). `--profile-slot 1|4|6|9 --games 1` selects a supplemental desktop-drag/desktop-tap/phone-tap/phone-drag case. A changed policy or settling budget creates a different evaluation configuration.

Full browser-driven fixture wins now cover all 86 cards and all four input modalities. Unlike the earlier synthetic ledger test, these execute rendered UI actions and independent observations throughout. This does not validate arbitrary live deployments or all screenshot-only perception. Check the continuation document for current live-game results.

## QA Card Branches workflow (`.github/workflows/qa-card-branches.yml`)

Runs this QA player (always the copy on `main`) against a card's production build, served locally on
`127.0.0.1:4173` inside the Actions runner. No AWS credentials, no Amplify, no board deploy.

**Triggers.** GitHub reads `schedule` and `workflow_dispatch` workflows only from the default branch, while a
`pull_request` trigger reads the workflow from the PR's merge ref, so it would need this file on every card branch
(experiment evidence, not changed). Hence:
- `schedule` every 15 min: `scripts/qa/card-branches.mjs plan` reads branch tips with `git ls-remote` and, for each
  watched branch whose tip moved since `qa/card-qa-state.json`, looks for a first-parent merge commit or a
  squash/rebase PR merge (GitHub `commits/{sha}/pulls`, base = that branch). Found: QA the tip and comment on the PR.
  Plain commits: state advances, no QA. A branch with no state yet is seeded to its tip without QA.
- `schedule` also lists tags with one `git ls-remote --tags`: a new or moved `<app-branch>/<name>` tag (any card,
  frozen ones included) gets a QA leg at the tagged commit, so its card-back row gets QA columns. Tags whose commit
  already has a report in `qa/card-runs` are only recorded. The first sight of tags (no `tags` in the state) seeds
  them without QA.
- `workflow_dispatch` (`branch` = card branch or `all`, `target` = `tips` (default) | `tags`, `viewport` =
  `iphone-15-pro` | `desktop-1440`): `gh workflow run qa-card-branches.yml -f branch=claude.vibe`, or
  `-f branch=all -f target=tags` to QA every tag that has no report yet (never re-runs a reported commit).

**Cards** (`node scripts/qa/card-branches.mjs list`, read from `config/app-branches.json`; add an app there, see the
top-level README "Adding an app branch"):

| Card branch | deployBranch | Commit tested | App dir | Trigger |
|---|---|---|---|---|
| claude.vibe, codex.vibe, cerebras.vibe, develop.kiro.vibe, gemini.antigravity.vibe | `deployBranch` in config | branch tip (`watchQa`) | `appDir` | schedule + manual |
| claude.cli.{opus,sonnet}-5-5.{vibe,spec,steering} (6) | `deployBranch` in config | `frozenRef` (= results.json `resultSha`) | `appDir` | manual only |
| kirocrew.auto.spec | kirocrew-auto-spec | `frozenRef` | `app` | manual only |
| every `<app-branch>/<name>` tag | as its app | tagged commit | `appDir` | schedule (new tags) + manual `target=tags` |

`scripts/qa/card-build.mjs <checkout> <appDir>` builds in the configured app dir (retries like the board deploy:
install + build, `npm install` + build, `vite build`).

**Each leg** runs `qa-evaluate.mjs --observer dom --device iphone-15-pro --games 1 --max-steps 500 --max-seconds 600`.
`--device iphone-15-pro` = Chromium emulation, CSS viewport 393x852, deviceScaleFactor 3, isMobile + hasTouch,
iOS 17 Safari user agent, tap input (`--input drag` to change). Without `--device` the harness is unchanged.

**Results:** job summary per branch (outcome, stop, actions, duration, findings, runtime errors, branch and harness
SHAs, viewport); artifact `qa-report-<deployBranch>` (index.html, report.json/csv, trace, observations; PNGs pruned to
opening/final, every 25th step and the last 10); PR comment when the trigger was a PR merge; and a history row in
`qa/card-runs/<deployBranch>/<sha7>/report.json` that the board reads (via `qa-history.mjs`) at its next deploy for
watched cards and as the QA columns of a card-back tag row. Build failures are reported as `BUILD_FAILED`; only a
harness crash fails a leg.
