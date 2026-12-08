#!/usr/bin/env node
// Token data-quality check: per app and per tag range (the card-back rows), how many commits carry a token number,
// how many are missing one, and which convention each number came from. Never fails (exit 0): it is a warning.
//
//   node scripts/cards/check-token-coverage.mjs            # table for every app in config/app-branches.json
//   node scripts/cards/check-token-coverage.mjs --markdown # same as a Markdown table (job summaries)
//
// The board build (scripts/deploy-amplify-board.mjs) prints the same report from its computed rows via formatCoverage.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadApps } from '../lib/app-config.mjs';
import { summarizeTokens, sourceMixText, coverageText } from '../lib/commit-tokens.mjs';
import { listTags, logRange } from './build-card-data.mjs';

const fmt = n => (n === null || n === undefined ? 'N/A' : Number(n).toLocaleString('en-US'));

/**
 * cards: [{ label, branch, rows: [{ name, sha7, from, tokens }] }] (tokens = summarizeTokens output).
 * Returns { text, markdown, warnings: string[] } — one warning per row with missing commits or parse warnings.
 */
export function formatCoverage(cards) {
  const lines = [], md = [], warnings = [];
  lines.push('Token coverage (per tag range; merges excluded from counts)');
  lines.push(`${'app / tag'.padEnd(44)} ${'range'.padEnd(16)} ${'commits'.padStart(7)} ${'parsed'.padStart(6)} ${'missing'.padStart(7)} ${'merges'.padStart(6)} ${'tokens'.padStart(10)}  sources`);
  md.push('### Token coverage', '', '| App / tag | Range | Commits | Parsed | Missing | Merges | Tokens | Sources |', '|---|---|---:|---:|---:|---:|---:|---|');
  for (const card of cards) {
    if (!card.rows?.length) {
      lines.push(`${card.label} (no tags)`);
      md.push(`| ${card.label} | no tags | | | | | | |`);
      continue;
    }
    for (const row of card.rows) {
      const t = row.tokens || {};
      const legacy = t.taskCommits === undefined;
      const range = `${row.from || '?'}..${row.sha7}`;
      const total = `${fmt(t.sum)}${t.lowerBound ? '+' : ''}`;
      const mix = legacy ? 'old row format (recompute)' : sourceMixText(t);
      lines.push(`${`${card.label} / ${row.name}`.padEnd(44)} ${range.padEnd(16)} ${String(t.taskCommits ?? '?').padStart(7)} ${String(t.counted ?? '?').padStart(6)} ${String(t.missing ?? '?').padStart(7)} ${String(t.merges ?? '?').padStart(6)} ${total.padStart(10)}  ${mix}`);
      md.push(`| ${card.label} / ${row.name} | \`${range}\` | ${t.taskCommits ?? '?'} | ${t.counted ?? '?'} | ${t.missing ?? '?'}${t.missing ? ' ⚠' : ''} | ${t.merges ?? '?'} | ${total} | ${mix} |`);
      if (legacy) warnings.push(`${card.label} ${row.name}: token fields in the old format; recompute the row`);
      else if (t.missing) {
        warnings.push(`${card.label} ${row.name} (${range}): ${coverageText(t)}; ${t.sum === null ? 'TOKENS shows N/A' : `TOKENS ${fmt(t.sum)} is a lower bound`}. Missing: ${t.missingShas.slice(0, 8).join(' ')}${t.missingShas.length > 8 ? ' ...' : ''}`);
      }
      for (const w of t.warnings || []) warnings.push(`${card.label} ${row.name} ${w.sha7} "${w.subject}": ${w.message}`);
    }
  }
  lines.push('("+" = lower bound: some commits in the range have no token record)');
  md.push('', '`+` = lower bound: some commits in the range have no token record.');
  if (warnings.length) {
    lines.push('', `${warnings.length} warning(s):`, ...warnings.map(w => `  ! ${w}`));
    md.push('', `**${warnings.length} warning(s)**`, '', ...warnings.map(w => `- ${w}`));
  }
  return { text: lines.join('\n'), markdown: md.join('\n'), warnings };
}

/** Token rows for every app straight from git (no measuring, no cache). */
export function coverageFromGit(git, apps = loadApps(), mainRef = 'origin/main') {
  return apps.map(app => {
    let prev = null;
    const rows = listTags(git, app.branch).map(t => {
      let from = prev;
      if (!from) { try { from = git(['merge-base', t.sha, mainRef]).trim(); } catch { from = null; } }
      prev = t.sha;
      return { name: t.name, sha7: t.sha.slice(0, 7), from: from ? from.slice(0, 7) : null, tokens: summarizeTokens(logRange(git, from ? `${from}..${t.sha}` : t.sha)) };
    });
    return { label: app.label, branch: app.branch, rows };
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const git = args => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 << 20 });
  const report = formatCoverage(coverageFromGit(git));
  console.log(process.argv.includes('--markdown') ? report.markdown : report.text);
}
