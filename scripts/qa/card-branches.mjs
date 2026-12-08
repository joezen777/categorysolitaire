#!/usr/bin/env node
// The board cards (config/app-branches.json), and the planner/recorder for .github/workflows/qa-card-branches.yml.
//   plan   : decide which cards to QA (schedule: only watched branches with a new PR merge; dispatch: one or all)
//   record : write qa/card-qa-state.json and qa/card-runs/<deployBranch>/<sha7>/report.json (board history rows)
// Needs only git and gh (GH_TOKEN) — no checkout of any card branch.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadApps } from '../lib/app-config.mjs';
import { summarizeTokens, checkSubject, coverageText, sourceMixText, FORMAT_HELP } from '../lib/commit-tokens.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const readJson = (p, fallback) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : fallback);

/**
 * The board cards from config/app-branches.json. Watched (watchQa) cards are tested at their branch tip;
 * frozen ones at frozenRef (manual dispatch only). appDir is where package.json lives in the checkout.
 */
export function cards(base = root) {
  return loadApps({ base }).map(a => ({
    branch: a.branch, deployBranch: a.deployBranch, label: a.label, appDir: a.appDir,
    ref: a.frozen ? a.frozenRef : null, watched: a.watchQa, deployable: a.deployable,
  }));
}

const gh = (path) => JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 64 << 20 }));

export function remoteTips(repo) {
  const out = execFileSync('git', ['ls-remote', '--heads', `https://github.com/${repo}`], { encoding: 'utf8' });
  return Object.fromEntries(out.trim().split('\n').filter(Boolean).map(l => { const [sha, ref] = l.split('\t'); return [ref.replace('refs/heads/', ''), sha]; }));
}

const prFromMessage = m => Number((m.match(/^Merge pull request #(\d+) from /) || [])[1]) || null;

/** PR merges on `branch` in base..tip (first-parent). Returns {merge, pr: number|null, via, status, commits: [{sha, parents, subject}]}. */
export function detectMerge(repo, branch, base, tip, api = gh) {
  let commits = [], status = 'unknown';
  try {
    const cmp = api(`repos/${repo}/compare/${base}...${tip}`);
    status = cmp.status; commits = cmp.commits || [];
  } catch { status = 'unknown'; }
  const range = commits.map(c => ({ sha: c.sha, parents: (c.parents || []).map(p => p.sha), subject: String(c.commit?.message || '').split('\n')[0] }));
  const bySha = new Map(commits.map(c => [c.sha, c]));
  const firstParent = [];
  const head = commits.find(c => c.sha.startsWith(tip));
  for (let c = head; c && firstParent.length < 50; c = bySha.get(c.parents?.[0]?.sha)) firstParent.push(c);
  if (!firstParent.length) firstParent.push({ sha: tip, parents: [], commit: { message: '' } }); // diverged/unknown: look at tip only
  for (const c of firstParent) {
    if ((c.parents || []).length > 1) return { merge: true, pr: prFromMessage(c.commit?.message || ''), via: `merge commit ${c.sha.slice(0, 7)}`, status, commits: range };
  }
  // Squash/rebase merges: the GitHub API links the commit to a merged PR whose base is this branch.
  for (const c of firstParent.slice(0, 10)) {
    try {
      const pr = api(`repos/${repo}/commits/${c.sha}/pulls`).find(p => p.merged_at && p.base?.ref === branch);
      if (pr) return { merge: true, pr: pr.number, via: `PR #${pr.number} (squash/rebase) at ${c.sha.slice(0, 7)}`, status, commits: range };
    } catch { /* no association */ }
  }
  return { merge: false, pr: null, via: `${firstParent.length} new commit(s), none from a PR merge`, status, commits: range };
}

/**
 * Token report for one newly arrived range on a card branch: coverage (scripts/lib/commit-tokens.mjs) and the
 * commits whose subject does not follow the AGENTS.md standard. A warning only; never blocks QA.
 */
export function tokenRangeReport(branch, base, tip, commits, pr = null) {
  const tokens = summarizeTokens(commits || []);
  const nonConforming = (commits || []).map(c => ({ sha7: c.sha.slice(0, 7), subject: c.subject, ...checkSubject(c.subject) })).filter(c => !c.ok);
  return { branch, range: `${base.slice(0, 7)}..${tip.slice(0, 7)}`, pr, available: (commits || []).length > 0, tokens, nonConforming };
}

/** Markdown for the job summary / PR comment. */
export function renderTokenReports(reports) {
  if (!reports.length) return '';
  const out = ['### Commit token check (newly merged ranges)', ''];
  for (const r of reports) {
    const head = `**${r.branch}** \`${r.range}\`${r.pr ? ` (PR #${r.pr})` : ''}`;
    if (!r.available) { out.push(`- ${head}: commit list unavailable from the compare API; not checked`); continue; }
    const total = r.tokens.sum === null ? 'N/A' : `${r.tokens.sum.toLocaleString('en-US')}${r.tokens.lowerBound ? ' (lower bound)' : ''}`;
    out.push(`- ${head}: tokens ${total}; ${coverageText(r.tokens)}; sources: ${sourceMixText(r.tokens)}`);
    if (r.nonConforming.length) {
      out.push(`  - ⚠ ${r.nonConforming.length} commit subject(s) do not follow the AGENTS.md token standard:`);
      for (const c of r.nonConforming.slice(0, 20)) out.push(`    - \`${c.sha7}\` ${c.subject.replace(/[`|]/g, '\'')} — ${c.why}`);
    }
    for (const w of r.tokens.warnings.slice(0, 10)) out.push(`  - ⚠ \`${w.sha7}\` ${w.message}`);
  }
  if (reports.some(r => r.nonConforming.length)) out.push('', `Format: ${FORMAT_HELP}`);
  return out.join('\n') + '\n';
}

/** Tags on the remote, peeled to their commit: { 'claude.vibe/first': sha }. One cheap `git ls-remote --tags`. */
export function remoteTags(repo) {
  const out = execFileSync('git', ['ls-remote', '--tags', `https://github.com/${repo}`], { encoding: 'utf8' });
  const tags = {};
  for (const line of out.trim().split('\n').filter(Boolean)) {
    const [sha, ref] = line.split('\t');
    const name = ref.replace('refs/tags/', '');
    if (name.endsWith('^{}')) tags[name.slice(0, -3)] = sha; // peeled commit of an annotated tag wins
    else if (!(name in tags)) tags[name] = sha;
  }
  return tags;
}

/** Tags of one card: `<branch>/<name>` (exact namespace, so `a.b/x` never matches `a.b.c`). */
export const tagsOf = (c, tags) => Object.entries(tags || {}).filter(([t]) => t.startsWith(`${c.branch}/`)).map(([tag, sha]) => ({ tag, sha }));

const reportKey = (deployBranch, sha) => `${deployBranch}/${sha.slice(0, 7)}`;
/** Existing QA reports on main: Set of `<deployBranch>/<sha7>` from qa/card-runs. */
export function existingReports(base = root) {
  const dir = join(base, 'qa', 'card-runs'), keys = new Set();
  if (!existsSync(dir)) return keys;
  for (const d of readdirSync(dir)) {
    if (!existsSync(join(dir, d)) || d.startsWith('.')) continue;
    try { for (const sha7 of readdirSync(join(dir, d))) if (existsSync(join(dir, d, sha7, 'report.json'))) keys.add(`${d}/${sha7}`); } catch { /* not a dir */ }
  }
  return keys;
}

/**
 * Decide the QA legs.
 *   schedule: watched tips with a new PR merge (as before) + new or moved tags (`<branch>/*`, any card).
 *             First sight of tags (state.tags missing) seeds them without QA.
 *   dispatch: target 'tips' (default) = tip / frozen commit of the chosen card(s); 'tags' = every tag of the chosen
 *             card(s) whose commit has no QA report yet in qa/card-runs (so a re-dispatch never re-runs a tag).
 * Returns { runs, updates (branch state), tagUpdates (tag state), notes }.
 */
export function plan({ event, branch = 'all', viewport = 'iphone-15-pro', target = 'tips', state, tips, tags = {}, reports = new Set(), repo, api = gh, now = new Date().toISOString(), all = cards() }) {
  const runs = [], updates = {}, tagUpdates = {}, notes = [], tokenReports = [];
  const entry = (c, sha, reason, pr = null, tag = null) => ({
    branch: c.branch, deployBranch: c.deployBranch, label: c.label, appDir: c.appDir || '.', sha, watched: c.watched && !tag, pr, viewport, reason,
    tag, key: `${c.deployBranch}-${sha.slice(0, 7)}`,
  });
  const add = run => { if (!runs.some(r => r.key === run.key)) runs.push(run); };
  // Seed watched branches that have no state yet, so the first scheduled run never mass-triggers QA.
  for (const c of all.filter(c => c.watched)) {
    if (!tips[c.branch]) { notes.push(`${c.branch}: branch not found`); continue; }
    if (!state.branches?.[c.branch]) { updates[c.branch] = { sha: tips[c.branch], at: now, note: 'seeded (no QA)' }; notes.push(`${c.branch}: seeded at ${tips[c.branch].slice(0, 7)}`); }
  }
  if (event === 'workflow_dispatch') {
    const pick = branch === 'all' ? all : all.filter(c => c.branch === branch || c.deployBranch === branch);
    if (!pick.length) throw new Error(`Unknown card branch "${branch}". Known: ${all.map(c => c.branch).join(', ')}`);
    for (const c of pick) {
      if (target === 'tags') {
        const list = tagsOf(c, tags);
        if (!list.length) notes.push(`${c.branch}: no tags`);
        for (const t of list) {
          if (viewport === 'iphone-15-pro' && reports.has(reportKey(c.deployBranch, t.sha))) { notes.push(`${t.tag}: QA report already exists for ${t.sha.slice(0, 7)}; skipped`); tagUpdates[t.tag] = { sha: t.sha, at: now, note: 'report already on main' }; continue; }
          add(entry(c, t.sha, `manual dispatch (tag ${t.tag})`, null, t.tag));
        }
        continue;
      }
      const sha = c.watched ? tips[c.branch] : c.ref;
      if (!sha) { notes.push(`${c.branch}: no commit to test`); continue; }
      add(entry(c, sha, c.watched ? 'manual dispatch (branch tip)' : 'manual dispatch (frozen card commit)'));
    }
  } else {
    for (const c of all.filter(c => c.watched)) {
      const last = state.branches?.[c.branch]?.sha, tip = tips[c.branch];
      if (!last || !tip || last === tip) continue;
      const m = detectMerge(repo, c.branch, last, tip, api);
      tokenReports.push(tokenRangeReport(c.branch, last, tip, m.commits, m.pr));
      if (m.merge) { add(entry(c, tip, m.via, m.pr)); notes.push(`${c.branch}: ${m.via} -> QA ${tip.slice(0, 7)}`); }
      else { updates[c.branch] = { sha: tip, at: now, note: `advanced without QA: ${m.via}` }; notes.push(`${c.branch}: ${m.via}; state advanced`); }
    }
    const seeding = !state.tags;
    for (const c of all) {
      for (const t of tagsOf(c, tags)) {
        if (state.tags?.[t.tag]?.sha === t.sha) continue;
        if (seeding) { tagUpdates[t.tag] = { sha: t.sha, at: now, note: 'seeded (no QA)' }; continue; }
        if (reports.has(reportKey(c.deployBranch, t.sha))) { tagUpdates[t.tag] = { sha: t.sha, at: now, note: 'report already on main' }; notes.push(`${t.tag}: already has a QA report`); continue; }
        add(entry(c, t.sha, `new tag ${t.tag}`, null, t.tag));
        notes.push(`${t.tag}: new tag -> QA ${t.sha.slice(0, 7)}`);
      }
    }
    if (seeding && Object.keys(tagUpdates).length) notes.push(`tags: seeded ${Object.keys(tagUpdates).length} without QA`);
  }
  return { runs, updates, tagUpdates, notes, tokenReports };
}

/** Board history row (read by scripts/qa-history.mjs) from one QA leg's result.json. */
export function historyReport(r) {
  const confirmed = r.confirmed ?? null;
  return {
    source: 'qa-card-branches workflow (DOM observer)', branch: r.branch, deployBranch: r.deployBranch, sha: r.sha, ...(r.tag ? { tag: r.tag } : {}),
    generatedAt: r.finishedAt, viewport: r.viewport, harnessSha: r.harnessSha, runUrl: r.runUrl, outcome: r.outcome, stop: r.stop,
    actions: r.actions, seconds: r.seconds, card: { stats: {} },
    summary: {
      passed: r.outcome === 'BUILD_FAILED' || r.outcome === 'HARNESS_ERROR' ? false : Boolean(r.started) && confirmed === 0 && !r.pageErrors,
      cosmeticBugs: null, logicBugs: confirmed, uiBugs: r.pageErrors ?? null, wins: r.outcome === 'VALID_OBSERVED_WIN' ? 1 : 0,
    },
  };
}

export function record({ statePath, runs, updates, tagUpdates = {}, resultsDir, runUrl, now = new Date().toISOString(), base = root }) {
  const state = readJson(statePath, { branches: {} });
  state.branches ||= {};
  Object.assign(state.branches, updates);
  if (Object.keys(tagUpdates).length || runs.some(r => r.tag)) state.tags = { ...(state.tags || {}), ...tagUpdates };
  const results = [];
  if (resultsDir && existsSync(resultsDir)) {
    for (const d of readdirSync(resultsDir)) {
      const f = join(resultsDir, d, 'result.json');
      if (existsSync(f)) results.push(JSON.parse(readFileSync(f, 'utf8')));
    }
  }
  for (const run of runs) {
    const found = results.find(x => x.deployBranch === run.deployBranch && x.sha === run.sha);
    const r = found ? { ...found, tag: found.tag || run.tag || undefined } : { ...run, outcome: 'NO_RESULT', finishedAt: now, runUrl };
    if (run.watched) state.branches[run.branch] = { sha: run.sha, at: now, outcome: r.outcome, pr: run.pr, runUrl };
    if (run.tag) state.tags[run.tag] = { sha: run.sha, at: now, outcome: r.outcome, runUrl };
    if (r.outcome === 'NO_RESULT') continue;
    const dir = join(base, 'qa', 'card-runs', run.deployBranch, run.sha.slice(0, 7));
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
    const p = plan({ event: opt('event', 'schedule'), branch: opt('branch', 'all') || 'all', viewport: opt('viewport', 'iphone-15-pro') || 'iphone-15-pro',
      target: opt('target', 'tips') || 'tips', state: readJson(statePath, { branches: {} }), tips: remoteTips(repo), tags: remoteTags(repo), reports: existingReports(), repo });
    for (const n of p.notes) console.log(n);
    out('matrix', JSON.stringify({ include: p.runs }));
    out('runs', JSON.stringify(p.runs));
    out('has_runs', String(p.runs.length > 0));
    out('updates', JSON.stringify(p.updates));
    out('tag_updates', JSON.stringify(p.tagUpdates));
    out('has_updates', String(Object.keys(p.updates).length + Object.keys(p.tagUpdates).length > 0));
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### QA card watcher\n\n${p.notes.map(n => `- ${n}`).join('\n') || '- nothing changed'}\n\nQA legs: ${p.runs.length}\n`);
    const tokenMd = renderTokenReports(p.tokenReports);
    if (tokenMd) {
      console.log(tokenMd);
      if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${tokenMd}`);
      for (const r of p.tokenReports) {
        if (r.nonConforming.length) console.log(`::warning title=Commit token format::${r.branch} ${r.range}: ${r.nonConforming.length} commit(s) without a <tokens>_ prefix: ${r.nonConforming.map(c => c.sha7).join(' ')}`);
        if (r.tokens.missing) console.log(`::warning title=Token coverage::${r.branch} ${r.range}: ${coverageText(r.tokens)}`);
        // Comment on the merged PR when one is known (non-conforming commits only; never blocks).
        if (r.pr && r.nonConforming.length && process.env.GITHUB_ACTIONS) {
          try {
            execFileSync('gh', ['pr', 'comment', String(r.pr), '--repo', repo, '--body', renderTokenReports([r])], { stdio: ['ignore', 'inherit', 'inherit'] });
          } catch (error) { console.log(`::warning::could not comment on PR #${r.pr}: ${error.message.split('\n')[0]}`); }
        }
      }
    }
  } else if (cmd === 'record') {
    const s = record({ statePath, runs: JSON.parse(opt('runs', '[]')), updates: JSON.parse(opt('updates', '{}')), tagUpdates: JSON.parse(opt('tag-updates', '{}') || '{}'), resultsDir: opt('results'), runUrl: opt('run-url') });
    console.log(JSON.stringify(s, null, 2));
  } else {
    console.error('usage: card-branches.mjs list | plan --event E [--branch B] [--viewport V] [--target tips|tags] | record --runs JSON --updates JSON [--tag-updates JSON] --results DIR');
    process.exitCode = 2;
  }
}
