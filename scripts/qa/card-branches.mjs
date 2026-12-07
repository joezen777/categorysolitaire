#!/usr/bin/env node
// The 12 board cards, and the planner/recorder for .github/workflows/qa-card-branches.yml.
//   plan   : decide which cards to QA (schedule: only watched branches with a new PR merge; dispatch: one or all)
//   record : write qa/card-qa-state.json and qa/card-runs/<deployBranch>/<sha7>/report.json (board history rows)
// The card list mirrors config.branches in scripts/deploy-amplify-board.mjs; keep the two in sync.
// Needs only git and gh (GH_TOKEN) — no checkout of any card branch.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const readJson = (p, fallback) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : fallback);

// Watched: live branches whose tip is the card. Everything else is a fixed commit (manual dispatch only).
export const WATCHED = [
  ['claude.vibe', 'claude-vibe', 'Claude Vibe'],
  ['codex.vibe', 'codex-vibe', 'Codex Vibe'],
  ['cerebras.vibe', 'cerebras-vibe', 'Cerebras Vibe'],
  ['develop.kiro.vibe', 'develop-kiro-vibe', 'Develop Kiro Vibe'],
  ['gemini.antigravity.vibe', 'gemini-vibe', 'Gemini Vibe'],
];

export function cards(base = root) {
  const exp = readJson(join(base, 'experiments/claude-cli-20261014/results.json'), []);
  const frozen = readJson(join(base, 'experiments/kirocrew-auto-spec/results.json'), []);
  return [
    ...exp.map(r => ({ branch: r.branch, deployBranch: r.branch.replaceAll('.', '-'), label: `${r.modelLabel} ${r.method}`, ref: r.resultSha, watched: false, deployable: r.deployable !== false })),
    ...WATCHED.map(([branch, deployBranch, label]) => ({ branch, deployBranch, label, ref: null, watched: true, deployable: true })),
    ...frozen.map(r => ({ branch: r.branch, deployBranch: r.deployBranch || r.branch.replaceAll('.', '-'), label: r.label || `${r.modelLabel} ${r.method}`, ref: r.resultSha, watched: false, deployable: r.deployable !== false })),
  ];
}

const gh = (path) => JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 64 << 20 }));

export function remoteTips(repo) {
  const out = execFileSync('git', ['ls-remote', '--heads', `https://github.com/${repo}`], { encoding: 'utf8' });
  return Object.fromEntries(out.trim().split('\n').filter(Boolean).map(l => { const [sha, ref] = l.split('\t'); return [ref.replace('refs/heads/', ''), sha]; }));
}

const prFromMessage = m => Number((m.match(/^Merge pull request #(\d+) from /) || [])[1]) || null;

/** PR merges on `branch` in base..tip (first-parent). Returns {merge: bool, pr: number|null, via}. */
export function detectMerge(repo, branch, base, tip, api = gh) {
  let commits = [], status = 'unknown';
  try {
    const cmp = api(`repos/${repo}/compare/${base}...${tip}`);
    status = cmp.status; commits = cmp.commits || [];
  } catch { status = 'unknown'; }
  const bySha = new Map(commits.map(c => [c.sha, c]));
  const firstParent = [];
  const head = commits.find(c => c.sha.startsWith(tip));
  for (let c = head; c && firstParent.length < 50; c = bySha.get(c.parents?.[0]?.sha)) firstParent.push(c);
  if (!firstParent.length) firstParent.push({ sha: tip, parents: [], commit: { message: '' } }); // diverged/unknown: look at tip only
  for (const c of firstParent) {
    if ((c.parents || []).length > 1) return { merge: true, pr: prFromMessage(c.commit?.message || ''), via: `merge commit ${c.sha.slice(0, 7)}`, status };
  }
  // Squash/rebase merges: the GitHub API links the commit to a merged PR whose base is this branch.
  for (const c of firstParent.slice(0, 10)) {
    try {
      const pr = api(`repos/${repo}/commits/${c.sha}/pulls`).find(p => p.merged_at && p.base?.ref === branch);
      if (pr) return { merge: true, pr: pr.number, via: `PR #${pr.number} (squash/rebase) at ${c.sha.slice(0, 7)}`, status };
    } catch { /* no association */ }
  }
  return { merge: false, pr: null, via: `${firstParent.length} new commit(s), none from a PR merge`, status };
}

export function plan({ event, branch = 'all', viewport = 'iphone-15-pro', state, tips, repo, api = gh, now = new Date().toISOString() }) {
  const all = cards(), runs = [], updates = {}, notes = [];
  const entry = (c, sha, reason, pr = null) => ({ branch: c.branch, deployBranch: c.deployBranch, label: c.label, sha, watched: c.watched, pr, viewport, reason });
  // Seed watched branches that have no state yet, so the first scheduled run never mass-triggers QA.
  for (const c of all.filter(c => c.watched)) {
    if (!tips[c.branch]) { notes.push(`${c.branch}: branch not found`); continue; }
    if (!state.branches?.[c.branch]) { updates[c.branch] = { sha: tips[c.branch], at: now, note: 'seeded (no QA)' }; notes.push(`${c.branch}: seeded at ${tips[c.branch].slice(0, 7)}`); }
  }
  if (event === 'workflow_dispatch') {
    const pick = branch === 'all' ? all : all.filter(c => c.branch === branch || c.deployBranch === branch);
    if (!pick.length) throw new Error(`Unknown card branch "${branch}". Known: ${all.map(c => c.branch).join(', ')}`);
    for (const c of pick) {
      const sha = c.watched ? tips[c.branch] : c.ref;
      if (!sha) { notes.push(`${c.branch}: no commit to test`); continue; }
      runs.push(entry(c, sha, c.watched ? 'manual dispatch (branch tip)' : 'manual dispatch (frozen card commit)'));
    }
  } else {
    for (const c of all.filter(c => c.watched)) {
      const last = state.branches?.[c.branch]?.sha, tip = tips[c.branch];
      if (!last || !tip || last === tip) continue;
      const m = detectMerge(repo, c.branch, last, tip, api);
      if (m.merge) { runs.push(entry(c, tip, m.via, m.pr)); notes.push(`${c.branch}: ${m.via} -> QA ${tip.slice(0, 7)}`); }
      else { updates[c.branch] = { sha: tip, at: now, note: `advanced without QA: ${m.via}` }; notes.push(`${c.branch}: ${m.via}; state advanced`); }
    }
  }
  return { runs, updates, notes };
}

/** Board history row (read by scripts/qa-history.mjs) from one QA leg's result.json. */
export function historyReport(r) {
  const confirmed = r.confirmed ?? null;
  return {
    source: 'qa-card-branches workflow (DOM observer)', branch: r.branch, deployBranch: r.deployBranch, sha: r.sha,
    generatedAt: r.finishedAt, viewport: r.viewport, harnessSha: r.harnessSha, runUrl: r.runUrl, outcome: r.outcome, stop: r.stop,
    actions: r.actions, seconds: r.seconds, card: { stats: {} },
    summary: {
      passed: r.outcome === 'BUILD_FAILED' || r.outcome === 'HARNESS_ERROR' ? false : Boolean(r.started) && confirmed === 0 && !r.pageErrors,
      cosmeticBugs: null, logicBugs: confirmed, uiBugs: r.pageErrors ?? null, wins: r.outcome === 'VALID_OBSERVED_WIN' ? 1 : 0,
    },
  };
}

export function record({ statePath, runs, updates, resultsDir, runUrl, now = new Date().toISOString() }) {
  const state = readJson(statePath, { branches: {} });
  state.branches ||= {};
  Object.assign(state.branches, updates);
  const results = [];
  if (resultsDir && existsSync(resultsDir)) {
    for (const d of readdirSync(resultsDir)) {
      const f = join(resultsDir, d, 'result.json');
      if (existsSync(f)) results.push(JSON.parse(readFileSync(f, 'utf8')));
    }
  }
  for (const run of runs) {
    const r = results.find(x => x.deployBranch === run.deployBranch && x.sha === run.sha)
      || { ...run, outcome: 'NO_RESULT', finishedAt: now, runUrl };
    if (run.watched) state.branches[run.branch] = { sha: run.sha, at: now, outcome: r.outcome, pr: run.pr, runUrl };
    if (r.outcome === 'NO_RESULT') continue;
    const dir = join(root, 'qa', 'card-runs', run.deployBranch, run.sha.slice(0, 7));
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'report.json'), JSON.stringify(historyReport(r), null, 2) + '\n');
  }
  state.updatedAt = now;
  writeFileSync(statePath, JSON.stringify(state, null, 2) + '\n');
  return state;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  const opt = (k, d) => { const i = rest.indexOf(`--${k}`); return i > -1 ? rest[i + 1] : d; };
  const out = (k, v) => { const line = `${k}<<__EOF__\n${v}\n__EOF__\n`; if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, line); else process.stdout.write(line); };
  const repo = opt('repo', process.env.GITHUB_REPOSITORY);
  const statePath = opt('state', join(root, 'qa', 'card-qa-state.json'));
  if (cmd === 'list') {
    for (const c of cards()) console.log(`${c.watched ? 'watched' : 'manual '}  ${c.branch.padEnd(32)} ${c.deployBranch.padEnd(32)} ${c.ref || '(branch tip)'}`);
  } else if (cmd === 'plan') {
    const p = plan({ event: opt('event', 'schedule'), branch: opt('branch', 'all') || 'all', viewport: opt('viewport', 'iphone-15-pro') || 'iphone-15-pro', state: readJson(statePath, { branches: {} }), tips: remoteTips(repo), repo });
    for (const n of p.notes) console.log(n);
    out('matrix', JSON.stringify({ include: p.runs }));
    out('runs', JSON.stringify(p.runs));
    out('has_runs', String(p.runs.length > 0));
    out('updates', JSON.stringify(p.updates));
    out('has_updates', String(Object.keys(p.updates).length > 0));
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### QA card watcher\n\n${p.notes.map(n => `- ${n}`).join('\n') || '- nothing changed'}\n\nQA legs: ${p.runs.length}\n`);
  } else if (cmd === 'record') {
    const s = record({ statePath, runs: JSON.parse(opt('runs', '[]')), updates: JSON.parse(opt('updates', '{}')), resultsDir: opt('results'), runUrl: opt('run-url') });
    console.log(JSON.stringify(s, null, 2));
  } else {
    console.error('usage: card-branches.mjs list | plan --event E [--branch B] [--viewport V] | record --runs JSON --updates JSON --results DIR');
    process.exitCode = 2;
  }
}
