import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collectDeployHistory, renderDeployHistory, summarizeQa, sumTokens } from '../scripts/qa-history.mjs';

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

function makeRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'qa-history-'));
  git(dir, 'init', '-q', '-b', 'base');
  git(dir, 'config', 'user.email', 't@t');
  git(dir, 'config', 'user.name', 't');
  const commit = msg => { git(dir, 'commit', '-q', '--allow-empty', '-m', msg); return git(dir, 'rev-parse', 'HEAD'); };
  commit('root');
  return { dir, commit };
}

const report = (sha, at, extra = {}) => ({
  sha, generatedAt: at,
  card: { matchesSha: true, stats: { Code: { 'Source Lines of Code': '1,200' }, Quality: { 'Max Cyclomatic Complexity': '9' }, Health: { 'Security Vulnerabilities': '0' } } },
  phone: { loaded: true }, desktop: { loaded: true },
  checks: { defined: true, results: [{ id: 'a', pass: true }] }, ...extra,
});

function writeReport(dir, branch, sha, body) {
  const d = join(dir, 'docs', 'qa-runs', branch, sha.slice(0, 7));
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, 'report.json'), JSON.stringify(body));
}

describe('qa-history', () => {
  it('returns nothing when there is no qa data', () => {
    const { dir } = makeRepo();
    expect(collectDeployHistory(dir, 'b', 'base')).toEqual([]);
    expect(renderDeployHistory([])).toBe('');
  });

  it('builds one row per deploy with tokens since the previous deploy', () => {
    const { dir, commit } = makeRepo();
    git(dir, 'branch', 'start');
    const a = commit('[tokens-est:100] [kind:docs] a');
    commit('[tokens-est:50] [kind:docs] b');
    const c = commit('[tokens-est:25] [kind:docs] c');
    writeReport(dir, 'b', a, report(a, '2026-01-01T00:00:00Z', { summary: { cosmeticBugs: 1, logicBugs: 2, uiBugs: 3, wins: 4 } }));
    writeReport(dir, 'b', c, report(c, '2026-01-02T00:00:00Z'));
    const rows = collectDeployHistory(dir, 'b', 'start');
    expect(rows.map(r => r.sha7)).toEqual([c.slice(0, 7), a.slice(0, 7)]);
    expect(rows[1].tokens).toBe(100);
    expect(rows[0].tokens).toBe(75);
    expect(rows[0]).toMatchObject({ sloc: 1200, complexity: 9, security: 0 });
    expect(rows[1].qa).toEqual({ passed: true, cosmetic: 1, logic: 2, ui: 3, wins: 4 });
    expect(rows[0].qa.cosmetic).toBeNull();
  });

  it('counts findings by category and fails when a check fails', () => {
    const q = summarizeQa(report('x', 'y', {
      findings: [{ category: 'logic' }, { category: 'logic' }, { category: 'ui' }],
      checks: { defined: true, results: [{ id: 'a', pass: false }] },
    }));
    expect(q).toMatchObject({ passed: false, cosmetic: 0, logic: 2, ui: 1, wins: null });
  });

  it('reports unknown pass when no checks are defined', () => {
    expect(summarizeQa(report('x', 'y', { checks: { defined: false, results: [] } })).passed).toBeNull();
  });

  it('renders rows and escapes values', () => {
    const html = renderDeployHistory([{ sha7: '<b>', sloc: 5, complexity: null, security: 0, tokens: 12, allStats: {}, qa: { passed: true, cosmetic: 0, logic: 0, ui: 0, wins: 1 } }]);
    expect(html).toContain('&lt;b&gt;');
    expect(html).toContain('PASS');
    expect(html).toContain('&mdash;');
  });

  it('sumTokens returns null outside a repo range', () => {
    const { dir } = makeRepo();
    expect(sumTokens(dir, 'nope..alsonope')).toBeNull();
  });
});
