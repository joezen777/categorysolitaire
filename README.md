# Claude CLI experiments

[Opus 5.5 and Sonnet 5.5 results](experiments/claude-cli-20261014/README.md) compare Vibe, Steering, and Spec Driven Development using pinned models at medium effort. Each card links to its frozen first-pass commit, test/build evidence, browser checks, and timing/token measurements. Missing measurements remain N/A; these pilot runs do not establish a model ranking.

# Live Demo

[Click for Online Demo](https://solitaire.cardbrdbx.com/)

Board: `scripts/deploy-amplify-board.mjs` renders one trading card per app branch (`scripts/cards/render-cards.mjs`). The **front** is the app's portrait phone screenshot (`screenshots/cards/<deployBranch>/phone.png`) in a 1990-style front coloured by the app's `theme`; the **back** is a 1990-style card back with one stat row per tag. On a phone, portrait shows fronts and landscape flips every card to its back; on desktop click a card, its Flip button, or "Show backs" at the top.

## App branches: `config/app-branches.json`

The single list of app branches. Read by the deploy board, the QA workflow (`scripts/qa/card-branches.mjs`), the screenshot script and the tests (loader: `scripts/lib/app-config.mjs`). Fields per app:

| Field | Meaning |
|---|---|
| `branch`, `deployBranch` | git branch and the Amplify branch / subdomain name (`<deployBranch>-solitaire.cardbrdbx.com`) |
| `label`, `team`, `model`, `tool`, `method` (`vibe`/`steering`/`spec`), `language`, `mascot` | card text |
| `appDir` | where the app's `package.json` lives (`.` or e.g. `app`) |
| `frozen`, `frozenRef` | frozen apps are pinned to `frozenRef` and never built, deployed or re-screenshotted |
| `experiment` | optional frozen results file (evidence and frozen stats) |
| `watchQa` | the QA workflow tests this branch's tip after PR merges |
| `theme` | `primary`, `secondary`, `accent`, `text` (on primary), `accentText` (on accent); tests require WCAG AA contrast |

**Adding an app branch** = one PR to `main` adding an entry (plus a `<branch>/first` tag on the app branch). The next scheduled QA run seeds it, the next board deploy builds and deploys it once, captures its screenshots and computes its tag rows.

## Card back rows (tags) and incremental deploys

- Tags named `<app-branch>/<name>` are rows, sorted by the tagged commit's date, oldest first. Each row covers the commits `previousTag..tag` (the first row: `merge-base(tag, origin/main)..tag`, i.e. every commit reachable from the tag and not from main), each commit counted once. Columns: every earlier board stat at that commit (frozen results.json values for a frozen app's own `frozenRef`, else the legacy collector on a temp worktree build), commits, churn, days (first to last commit of the range), tokens summed per commit by `scripts/lib/commit-tokens.mjs` (see "Commit token estimates" below; merge commits are not counted, commits without a number make the total a lower bound flagged `†` and spelled out under the record), merges from `feature/` and `hotfix/` branches (merge subjects, plus GitHub's `commits/{sha}/pulls` for squash/rebase merges), and the QA player result from `qa/card-runs/<deployBranch>/<sha7>/report.json` (`not run` when absent).
- `state/cards-state.json` (committed by the deploy workflow with `[skip ci]`) caches rows by tag + commit + range start (plus `tokenParser`: when the parser version changes, only the token fields are recomputed from git, measured stats are kept), so only new tags are computed, and records each app's tip and deployed commit. Per app: **frozen** = never built; **unchanged** tip = cached card reused; **docs-only** (only `*.md`, `docs/`, `.github/`, `LICENSE`, `.kiro/` or files outside `appDir` changed since the deployed commit) = process stats refresh, no build, no Amplify redeploy; otherwise **rebuild** = build, deploy that Amplify branch and recapture its screenshots. The board page itself is always rebuilt from the cached data.
- Local preview: `node scripts/deploy-amplify-board.mjs --skip-aws --skip-build` (no state written). `--seed-state` records apps without state as already deployed at their current tip (one-time migration).
- Frozen experiments (for example [Kiro Crew Auto Spec](experiments/kirocrew-auto-spec/results.json)) stay on the board from their results file; `npm run measure:frozen -- --ref <sha> [--app-dir app] [--base <sha>] [--coverage]` collects their stats once. `npm run screenshots` recaptures every card site.

## Commit token estimates

- **Standard (AGENTS.md):** each commit subject starts with `<tokens>_<description>`, tokens = estimate for that commit's task alone (digits only, `unknown_` if unknown), e.g. `12000_add_hint_button [kind:implementation]`. A range total is the plain sum.
- **Parser** `scripts/lib/commit-tokens.mjs` (one module for the card rows, the process stats, the deploy history, the QA watcher and the coverage check). Reads, in precedence order (first valid wins, nothing is counted twice): `[tokens-est:N|unknown]`, the crew's `[~Nk tokens]` / `[~N tokens]`, the leading `<tokens>_` (`12000_`, `12,000_`, `12k_`, `0_`, `unknown_`), then a `Tokens: N` body trailer. Unparseable values (`12000_` with no description, `1.5k_x`, negative or > 2,000,000) are not summed: the commit counts as missing, with a warning. Merge commits are excluded from the sum and the missing count. Bump `TOKEN_PARSER_VERSION` when parsing changes.
- **Coverage check:** `node scripts/cards/check-token-coverage.mjs [--markdown]` prints, per app and tag range, commits / parsed / missing / merges / sources. The board deploy prints the same report and a `::warning` per row with missing commits (never a failure); the QA watcher (`qa-card-branches.yml`, on main) adds a "Commit token check" to its job summary for each newly arrived range on a watched branch, and comments on the merged PR when a commit in it has no token prefix.
- **commit-msg hook:** `sh scripts/hooks/install.sh` copies `scripts/hooks/commit-msg` into the clone's hooks directory; it rejects subjects without the prefix (merges, reverts, `fixup!`/`squash!` and `[tokens-est:N]` pass). It is copied rather than set via `core.hooksPath` because app branches have no `scripts/`. A hook only protects clones that install it. **Kiro Crew's clone** (or any clone that only checks out an app branch) installs it once with:
  `git fetch origin main && git show origin/main:scripts/hooks/commit-msg > "$(git rev-parse --git-common-dir)/hooks/commit-msg" && chmod +x "$(git rev-parse --git-common-dir)/hooks/commit-msg"`
  (run inside that clone; the crew's own commit tooling must not pass `--no-verify`).

# Visual QA Agent

**Status: an independent ten-game evaluator is implemented and live-tested; full benchmark calibration remains incomplete.** See [expanded calibration and reviewed live wins](qa/results/2026-10-14-calibration.md), the [resume checkpoint](qa/RESUME.md), and the [runnable harness guide](qa/README.md) for local vision, visible-DOM observation, AWS AgentCore, reports, and limitations. The older learning agent's self-reported wins are not independent proof of game correctness. The full acceptance target remains specified here:

- [Harness requirements and existing-work audit](.kiro/specs/visual-gameplay-harness/requirements.md)
- [Architecture, AgentCore Browser / `opensearchprod`, and dynamic branch targeting](.kiro/specs/visual-gameplay-harness/design.md)
- [Independent rule catalog, win evidence, and ten-game outcome definitions](.kiro/specs/visual-gameplay-harness/rule-catalog.md)
- [Implementation milestones and validation gates](.kiro/specs/visual-gameplay-harness/tasks.md)

The plan evaluates ten independent normal games per completed branch SHA, runs deliberate rule-breaking probes separately, and reports verified wins, illegal actions accepted, legal actions blocked, observed bugs, and inconclusive/evaluator failures with evidence. It requires no game-specific selectors or access to hidden app state. The original documents describe the full plan; the [implementation guide](qa/README.md) distinguishes implemented features from pending gates. Commands below describe the older exploratory agent. Use `npm run qa:evaluate -- --url GAME_URL` for the independent evaluator.

This repo includes a local, visual-first QA agent for playing Category Solitaire against any deployed branch or local app URL. It observes browser screenshots, asks a local multimodal model for card/drop-target coordinates, then uses Playwright mouse dragging and pointer/touch taps for tap-to-move. The current implementation does not synthesize touch dragging. The agent does not read app source or hidden game state while playing, which keeps it useful for nondeterministic app implementations and future generated levels.

Install browser support once from WSL2 Ubuntu:

```bash
npm install
npm run qa:agent:install
```

Run a mechanics probe against a deployed branch:

```bash
npm run qa:agent -- --branch codex-vibe --mode mechanics --headed
```

Run a solve or training pass against a local dev server:

```bash
npm run qa:agent -- --url http://localhost:5173 --mode solve --max-steps 200
npm run qa:agent -- --url http://localhost:5173 --mode train --episodes 5 --max-steps 250
```

The exploratory agent stops when the visual planner reports a win claim, when the planner reports no valid draw/recycle/card-move actions, or when it recycles through the deck twice without a successful card move. `--max-steps` is still available as a safety guard for bad model output or unexpected UI loops.

Use a local multimodal Qwen-style model through Ollama or any OpenAI-compatible server:

```bash
QA_VISION_PROVIDER=ollama \
QA_VISION_MODEL=qwen2.5vl:7b \
QA_VISION_URL=http://127.0.0.1:11434/api/chat \
npm run qa:agent -- --branch codex-vibe --mode train --episodes 3
```

Each QA run writes screenshots and an animated `playthrough.gif` under `.qa-agent-artifacts/<run-id>/`. To rebuild a GIF from an existing run, use:

```bash
npm run qa:agent:gif
npm run qa:agent:gif -- --run-dir .qa-agent-artifacts/<run-id> --max-width 540 --delay-ms 500
```

If no vision endpoint is configured, the script still launches and records screenshots with a weak heuristic fallback, but real play requires a multimodal model that can return screenshot coordinates. Learned Q-values are stored in `.qa-agent-policy.json`; screenshots, GIFs, and JSON run reports are stored under `.qa-agent-artifacts/` and `.qa-agent-reports/`.

# The Goal

To show the practical performance, accuracy and reliability of different LLMs and different agentic development patterns.  I plan to go through vibe coding, spec driven development, steering files impact and finally semi-autonomous chained agents development. 

I also want to show metrics on code drift, rate of bugs, and ease of new features & maintainability.  

# Starting prompt

Create a solitaire style mobile responsive web app using React/Vite/MUI components. Instead of a classic playing cards deck, we have a card deck that has several different categories. Make the code modular to easily substitute in new decks, using a clean JSON array for the deck data that separates `id`, `categoryTitle`, and `itemName` so it is easily swappable. 

At the top is the source deck of cards that deals out one card at a time into a draft pile of cards where the user can pull a card from the top of the draft pile. Cards in the source deck are face down so we can only see the back of the playing cards' generic design. The draft pile of cards is face up. When all cards are used up in the source deck, an empty card slot is shown. If the user clicks on the empty card slot, the cards in the draft pile are flipped over, the order is inverted so that the card on the top of the draft pile is last and the card that was on the bottom of the draft pile is first. The draft pile shows an empty spot again, and the cards are available to draw one at a time again on the source pile. 

Below the source and draft piles are five empty card holder slots (the Foundation). Because there are more categories in the deck than slots, when a category is completed and disappears, that slot becomes empty and receptive to a new category title card. 

Below the five empty card holder slots is the play area (the Tableau). The play area has five columns of cards when the game is started. The first column should have four cards, the second column five cards, the third column six cards, the fourth column seven cards, and the fifth column eight cards. All cards are face down except for the bottom card of each column. Whenever a face-up card is moved from a column, the new bottom card of that column must automatically reveal and flip face-up. 

Only face-up cards can be moved. The card deck consists of category title cards that list the name of the category and how many cards are in that category. The card deck also consists of category item cards; each category item card will have the text of the item that belongs to the category. If a category title card is at the bottom of one of the columns in the play area, it can only be placed into either an empty column in the play area, on top of a category item card of its same category, or it can be placed into one of the empty five card holder slots. Any other move is considered illegal and the card will make an error sound and drag back to where it started. 

Category item cards can only be placed on top of other category item cards of the same category in the play area, or on an empty column in the play area. A correctly stacked sequence of category item cards can be moved together as a single unit to a valid column. In the five empty cardholders area, the player can only drag a category item card to a slot if the same category's category title card already exists in that slot, or on top of a category item card of the same category. All other moves are illegal and will generate a warning noise and bounce back. 

To ensure mobile friendliness, implement both drag-and-drop (using a library like @dnd-kit/core or framer-motion) AND tap-to-move functionality (if a user taps a valid card and then taps a valid destination, the card moves there). 

If a player places a card on top of another face-up card in the play area, all cards remain face up. Use CSS absolute positioning with a calculated `top` offset for stacked cards so they overlap, making a smaller version of the category item text visible at the top of the stacked cards while the bottom card shows the full face. 

When the player puts category item cards into one of the five holder slots above the play area, a counter will show above the card displaying the category title text as well as how many cards have been collected in an "x/y" number format. When all category item cards for its category have been placed in its holder slot, the deck will glitter and then disappear with a success noise, awarding the user 100 points, and freeing up the slot. 

The score should show at the top left of the screen. There should be a basic menu cog option that allows the user to restart the game, quit, or turn off sound. Use the native browser Web Audio API to generate the requested error, warning, and success sound effects procedurally so no external audio files are needed. When all cards from the draw pile and play area have been successfully grouped and cleared, trigger a "Game Over - You Win!" modal with the final score and a button to play again.

Here is an example starter deck configuration. The first level bullet is the category title and the second level bullet is the category item:
 - King
 - - Scepter
 - - Orb
 - - Throne
 - Chimera
 - - Goat
 - - Lion
 - - Snake
 - Ceramic
 - - Vase
 - - Mug
 - - Plate
 - - Tile
 - - Bowl
 - Jupiter
 - - Io
 - - Ganymedes
 - - Callisto
 - - Europa
 - Think
 - - Consider
 - - Suppose
 - - Imagine
 - - Ponder
 - - Suggestion
 - Smell
 - - Nose
 - - Odor
 - - Perfume
 - - Bouquet
 - - Aroma
 - - Scent
 - Winds
 - - Vendavel
 - - Mistral
 - - Bora
 - - Breeze
 - - Piteraq
 - - Chinook
 - - Zephyr
 - - Sirocco
 - Refuge
 - - Den
 - - Hideout
 - - Hideaway
 - - Safety
 - - Lair
 - - Security
 - - Shelter
 - Beds
 - - Bunk
 - - Crib
 - - Cradle
 - - Berth
 - - Sofa bed
 - - Futon
 - - Cot
 - - Hammock
 - Wine
 - - Riesling
 - - Prosecco
 - - Merlot
 - - Cabernet
 - - Rose
 - - Cava
 - Neck
 - - Bowtie
 - - Dress Shirt
 - - Scarf
 - - Tie
 - Pirate
 - - Rum
 - - Pegleg
 - - Treasure
 - - Cannon
 - - Cutlass
 - - Parrot
 - Aviation
 - - Jet
 - - Runway
 - - Flight
 - - Airport
 - - Pilot
 - - Fuselage
 - - Airline
 - - Airship
