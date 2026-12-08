// Per-deploy history for a baseball card, built from a branch's docs/qa-runs data.
// A branch's QA job writes docs/qa-runs/<branch>/<sha7>/report.json. See the branch's deploy-report.mjs.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { summarizeTokens } from './lib/commit-tokens.mjs';

const num = v => {
  const n = Number(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) && String(v ?? '').trim() !== '' ? n : null;
};

/** Sum of token estimates (scripts/lib/commit-tokens.mjs) over `range`; 0 when none carry one. Null if git cannot answer. */
export function sumTokens(worktreePath, range) {
  try {
    const out = execFileSync('git', ['log', '--format=%H%x1f%P%x1f%s%x1e', range], { cwd: worktreePath, encoding: 'utf8' });
    const commits = out.split('\x1e').map(r => r.trim()).filter(Boolean).map(r => {
      const [sha, parents, subject] = r.split('\x1f');
      return { sha, parents: parents ? parents.split(' ') : [], subject };
    });
    return summarizeTokens(commits).sum ?? 0;
  } catch {
    return null;
  }
}

function findStat(stats, label) {
  for (const group of Object.values(stats || {})) if (label in group) return num(group[label]);
  return null;
}

/** QA result counts. Uses report.summary if present, else counts report.findings by category. */
export function summarizeQa(report) {
  const s = report.summary || {};
  const findings = Array.isArray(report.findings) ? report.findings : null;
  const count = cat => (findings ? findings.filter(f => f.category === cat).length : null);
  const checks = report.checks || {};
  const results = checks.results || [];
  const loaded = Boolean(report.phone?.loaded && report.desktop?.loaded);
  let passed = typeof s.passed === 'boolean' ? s.passed : null;
  if (passed === null && checks.defined && results.length) passed = loaded && results.every(r => r.pass);
  return {
    passed,
    cosmetic: num(s.cosmeticBugs) ?? count('cosmetic'),
    logic: num(s.logicBugs) ?? count('logic'),
    ui: num(s.uiBugs) ?? count('ui'),
    wins: num(s.wins),
  };
}

/**
 * Rows oldest to newest, then returned newest first.
 * extraDirs: more <sha7>/report.json folders, e.g. main's qa/card-runs/<deployBranch> written by the
 * QA Card Branches workflow. The branch's own docs/qa-runs report wins when both have the same sha7.
 */
export function collectDeployHistory(worktreePath, deployBranch, baseRef = 'origin/main', extraDirs = []) {
  const reports = [];
  for (const dir of [join(worktreePath, 'docs', 'qa-runs', deployBranch), ...extraDirs]) {
    if (!existsSync(dir)) continue;
    for (const sha7 of readdirSync(dir)) {
      const file = join(dir, sha7, 'report.json');
      if (!existsSync(file) || reports.some(r => r.sha7 === sha7)) continue;
      try {
        reports.push({ sha7, report: JSON.parse(readFileSync(file, 'utf8')) });
      } catch {
        // A broken report is skipped, not fatal.
      }
    }
  }
  if (!reports.length) return [];
  reports.sort((a, b) => String(a.report.generatedAt).localeCompare(String(b.report.generatedAt)));
  const rows = reports.map(({ sha7, report }, i) => {
    const sha = report.sha || sha7;
    const prev = i > 0 ? reports[i - 1].report.sha || reports[i - 1].sha7 : null;
    const stats = report.card?.stats || {};
    return {
      sha7,
      generatedAt: report.generatedAt,
      sloc: findStat(stats, 'Source Lines of Code'),
      complexity: findStat(stats, 'Max Cyclomatic Complexity'),
      security: findStat(stats, 'Security Vulnerabilities'),
      tokens: sumTokens(worktreePath, `${prev ? `${prev}..` : `${baseRef}..`}${sha}`),
      allStats: stats,
      cardMatchedCommit: report.card?.matchesSha === true,
      qa: summarizeQa(report),
    };
  });
  return rows.reverse();
}

const esc = v => String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const show = v => (v === null || v === undefined ? '&mdash;' : typeof v === 'number' ? v.toLocaleString('en-US') : esc(v));
const qaCell = p => (p === null ? '&mdash;' : p ? 'PASS' : 'FAIL');

/** HTML block for one card. Empty string when no QA data exists. */
export function renderDeployHistory(rows) {
  if (!rows || !rows.length) return '';
  const body = rows.map(r => {
    const detail = Object.entries(r.allStats || {}).map(([group, stats]) =>
      `<div><b>${esc(group)}</b>: ${Object.entries(stats).map(([k, v]) => `${esc(k)} ${esc(v ?? '—')}`).join(' · ')}</div>`).join('');
    return `<tr>
      <td>${esc(r.sha7)}</td><td>${show(r.sloc)}</td><td>${show(r.complexity)}</td><td>${show(r.security)}</td>
      <td>${show(r.tokens)}</td><td>${qaCell(r.qa.passed)}</td>
      <td>${show(r.qa.cosmetic)}</td><td>${show(r.qa.logic)}</td><td>${show(r.qa.ui)}</td><td>${show(r.qa.wins)}</td></tr>
      ${detail ? `<tr class="deploy-detail"><td colspan="10"><details><summary>all stats</summary>${detail}</details></td></tr>` : ''}`;
  }).join('');
  return `<section class="deploy-history" aria-label="Deploy history">
    <h2>Deploys</h2>
    <div class="deploy-scroll"><table>
      <thead><tr><th>Commit</th><th>SLOC</th><th>Cmplx</th><th>Vulns</th><th>Tokens</th><th>QA</th><th>Cosm</th><th>Logic</th><th>UI</th><th>Wins</th></tr></thead>
      <tbody>${body}</tbody></table></div>
    <p class="deploy-note">Tokens = estimate since the previous deploy. &mdash; = not measured.</p>
  </section>`;
}

export const DEPLOY_HISTORY_CSS = `.deploy-history{margin-top:8px;border:2px solid var(--navy);padding:6px;background:rgba(247,232,184,.42)}.deploy-history h2{font-family:var(--condensed);font-size:14px;text-transform:uppercase;color:var(--navy)}.deploy-scroll{overflow-x:auto}.deploy-history table{border-collapse:collapse;width:100%;font-size:9px;font-weight:900}.deploy-history th,.deploy-history td{border:1px solid var(--navy);padding:2px 4px;text-align:right}.deploy-history th:first-child,.deploy-history td:first-child{text-align:left}.deploy-history details{font-weight:400;text-align:left}.deploy-note{font-size:8px}`;
