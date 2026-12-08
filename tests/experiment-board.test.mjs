import { describe, it, expect } from 'vitest';
import { renderDashboard, mergeDomainSettings, parseProcessLog, renderProcessStats } from '../scripts/deploy-amplify-board.mjs';
import { createNullMetrics } from '../scripts/collect-metrics.mjs';
import { frozenMetrics } from '../scripts/cards/build-card-data.mjs';
const experiment = {
  branch: 'claude.cli.opus-5-5.spec', modelLabel: 'Opus 5.5', method: 'Spec',
  preparedSha: '123456789', resultSha: 'abcdef012', status: 'Completed',
  activeSeconds: 120, wallSeconds: 180, estimatedTokens: null, actualTokens: 1000,
  evidenceUrl: 'https://github.com/example/results', summary: 'Observed <not invented>',
  buildStatus: 'passed', testStatus: 'passed', deployable: true,
};
function render(overrides = {}, rows = []) {
  return renderDashboard({}, [{ deployBranch: 'claude-cli-opus-5-5-spec', commit: 'abcdef012',
    sourceRef: 'abcdef012', url: 'https://example.test/', metrics: createNullMetrics(),
    experiment: { ...experiment, ...overrides }, rows }]);
}
const tagRow = (experimentOverrides = {}) => {
  const f = frozenMetrics({ metrics: createNullMetrics(), ...experimentOverrides });
  return { tag: 'claude.cli.opus-5-5.spec/first', name: 'first', sha: 'abcdef0123', sha7: 'abcdef0', date: '2026-10-14T09:00:00Z',
    metrics: f.metrics, marked: f.marked, naReasons: f.naReasons, metricsSource: f.source, commits: 2, churn: 10, days: 0.1,
    tokens: { sum: 100, counted: 2, missing: 0, unknown: 0, merges: 0, taskCommits: 2, sources: { 'tokens-est': 2 }, lowerBound: false, missingShas: [], warnings: [] }, kinds: {}, merges: { feature: 0, hotfix: 0, prLookup: false }, qa: null };
};
describe('experiment cards', () => {
  it('shows model, method, provenance and unavailable measures honestly', () => {
    const html = render();
    for (const text of ['Opus 5.5', 'Claude CLI', 'claude.cli.opus-5-5.spec',
      'Active: 2.0 min', 'Wall: 3.0 min', 'Tokens estimated: N/A', 'Provider total: 1,000',
      'Independent gameplay: Not evaluated', 'Observed &lt;not invented&gt;']) expect(html).toContain(text);
  });
  it('retains failed runs without offering a nonexistent demo', () => {
    const html = render({ deployable: false, status: 'Blocked' });
    expect(html).toContain('Not deployable');
    expect(html).toContain('Blocked');
    expect(html).not.toContain('OPEN APP');
  });
});

it('preserves unrelated domain mappings when adding experiments', () => {
  expect(mergeDomainSettings([
    {prefix: 'cradleai', branchName: 'cradleai'},
    {prefix: 'solitaire', branchName: 'old-dashboard'},
  ], [
    {prefix: 'solitaire', branchName: 'dashboard'},
    {prefix: 'claude-cli-opus-5-5-spec-solitaire', branchName: 'claude-cli-opus-5-5-spec'},
  ])).toEqual([
    {prefix: 'cradleai', branchName: 'cradleai'},
    {prefix: 'solitaire', branchName: 'dashboard'},
    {prefix: 'claude-cli-opus-5-5-spec-solitaire', branchName: 'claude-cli-opus-5-5-spec'},
  ]);
});

describe('frozen cards and process stats', () => {
  it('keeps a frozen card with its live url, config mascot and notes', () => {
    const html = render({ frozen: true, runNote: 'crew pipeline',
      timeNote: 'Wall N/A: start not recorded', tokensNote: 'Estimate, lower bound', liveUrl: 'https://frozen.example.test/' });
    for (const text of ['claude-mascot', 'crew pipeline', 'Wall N/A: start not recorded',
      'Estimate, lower bound', 'OPEN APP', 'Process (git): N/A', 'No tagged versions yet']) expect(html).toContain(text);
  });
  it('marks post-hoc values and explains remaining N/A on the tag row', () => {
    const extra = { postHocMetrics: { sloc: 1234 }, postHocNote: 'post-hoc note', naReasons: { tsErrors: 'JavaScript project' } };
    const html = render(extra, [tagRow(extra)]);
    expect(html).toContain('1,234*');
    expect(html).toContain('* post-hoc note');
    expect(html).toContain('N/A: JavaScript project');
    expect(html).toContain('abcdef0 TSE: JavaScript project');
  });
  it('sums [tokens-est] tags and counts kinds from git subjects', () => {
    const stats = parseProcessLog([
      '2026-12-04T21:29:29Z|[tokens-est:12000] [kind:docs] architecture',
      '2026-12-04T21:35:47Z|A: feat: build app [crew:implementer]',
      '2026-12-04T21:36:45Z|[tokens-est:20000] [kind:docs] review',
      '',
    ]);
    expect(stats).toMatchObject({ commits: 3, taggedCommits: 2, missingTokens: 1, tokensEst: 32000, kinds: { docs: 2, feat: 1 } });
    expect(renderProcessStats({ ...stats, base: 'abc1234', baseTime: '2026-12-04T21:00:00Z' }))
      .toContain('Tokens (commit tags, author estimates): 32,000 over 2/3 commits (lower bound)');
    expect(parseProcessLog(['2026-06-16T08:10:46Z|86595_gemini_3_5_flash', '2026-06-16T08:00:00Z|61520_gemini_3_5_flash'])).toMatchObject({ tokensEst: 148115, taggedCommits: 2 });
    expect(renderProcessStats({ ...parseProcessLog(['2026-06-16T08:10:46Z|first draft']), base: 'd6a0d1e', baseTime: '2026-06-16T04:04:28Z' }, true))
      .toContain('commits predate the token conventions');
  });
});
