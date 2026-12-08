// Per-tag stat rows for the card backs.
//
// For an app branch B, every tag named `B/<name>` is one row. Rows are sorted by the tagged commit's committer
// date, oldest first (ties: tag name). Each row covers the commit range (previous row's commit .. this commit],
// i.e. `git log prev..this`; the first row starts at the app's fork point with main (`git merge-base <tag> origin/main`),
// so it counts every commit reachable from the tag and not from main. Each commit in a range is counted once.
//
// Row fields (cached in state/cards-state.json under tags[<tag>], keyed by tag + commit + range start, so only new
// or moved tags are recomputed): commit/tag, every legacy board stat at that commit (frozen results.json values for
// a frozen app's own frozenRef, else the collector), tokens from scripts/lib/commit-tokens.mjs (every supported
// convention; merges excluded; commits without a number counted as missing), commits, churn, days, and feature/ +
// hotfix/ merges in the range. A cached row whose tokenParser differs from TOKEN_PARSER_VERSION gets its token fields
// recomputed from git once (cheap); its measured stats (SLOC, bundle, ...) are kept, never re-measured for that.
// QA columns are joined at render time from qa/card-runs/<deployBranch>/<sha7>/report.json (never cached).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCommitTokens, summarizeTokens, TOKEN_PARSER_VERSION } from '../lib/commit-tokens.mjs';

export const MERGE_PREFIXES = ['feature', 'hotfix'];

/** Compat wrapper over parseCommitTokens: N; 'unknown' when declared unknown; null when no (valid) number. */
export function parseTokens(subject) {
  const p = parseCommitTokens(subject);
  return p.unknown ? 'unknown' : p.tokens;
}

export function parseKind(subject) {
  const m = String(subject).match(/\[kind:([\w-]+)\]/) || String(subject).match(/^[AVS]: (\w+):/);
  return m ? m[1] : null;
}

/** Token and process summary over a list of commits (each counted once by sha). */
export function summarizeRange(commits) {
  const unique = [...new Map(commits.map(c => [c.sha, c])).values()];
  const kinds = {};
  for (const c of unique) {
    const kind = parseKind(c.subject);
    if (kind) kinds[kind] = (kinds[kind] || 0) + 1;
  }
  const times = unique.map(c => Date.parse(c.authorDate)).filter(Number.isFinite).sort((a, b) => a - b);
  return {
    commits: unique.length,
    tokens: summarizeTokens(unique),
    kinds,
    first: times.length ? new Date(times[0]).toISOString() : null,
    last: times.length ? new Date(times.at(-1)).toISOString() : null,
    days: times.length ? Math.round(((times.at(-1) - times[0]) / 86_400_000) * 10) / 10 : null,
  };
}

/** Merged-in branch prefix from a merge commit subject, or null. */
export function mergePrefixFromSubject(subject) {
  const s = String(subject);
  const branch = (s.match(/^Merge pull request #\d+ from [^/\s]+\/(\S+)/) || [])[1]
    || (s.match(/^Merge (?:remote-tracking )?branch '([^']+)'/) || [])[1];
  if (!branch) return null;
  const name = branch.replace(/^origin\//, '');
  return MERGE_PREFIXES.find(p => name.startsWith(`${p}/`)) || null;
}

/**
 * feature/ and hotfix/ merges among `commits` (the range). Merge commits are classified by their subject; a merge
 * whose subject does not say, and every single-parent first-parent commit (squash or rebase merges), is looked up
 * with lookupPulls(sha) -> [{ merged_at, merge_commit_sha, head: { ref } }] (GitHub commits/{sha}/pulls).
 * A PR counts only when its merge_commit_sha is this commit, so commits that were merely part of a PR do not count.
 */
export function countMerges(commits, tipSha, lookupPulls) {
  const bySha = new Map(commits.map(c => [c.sha, c]));
  const firstParent = new Set();
  for (let c = bySha.get(tipSha); c; c = bySha.get(c.parents[0])) firstParent.add(c.sha);
  const result = { feature: 0, hotfix: 0, lookups: 0, lookupErrors: 0, merges: [] };
  for (const c of commits) {
    const isMerge = c.parents.length > 1;
    let prefix = isMerge ? mergePrefixFromSubject(c.subject) : null;
    let via = prefix ? 'merge subject' : null;
    if (!prefix && lookupPulls && (isMerge || firstParent.has(c.sha))) {
      result.lookups += 1;
      try {
        const pr = (lookupPulls(c.sha) || []).find(p => p.merged_at && p.merge_commit_sha === c.sha);
        const ref = pr?.head?.ref || '';
        prefix = MERGE_PREFIXES.find(p => ref.startsWith(`${p}/`)) || null;
        if (prefix) via = `PR #${pr.number} (${isMerge ? 'merge' : 'squash/rebase'})`;
      } catch {
        result.lookupErrors += 1;
      }
    }
    if (prefix) { result[prefix] += 1; result.merges.push({ sha7: c.sha.slice(0, 7), prefix, via }); }
  }
  return result;
}

/** `git log` records for a range: sha, parents, authorDate, subject, body (for a `Tokens: N` trailer). */
export function logRange(git, range) {
  const out = git(['log', '--format=%H%x1f%P%x1f%aI%x1f%s%x1f%b%x1e', range]);
  return out.split('\x1e').map(s => s.trim()).filter(Boolean).map(rec => {
    const [sha, parents, authorDate, subject, body = ''] = rec.split('\x1f');
    return { sha, parents: parents ? parents.split(' ') : [], authorDate, subject, body: body.trim() };
  });
}

/** Lines added + deleted over the range's commits (same definition as the collector's churn). */
export function churn(git, range) {
  return git(['log', '--format=', '--numstat', range]).split('\n').reduce((sum, line) => {
    const [a, d] = line.split('\t');
    return sum + (Number(a) || 0) + (Number(d) || 0);
  }, 0);
}

/** Tags `<branch>/*`, sorted by tagged commit date oldest -> newest (ties by name). */
export function listTags(git, branch) {
  const out = git(['for-each-ref', '--format=%(refname:strip=2)%1f%(*objectname)%1f%(objectname)%1f%(*committerdate:iso-strict)%1f%(committerdate:iso-strict)', `refs/tags/${branch}/`]);
  return out.split('\n').filter(Boolean).map(line => {
    const [tag, peeled, object, peeledDate, date] = line.split('\x1f');
    return { tag, name: tag.slice(branch.length + 1), sha: peeled || object, date: peeledDate || date };
  }).filter(t => t.name)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date) || a.tag.localeCompare(b.tag));
}

/** QA player result for a commit, from qa/card-runs/<deployBranch>/<sha7>/report.json; null = not run. */
export function readQa(root, deployBranch, sha) {
  const file = join(root, 'qa', 'card-runs', deployBranch, sha.slice(0, 7), 'report.json');
  if (!existsSync(file)) return null;
  try {
    const r = JSON.parse(readFileSync(file, 'utf8'));
    const s = r.summary || {};
    return {
      outcome: r.outcome || null, stop: r.stop || null, actions: r.actions ?? null, seconds: r.seconds ?? null,
      findings: s.logicBugs ?? null, pageErrors: s.uiBugs ?? null, win: typeof s.wins === 'number' ? s.wins > 0 : null,
      viewport: r.viewport || null, runUrl: r.runUrl || null, at: r.generatedAt || null,
    };
  } catch {
    return null;
  }
}

/** Frozen results.json metrics as the board showed them: frozen values win, post-hoc values fill nulls (marked). */
export function frozenMetrics(experiment) {
  const postHoc = experiment.postHocMetrics || {};
  const marked = [];
  const metrics = {};
  for (const [key, value] of Object.entries(experiment.metrics || {})) {
    const v = value ?? postHoc[key] ?? null;
    if (value == null && postHoc[key] != null) marked.push(key);
    metrics[key] = typeof v === 'number' ? Math.round(v * 10) / 10 : v;
  }
  const naReasons = Object.fromEntries(Object.entries(experiment.naReasons || {}).filter(([key]) => metrics[key] == null));
  return { metrics, marked, naReasons, source: 'frozen results.json (measured at the result commit)' };
}

/**
 * Rows for one app. Options:
 *   git(args) -> stdout, lookupPulls(sha) -> PRs (optional), measure(app, sha) -> Promise<{metrics, naReasons, source}>
 *   cache: state.tags (mutated: new rows stored), root: repo root for QA reports, mainRef (default origin/main)
 *   offline: true -> rows that need measuring get N/A metrics with a reason and are NOT cached
 */
export async function buildCardRows(app, { git, lookupPulls, measure, cache = {}, root, mainRef = 'origin/main', offline = false, log = () => {} }) {
  const tags = listTags(git, app.branch);
  const rows = [];
  let prev = null;
  for (const t of tags) {
    let from = prev?.sha;
    if (!from) {
      try { from = git(['merge-base', t.sha, mainRef]).trim(); } catch { from = null; }
    }
    const range = from ? `${from}..${t.sha}` : t.sha;
    const cached = cache[t.tag];
    let row;
    if (cached && cached.sha === t.sha && cached.from === from && cached.row?.metricsSource !== 'not computed') {
      row = cached.row;
      if (cached.tokenParser !== TOKEN_PARSER_VERSION) {
        // Parser changed: refresh only the token fields from git; measured stats stay as cached.
        const before = row.tokens?.sum ?? null;
        row = { ...row, tokens: summarizeTokens(logRange(git, range)) };
        cache[t.tag] = { ...cached, tokenParser: TOKEN_PARSER_VERSION, tokensRecomputedAt: new Date().toISOString(), row };
        log(`[cards] ${t.tag}: token fields recomputed (parser v${TOKEN_PARSER_VERSION}): ${before ?? 'N/A'} -> ${row.tokens.sum ?? 'N/A'}`);
      }
    } else {
      log(`[cards] ${t.tag}: computing row for ${t.sha.slice(0, 7)} (range ${range.replace(/[0-9a-f]{40}/g, x => x.slice(0, 7))})`);
      const commits = logRange(git, range);
      const summary = summarizeRange(commits);
      const merges = countMerges(commits, t.sha, lookupPulls);
      let measured;
      if (app.experiment && app.frozen && t.sha === app.experiment.resultSha) measured = frozenMetrics(app.experiment);
      else if (offline || !measure) measured = { metrics: null, marked: [], naReasons: {}, source: 'not computed' };
      else measured = await measure(app, t.sha);
      row = {
        tag: t.tag, name: t.name, sha: t.sha, sha7: t.sha.slice(0, 7), date: t.date, from: from ? from.slice(0, 7) : null,
        metrics: measured.metrics, marked: measured.marked || [], naReasons: measured.naReasons || {}, metricsSource: measured.source,
        commits: summary.commits, churn: churn(git, range), days: summary.days, first: summary.first, last: summary.last,
        tokens: summary.tokens, kinds: summary.kinds,
        merges: { feature: merges.feature, hotfix: merges.hotfix, detail: merges.merges, lookups: merges.lookups, lookupErrors: merges.lookupErrors, prLookup: Boolean(lookupPulls) },
      };
      if (row.metricsSource !== 'not computed') cache[t.tag] = { sha: t.sha, from, computedAt: new Date().toISOString(), tokenParser: TOKEN_PARSER_VERSION, row };
    }
    rows.push({ ...row, qa: root ? readQa(root, app.deployBranch, t.sha) : null });
    prev = t;
  }
  return rows;
}
