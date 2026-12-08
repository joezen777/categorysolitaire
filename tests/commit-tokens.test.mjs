import { describe, it, expect } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  parseCommitTokens, summarizeTokens, checkSubject, coverageText, sourceMixText, TOKEN_PARSER_VERSION,
} from '../scripts/lib/commit-tokens.mjs';
import { loadApps } from '../scripts/lib/app-config.mjs';
import { buildCardRows } from '../scripts/cards/build-card-data.mjs';
import { coverageFromGit, formatCoverage } from '../scripts/cards/check-token-coverage.mjs';
import { tokenRangeReport, renderTokenReports } from '../scripts/qa/card-branches.mjs';

const git = args => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 << 20 });
const hasRef = ref => { try { git(['rev-parse', '--verify', '--quiet', ref]); return true; } catch { return false; } };

// [subject, tokens, source, unknown, warns?, hook accepts?]
const TABLE = [
  ['12000_add_hint_button', 12000, 'underscore', false, false, true],
  ['12000_add_hint_button [kind:feature] [skip ci]', 12000, 'underscore', false, false, true],
  ['0_agents_md_underscore_token_prefix_standard [skip ci]', 0, 'underscore', false, false, true],
  ['11149_gemini_3_5_flash', 11149, 'underscore', false, false, true],
  ['unknown_fix_draw_count', null, 'underscore', true, false, true],
  ['12k_add_hint', 12000, 'underscore', false, false, false], // parsed, but the standard is digits only
  ['12,000_add_hint', 12000, 'underscore', false, false, false],
  ['12000_', null, 'none', false, true, false], // no description
  ['12000_ [skip ci]', null, 'none', false, true, false],
  ['1.5k_x', null, 'none', false, true, false],
  ['-500_x', null, 'none', false, true, false],
  ['99999999_x', null, 'none', false, true, false], // absurd for one commit
  ['1,20_x', null, 'none', false, true, false],
  ['[tokens-est:1200] [kind:fix] x', 1200, 'tokens-est', false, false, true],
  ['[tokens-est:unknown] [kind:docs] x', null, 'tokens-est', true, false, true],
  ['[tokens-est:abc] x', null, 'none', false, true, false],
  ['[tokens-est:unknown] [kind:docs] y [skip ci]', null, 'tokens-est', true, false, true],
  ['[tokens-est:0] [kind:board] record card state (run 1) [skip ci]', 0, 'tokens-est', false, false, true],
  ['[tokens-est:-5] x', null, 'none', false, true, false],
  ['A: docs: add AGENTS.md conventions [~35k tokens]', 35000, 'crew-estimate', false, false, true],
  ['S: fix: tweak [~800 tokens]', 800, 'crew-estimate', false, false, true],
  ['A: feat: x [~1.5k tokens]', 1500, 'crew-estimate', false, false, true],
  ['A: feat: build Category Solitaire app [crew:implementer]', null, 'none', false, false, false],
  ['first draft claude vibe', null, 'none', false, false, false],
  ['Add approved TASK.md spec for Kiro Crew run [skip ci]', null, 'none', false, false, false],
  // Precedence: the bracket form wins, the other is ignored (never summed twice) and a mismatch warns.
  ['500_x [tokens-est:700]', 700, 'tokens-est', false, true, true],
  ['700_x [tokens-est:700]', 700, 'tokens-est', false, false, true],
  ['700_x [~2k tokens]', 2000, 'crew-estimate', false, true, true],
  ['[tokens-est:abc] 300_x', null, 'none', false, true, false], // underscore only counts at the start
  ['Merge pull request #12 from o/feature/claude.vibe/hint [skip ci]', null, 'none', false, false, true],
  ['Revert "12000_add_hint_button"', null, 'none', false, false, true],
  ['fixup! 12000_add_hint_button', null, 'none', false, false, true],
  ['squash! something', null, 'none', false, false, true],
  ['12000_Add_Hint', 12000, 'underscore', false, false, false], // parsed; hook wants lowercase
];

describe('commit token parser (table)', () => {
  it.each(TABLE)('%s', (subject, tokens, source, unknown, warns) => {
    const p = parseCommitTokens(subject);
    expect(p.tokens).toBe(tokens);
    expect(p.source).toBe(source);
    expect(p.unknown).toBe(unknown);
    expect(p.warnings.length > 0).toBe(warns);
  });
  it('reads a Tokens: body trailer at the lowest precedence', () => {
    expect(parseCommitTokens('plain subject', { body: 'details\n\nTokens: 4200' })).toMatchObject({ tokens: 4200, source: 'trailer' });
    expect(parseCommitTokens('300_x', { body: 'Tokens: 4200' })).toMatchObject({ tokens: 300, source: 'underscore' });
  });
  it('treats multi-parent commits and Merge subjects as merges', () => {
    expect(parseCommitTokens('anything', { parents: ['a', 'b'] }).isMerge).toBe(true);
    expect(parseCommitTokens("Merge branches 'x' and 'y' into z").isMerge).toBe(true);
    expect(parseCommitTokens('Merge sort helper', { parents: ['a'] }).isMerge).toBe(false);
  });
  it('excludes merges from the sum and the missing count; never double counts a sha', () => {
    const c = (sha, subject, parents = ['p']) => ({ sha, subject, parents });
    const t = summarizeTokens([c('a', '100_a'), c('a', '100_a'), c('b', '[tokens-est:50] b'), c('m', 'Merge pull request #1 from o/feature/x', ['p', 'q']),
      c('d', 'plain'), c('e', 'unknown_e'), c('f', '1.5k_f')]);
    expect(t).toMatchObject({ sum: 150, counted: 2, missing: 3, unknown: 1, merges: 1, taskCommits: 5, lowerBound: true, parser: TOKEN_PARSER_VERSION });
    expect(t.sources).toEqual({ underscore: 1, 'tokens-est': 1, none: 3 });
    expect(t.warnings.map(w => w.sha7)).toEqual(['f']);
    expect(coverageText(t)).toBe('3 of 5 commits have no token record, 1 marked unknown (1 merge commit not counted)');
    expect(sourceMixText(t)).toBe('1 [tokens-est:N], 1 <tokens>_<description>, 3 no token record');
    expect(summarizeTokens([c('x', 'plain')])).toMatchObject({ sum: null, missing: 1, lowerBound: false });
  });
});

describe('mixed range (backward compatible: every convention side by side)', () => {
  it('sums underscore, [tokens-est:N] and crew-estimate commits in one range; merges excluded, untagged missing', () => {
    const c = (sha, subject, parents = ['p']) => ({ sha, subject, parents });
    const range = [
      c('u1', '11149_gemini_3_5_flash'),                                     // underscore      11,149
      c('u2', '12,000_add_hint [kind:implementation]'),                      // underscore      12,000
      c('u3', '2k_tweak_layout'),                                            // underscore       2,000
      c('e1', '[tokens-est:20000] [kind:docs] reviewer findings'),           // tokens-est      20,000
      c('e2', '[tokens-est:300] [kind:docs] log push request'),              // tokens-est         300
      c('k1', 'A: docs: spec and design [~20k tokens]'),                     // crew-estimate   20,000
      c('k2', 'S: fix: small [~800 tokens]'),                                // crew-estimate      800
      c('b1', '500_x [tokens-est:700]'),                                     // tokens-est wins     700 (500 ignored)
      c('m1', 'Merge pull request #9 from o/feature/a/b [skip ci]', ['p', 'q']), // merge: excluded
      c('m2', "Merge branches 'a-impl' and 'a-qa' into a", ['p', 'q', 'r']),     // merge: excluded
      c('n1', 'A: feat: build app [crew:implementer]'),                      // missing
      c('n2', 'first draft claude vibe'),                                    // missing
      c('n3', '[tokens-est:unknown] [kind:docs] x'),                         // missing (unknown)
      c('n4', 'unknown_fix_draw'),                                           // missing (unknown)
      c('n5', '1.5k_bad'),                                                   // missing (unparseable, warns)
    ];
    const t = summarizeTokens(range);
    // 11149 + 12000 + 2000 + 20000 + 300 + 20000 + 800 + 700 = 66,949
    expect(11149 + 12000 + 2000 + 20000 + 300 + 20000 + 800 + 700).toBe(66949);
    expect(t).toMatchObject({ sum: 66949, counted: 8, missing: 5, unknown: 2, merges: 2, taskCommits: 13, lowerBound: true });
    expect(t.sources).toEqual({ underscore: 3, 'tokens-est': 3, 'crew-estimate': 2, none: 5 });
    expect(t.missingShas).toEqual(['n1', 'n2', 'n3', 'n4', 'n5']);
    expect(t.warnings.map(w => w.sha7)).toEqual(['b1', 'n5']);
    expect(coverageText(t)).toBe('5 of 13 commits have no token record, 2 marked unknown (2 merge commits not counted)');
  });
});

describe('commit-msg hook agrees with checkSubject', () => {
  const dir = mkdtempSync(join(tmpdir(), 'commit-msg-'));
  const hook = join(process.cwd(), 'scripts', 'hooks', 'commit-msg');
  it.each(TABLE)('%s', (subject, _t, _s, _u, _w, accepted) => {
    const file = join(dir, 'MSG');
    writeFileSync(file, `${subject}\n\nbody line\n# a comment\n`);
    const r = spawnSync('sh', [hook, file], { encoding: 'utf8' });
    expect(checkSubject(subject).ok).toBe(accepted);
    expect(r.status === 0).toBe(accepted);
    if (!accepted) expect(r.stderr).toContain('<tokens>_<description>');
  });
  it('skips leading comment lines and blank lines', () => {
    const file = join(dir, 'MSG2');
    writeFileSync(file, '# Please enter the commit message\n\n12000_add_hint_button\n');
    expect(spawnSync('sh', [hook, file]).status).toBe(0);
  });
});

describe('real history (pinned)', () => {
  // gemini.antigravity.vibe/first: the June commits used <tokens>_<description>; each number is that commit's tokens.
  it.skipIf(!hasRef('gemini.antigravity.vibe/first') || !hasRef('origin/main'))('Gemini first row = 11,149 + 61,520 + 86,595 = 159,264 over 3 commits', async () => {
    const app = loadApps().find(a => a.branch === 'gemini.antigravity.vibe');
    const [row] = await buildCardRows(app, { git, offline: true });
    const parts = git(['log', '--reverse', '--format=%s', `${git(['merge-base', 'gemini.antigravity.vibe/first', 'origin/main']).trim()}..gemini.antigravity.vibe/first`])
      .trim().split('\n').map(s => Number(s.split('_')[0]));
    console.log(`Gemini first row: ${parts.join(' + ')} = ${parts.reduce((a, b) => a + b, 0)}`);
    expect(parts).toEqual([11149, 61520, 86595]);
    expect(11149 + 61520 + 86595).toBe(159264);
    expect(row.tokens).toMatchObject({ sum: 159264, counted: 3, missing: 0, merges: 0, sources: { underscore: 3 }, lowerBound: false });
  });
  it.skipIf(!hasRef('claude.cli.sonnet-5-5.vibe/first'))('Sonnet 5.5 vibe first row is unchanged at 26,400 (all 11 [tokens-est:N])', async () => {
    const [row] = await buildCardRows(loadApps().find(a => a.branch === 'claude.cli.sonnet-5-5.vibe'), { git, offline: true });
    expect(row.tokens).toMatchObject({ sum: 26400, counted: 11, missing: 0, sources: { 'tokens-est': 11 } });
  });
  // kirocrew.auto.spec/first: 17 commits = 10 [tokens-est:N] (93,300) + 1 octopus merge (not a task) + 6 with no number
  // anywhere (3 `A: ... [crew:<role>]`, 3 plain setup commits). None carries [~Nk tokens], so the sum is unchanged.
  it.skipIf(!hasRef('kirocrew.auto.spec/first') || !hasRef('origin/main'))('Kiro Crew first row stays 93,300, now a labelled lower bound', async () => {
    const [row] = await buildCardRows(loadApps().find(a => a.branch === 'kirocrew.auto.spec'), { git, offline: true });
    expect(row.commits).toBe(17);
    expect(row.tokens).toMatchObject({ sum: 93300, counted: 10, missing: 6, merges: 1, taskCommits: 16, lowerBound: true, sources: { 'tokens-est': 10, none: 6 } });
    expect(coverageText(row.tokens)).toBe('6 of 16 commits have no token record (1 merge commit not counted)');
  });
  // Before this parser (state/cards-state.json at c1c8f8d) vs now, for every card's first row. Only Gemini changes
  // (its underscore subjects were ignored); Kiro Crew keeps 93,300 but is now labelled a lower bound (6 missing + 1 merge,
  // where the old row said 7 untagged).
  const BEFORE_AFTER = {
    'claude.cli.opus-5-5.vibe': [94500, 94500, 11, 0], 'claude.cli.opus-5-5.spec': [150800, 150800, 35, 0],
    'claude.cli.opus-5-5.steering': [89000, 89000, 18, 0], 'claude.cli.sonnet-5-5.vibe': [26400, 26400, 11, 0],
    'claude.cli.sonnet-5-5.spec': [95300, 95300, 28, 0], 'claude.cli.sonnet-5-5.steering': [62000, 62000, 26, 0],
    'kirocrew.auto.spec': [93300, 93300, 10, 6], 'gemini.antigravity.vibe': [null, 159264, 3, 0],
    'claude.vibe': [null, null, 0, 1], 'codex.vibe': [null, null, 0, 1], 'cerebras.vibe': [null, null, 0, 2], 'develop.kiro.vibe': [null, null, 0, 1],
  };
  it.skipIf(!hasRef('kirocrew.auto.spec/first') || !hasRef('origin/main'))('every card first row: totals unchanged except Gemini', async () => {
    for (const app of loadApps()) {
      const [before, after, counted, missing] = BEFORE_AFTER[app.branch];
      const [row] = await buildCardRows(app, { git, offline: true });
      expect([app.branch, row.tokens.sum, row.tokens.counted, row.tokens.missing]).toEqual([app.branch, after, counted, missing]);
      if (before !== after) expect(app.branch).toBe('gemini.antigravity.vibe');
    }
  });
  it.skipIf(!hasRef('claude.vibe/first'))('June vibe drafts with no number are N/A with a reason, never 0', async () => {
    const [row] = await buildCardRows(loadApps().find(a => a.branch === 'claude.vibe'), { git, offline: true });
    expect(row.tokens).toMatchObject({ sum: null, counted: 0, missing: 1 });
    expect(coverageText(row.tokens)).toBe('1 of 1 commit has no token record');
  });
  it.skipIf(!hasRef('kirocrew.auto.spec/first') || !hasRef('origin/main'))('coverage check reports every app and warns on missing rows', () => {
    const report = formatCoverage(coverageFromGit(git));
    expect(report.text).toContain('159,264');
    expect(report.text).toContain('93,300+');
    expect(report.warnings.some(w => w.startsWith('Kiro Crew Auto Spec first'))).toBe(true);
    expect(report.warnings.some(w => w.startsWith('Gemini'))).toBe(false);
  });
});

describe('QA watcher token report', () => {
  it('lists non-conforming subjects of a newly merged range', () => {
    const r = tokenRangeReport('claude.vibe', 'a'.repeat(40), 'b'.repeat(40), [
      { sha: 'c1'.padEnd(40, '0'), parents: ['x'], subject: '12000_add_hint_button' },
      { sha: 'c2'.padEnd(40, '0'), parents: ['x'], subject: 'tweak things' },
      { sha: 'c3'.padEnd(40, '0'), parents: ['x', 'y'], subject: 'Merge pull request #5 from o/feature/claude.vibe/hint' },
    ], 5);
    expect(r.nonConforming.map(c => c.sha7)).toEqual(['c200000']);
    const md = renderTokenReports([r]);
    expect(md).toContain('PR #5');
    expect(md).toContain('1 of 2 commits has no token record (1 merge commit not counted)');
    expect(md).toContain('tweak things');
    expect(md).toContain('Format: Start the subject with <tokens>_<description>');
  });
});
