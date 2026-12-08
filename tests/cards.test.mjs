import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { loadApps, validateConfig, CONFIG_PATH } from '../scripts/lib/app-config.mjs';
import {
  parseTokens, summarizeRange, mergePrefixFromSubject, countMerges, buildCardRows, logRange, frozenMetrics,
} from '../scripts/cards/build-card-data.mjs';
import { decideCard, isBuildInput } from '../scripts/cards/card-state.mjs';
import { renderBoard, renderStatTable, COLUMNS, triviaFact } from '../scripts/cards/render-cards.mjs';
import { plan, tagsOf } from '../scripts/qa/card-branches.mjs';

const git = args => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 << 20 });
const hasRef = ref => { try { git(['rev-parse', '--verify', '--quiet', ref]); return true; } catch { return false; } };
const raw = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));

describe('config/app-branches.json loader', () => {
  const apps = loadApps();
  it('lists the 12 board cards in board order with derived fields', () => {
    expect(apps).toHaveLength(12);
    expect(apps.map(a => a.cardNumber)).toEqual([...Array(12).keys()].map(i => i + 1));
    const kiro = apps.find(a => a.branch === 'kirocrew.auto.spec');
    expect(kiro).toMatchObject({ appDir: 'app', frozen: true, sourceRef: kiro.frozenRef, url: 'https://kirocrew-auto-spec-solitaire.cardbrdbx.com/' });
    expect(apps.find(a => a.branch === 'gemini.antigravity.vibe')).toMatchObject({ deployBranch: 'gemini-vibe', sourceRef: 'origin/gemini.antigravity.vibe', watchQa: true });
    expect(apps.filter(a => a.watchQa).map(a => a.branch)).toEqual(['claude.vibe', 'codex.vibe', 'cerebras.vibe', 'develop.kiro.vibe', 'gemini.antigravity.vibe']);
  });
  it('pins each frozen experiment card to its results.json resultSha', () => {
    for (const app of apps.filter(a => a.experiment)) expect(app.frozenRef).toBe(app.experiment.resultSha);
  });
  it('rejects bad entries with every problem listed', () => {
    const bad = structuredClone(raw);
    bad.apps.push({ ...bad.apps[0], method: 'yolo', theme: { primary: 'red' } });
    expect(() => validateConfig(bad)).toThrow(/method must be one of[\s\S]*theme.primary[\s\S]*duplicate branch/);
    const watchedFrozen = structuredClone(raw);
    watchedFrozen.apps[0].watchQa = true;
    expect(() => validateConfig(watchedFrozen)).toThrow(/cannot be watched/);
  });
  it('a new app is one config entry: it appears on the board and in the QA watcher', () => {
    const cfg = structuredClone(raw);
    cfg.apps.push({ branch: 'new.app.vibe', team: 'New', deployBranch: 'new-app-vibe', label: 'New Vibe', method: 'vibe', model: 'M', tool: 'T', appDir: '.', frozen: false, watchQa: true,
      theme: { primary: '#000000', secondary: '#ffffff', accent: '#10a37f', text: '#ffffff', accentText: '#000000' } });
    const extended = loadApps({ config: cfg });
    expect(extended.at(-1)).toMatchObject({ host: 'new-app-vibe-solitaire.cardbrdbx.com', sourceRef: 'origin/new.app.vibe', cardNumber: 13 });
  });
  it('theme text colours meet WCAG AA (4.5:1) on their backgrounds', () => {
    const lum = hex => {
      const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    for (const app of apps) {
      expect(contrast(app.theme.text, app.theme.primary), `${app.branch} text/primary`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(app.theme.accentText, app.theme.accent), `${app.branch} accentText/accent`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('tag-range token summing', () => {
  it('parses numeric, unknown and missing estimates', () => {
    expect(parseTokens('[tokens-est:1200] [kind:fix] x')).toBe(1200);
    expect(parseTokens('[tokens-est:unknown] [kind:docs] x')).toBe('unknown');
    expect(parseTokens('Merge pull request #3 from o/feature/a')).toBeNull();
  });
  it('counts each commit once and keeps unknown/missing separate', () => {
    const c = (sha, subject) => ({ sha, parents: ['p'], authorDate: '2026-12-01T00:00:00Z', subject });
    const s = summarizeRange([c('a', '[tokens-est:100] [kind:fix] a'), c('a', '[tokens-est:100] [kind:fix] a'), c('b', '[tokens-est:unknown] b'), c('d', 'plain')]);
    expect(s).toMatchObject({ commits: 3, tokens: { sum: 100, counted: 1, unknown: 1, missing: 2, lowerBound: true }, kinds: { fix: 1 } });
    expect(summarizeRange([c('x', 'plain')]).tokens.sum).toBeNull();
  });
  // Real history: kirocrew.auto.spec/first, range = merge-base(tag, origin/main)..tag (17 commits).
  // Hand check: 20000+3000+12000+300+7000+6000+9000+16000+14000+6000 = 93,300 over 10 tagged commits;
  // 1 octopus merge (not counted) + 6 missing (3 crew commits, 3 [skip ci] setup commits). See commit-tokens.test.mjs.
  it.skipIf(!hasRef('kirocrew.auto.spec/first') || !hasRef('origin/main'))('sums the real kirocrew.auto.spec/first range', async () => {
    const app = loadApps().find(a => a.branch === 'kirocrew.auto.spec');
    const [row] = await buildCardRows(app, { git, offline: true });
    expect(row).toMatchObject({ name: 'first', sha7: '1fb4353', commits: 17, tokens: { sum: 93300, counted: 10, unknown: 0, missing: 6, merges: 1 } });
    expect(row.merges).toMatchObject({ feature: 0, hotfix: 0 });
    expect(row.metrics.sloc).toBe(2970); // frozen results.json value at the frozenRef
  });
  // Hand check (claude.cli.sonnet-5-5.vibe/first, 11 commits since the fork):
  // 600+2500+2500+6500+2500+1500+4500+300+5500+0+0 = 26,400.
  it.skipIf(!hasRef('claude.cli.sonnet-5-5.vibe/first'))('sums the real claude.cli.sonnet-5-5.vibe/first range', async () => {
    const app = loadApps().find(a => a.branch === 'claude.cli.sonnet-5-5.vibe');
    const [row] = await buildCardRows(app, { git, offline: true });
    expect(row).toMatchObject({ commits: 11, tokens: { sum: 26400, counted: 11, unknown: 0, missing: 0 } });
  });
  it('uses (previous tag .. tag] for later rows and caches by tag + sha + range start', async () => {
    const commits = {
      'F..T1': [{ sha: 'T1', parents: ['F'], authorDate: '2026-01-01T00:00:00Z', subject: '[tokens-est:10] a' }],
      'T1..T2': [
        { sha: 'T2', parents: ['M'], authorDate: '2026-01-03T00:00:00Z', subject: '[tokens-est:5] b' },
        { sha: 'M', parents: ['T1', 'X'], authorDate: '2026-01-02T00:00:00Z', subject: 'Merge pull request #4 from o/hotfix/app.vibe/x' },
        { sha: 'X', parents: ['T1'], authorDate: '2026-01-02T00:00:00Z', subject: '[tokens-est:7] c' },
      ],
    };
    const fakeGit = args => {
      if (args[0] === 'for-each-ref') return 'app.vibe/v2\x1fT2\x1fo2\x1f2026-01-03T00:00:00Z\x1f\napp.vibe/first\x1fT1\x1fo1\x1f2026-01-01T00:00:00Z\x1f\n';
      if (args[0] === 'merge-base') return 'F\n';
      const range = args.at(-1);
      if (args[0] === 'log' && args.includes('--numstat')) return '1\t1\tx\n';
      return (commits[range] || []).map(c => [c.sha, c.parents.join(' '), c.authorDate, c.subject].join('\x1f') + '\x1e').join('');
    };
    const cache = {};
    let measured = 0;
    const measure = async () => { measured += 1; return { metrics: { sloc: 1 }, naReasons: {}, source: 'fake' }; };
    const app = { branch: 'app.vibe', deployBranch: 'app-vibe' };
    const rows = await buildCardRows(app, { git: fakeGit, measure, cache });
    expect(rows.map(r => [r.name, r.commits, r.tokens.sum, r.merges.hotfix])).toEqual([['first', 1, 10, 0], ['v2', 3, 12, 1]]);
    await buildCardRows(app, { git: fakeGit, measure, cache });
    expect(measured).toBe(2);
    // An older parser version in the cache: token fields are recomputed once, stats are NOT re-measured.
    cache['app.vibe/first'] = { ...cache['app.vibe/first'], tokenParser: 1, row: { ...cache['app.vibe/first'].row, tokens: { sum: 0, tagged: 0 } } };
    const again = await buildCardRows(app, { git: fakeGit, measure, cache });
    expect(measured).toBe(2);
    expect(again[0].tokens).toMatchObject({ sum: 10, counted: 1, parser: 2 });
    expect(again[0].metrics).toEqual({ sloc: 1 });
    expect(cache['app.vibe/first'].tokenParser).toBe(2);
  });
});

describe('feature/hotfix merge counting', () => {
  it('reads merged-in branch names from merge subjects', () => {
    expect(mergePrefixFromSubject('Merge pull request #12 from joezen777/feature/claude.vibe/hint')).toBe('feature');
    expect(mergePrefixFromSubject("Merge branch 'hotfix/claude.vibe/draw' into claude.vibe")).toBe('hotfix');
    expect(mergePrefixFromSubject('Merge pull request #8 from joezen777/codex/reduce-hash')).toBeNull();
  });
  it('counts squash merges via the PR lookup only when the PR merged as that commit', () => {
    const commits = [
      { sha: 's2', parents: ['s1'], subject: 'Add hint button (#21)' },
      { sha: 's1', parents: ['m1'], subject: 'Fix draw (#20)' },
      { sha: 'm1', parents: ['b0', 'f1'], subject: 'Merge pull request #19 from o/feature/app/x' },
      { sha: 'f1', parents: ['b0'], subject: 'work inside the feature branch' },
      { sha: 'b0', parents: ['z'], subject: 'plain commit' },
    ];
    const pulls = {
      s2: [{ number: 21, merged_at: 't', merge_commit_sha: 's2', head: { ref: 'feature/app/hint' } }],
      s1: [{ number: 20, merged_at: 't', merge_commit_sha: 's1', head: { ref: 'hotfix/app/draw' } }],
      f1: [{ number: 19, merged_at: 't', merge_commit_sha: 'm1', head: { ref: 'feature/app/x' } }],
      b0: [],
    };
    const looked = [];
    const result = countMerges(commits, 's2', sha => { looked.push(sha); return pulls[sha] || []; });
    expect(result).toMatchObject({ feature: 2, hotfix: 1, lookupErrors: 0 });
    expect(looked).not.toContain('f1'); // not on the first-parent chain: never looked up, never double-counted
    expect(countMerges(commits, 's2', () => { throw new Error('offline'); })).toMatchObject({ feature: 1, hotfix: 0, lookupErrors: 3 });
  });
});

describe('incremental decisions', () => {
  const app = { frozen: false, appDir: '.' };
  const paths = list => () => list;
  it('never rebuilds frozen apps', () => {
    expect(decideCard({ frozen: true, frozenRef: 'a'.repeat(40) }, 'x', undefined, paths(['src/a.ts'])).decision).toBe('frozen');
  });
  it('rebuilds when nothing was deployed, reuses an unchanged tip', () => {
    expect(decideCard(app, 'b', undefined, paths([])).decision).toBe('rebuild');
    expect(decideCard(app, 'b', { tip: 'b', deployedSha: 'a' }, paths(['src/a.ts'])).decision).toBe('unchanged');
  });
  it('treats docs-only movement as no redeploy, code movement as rebuild', () => {
    expect(decideCard(app, 'c', { tip: 'b', deployedSha: 'a' }, paths(['AGENTS.md', 'docs/x.png', '.github/workflows/q.yml'])).decision).toBe('docs-only');
    expect(decideCard(app, 'c', { tip: 'b', deployedSha: 'a' }, paths(['AGENTS.md', 'src/App.tsx'])).decision).toBe('rebuild');
    expect(isBuildInput('README.md', 'app')).toBe(false);
    expect(isBuildInput('scripts/x.mjs', 'app')).toBe(false);
    expect(isBuildInput('app/src/x.ts', 'app')).toBe(true);
  });
});

describe('card rendering', () => {
  const row = {
    tag: 'x/first', name: 'first', sha: 'abcdef1234', sha7: 'abcdef1', date: '2026-10-14T00:00:00Z', from: 'f0f0f0f',
    metrics: { sloc: 1200, tsErrors: null }, naReasons: { tsErrors: 'JavaScript project' }, marked: ['sloc'],
    commits: 3, churn: 40, days: 0.2, tokens: { sum: 900, counted: 2, missing: 1, unknown: 0, merges: 0, taskCommits: 3, sources: { 'tokens-est': 2, none: 1 }, lowerBound: true, missingShas: ['ccc0000'], warnings: [] }, kinds: { fix: 2 },
    merges: { feature: 1, hotfix: 0, prLookup: true, lookupErrors: 0 },
    qa: { outcome: 'INCOMPLETE', stop: 'POLICY_EXHAUSTED', actions: 22, seconds: 26.3, findings: 1, pageErrors: 0, win: false },
  };
  it('has one row per tag starting with the hash then the tag, with every column', () => {
    const html = renderStatTable([row, { ...row, sha7: 'bbbbbbb', name: 'v2', qa: null }]);
    expect(html.indexOf('abcdef1')).toBeLessThan(html.indexOf('>first<'));
    expect(html.indexOf('abcdef1')).toBeLessThan(html.indexOf('bbbbbbb'));
    for (const [abbr] of COLUMNS) expect(html).toContain(`>${abbr}<`);
    expect(html).toContain('1,200*');
    expect(html).toContain('N/A: JavaScript project');
    expect(html).toContain('900†');
    expect(html).toContain('Lower bound: 1 of 3 commits has no token record');
    expect(html).toContain('>INC<');
    expect(html).toContain('not run');
    expect(html).toContain('TAG TOTALS');
  });
  it('shows a clear empty row with no tags', () => {
    expect(renderStatTable([])).toContain('No tagged versions yet');
  });
  it('renders a self-contained flip board with themed fronts and a desktop toggle', () => {
    const [app] = loadApps();
    const html = renderBoard([{ ...app, rows: [row], shots: { phone: 'screenshots/cards/x/phone.png' }, process: null }]);
    for (const text of ['class="face front"', 'class="face back"', '@media (orientation:landscape)', 'matchMedia', 'prefers-reduced-motion',
      'aria-pressed="false"', 'Show backs', 'sessionStorage', `--p:${app.theme.primary}`, 'screenshots/cards/x/phone.png', 'Complete Tagged-Version Record']) expect(html).toContain(text);
    expect(html).not.toMatch(/<script[^>]+src=|<link[^>]+href=["']http|<img[^>]+src=["']https?:/i);
    expect(triviaFact({ label: 'X', rows: [row] })).toContain('2 of 3 commits carry token estimates: 900+ tokens');
    expect(html).toContain('TOKENS · <b>first</b>: 900 is a lower bound — 1 of 3 commits has no token record; sources: 2 [tokens-est:N], 1 no token record.');
  });
});

describe('card board: orientation picks the side on every device', () => {
  it('uses landscape = backs / portrait = fronts for phones AND desktop windows, and fits the record on one row', () => {
    const [app] = loadApps();
    const html = renderBoard([{ ...app, rows: [], shots: {}, process: null }]);
    // layout: shared landscape rules, phone slides for short screens, one wide card per row for tall-enough landscape windows
    expect(html).toContain('@media (orientation:landscape){');
    expect(html).toContain('@media (orientation:landscape) and (max-height:540px)');
    expect(html).toContain('@media (orientation:landscape) and (min-height:541px)');
    // the side is driven by the plain orientation query (no phone-only max-height query left in the script)
    expect(html).toContain("matchMedia('(orientation: landscape)')");
    expect(html).not.toContain('max-height: 540px)');
    // the desktop toggle is no longer hidden in landscape; only phone-landscape hides it
    expect(html).not.toContain('html.is-landscape .flip-all');
    // one row per tag: nowrap cells scaled to the card width by the fit step
    for (const text of ['white-space:nowrap', 'function fit(', 'data-fit', 'max-content', 'MIN_FONT', 'ResizeObserver']) expect(html).toContain(text);
    expect(html).toContain('Portrait shows the front; landscape shows the back');
  });
  it('renders the front and the back as two distinct blocks (never one card that is reshaped)', () => {
    const [app] = loadApps();
    const html = renderBoard([{ ...app, rows: [], shots: {}, process: null }]);
    expect(html).toContain('<div class="side side-front">');
    expect(html).toContain('<div class="side side-back">');
    // no morphing inner box, no 3D half-turn used to decide the side
    expect(html).not.toContain('tcard-inner');
    expect(html).not.toContain('rotateY(180deg)');
    // CSS chooses the visible block; manual overrides are data-side attributes that beat the orientation default
    expect(html).toContain('.tcard .side-front{display:none');
    expect(html).toContain('.tcard[data-side="back"] .side-back{display:block}');
    expect(html).toContain('.tcard[data-side="front"] .side-front{display:block}');
    // the front keeps the original portrait card shape in every orientation
    expect(html).toContain('.side-front{aspect-ratio:5/7}');
    // narrow record table
    expect(html).toContain('font-stretch:condensed');
  });
});

describe('QA watcher: tags', () => {
  const all = [{ branch: 'a.vibe', deployBranch: 'a-vibe', label: 'A', appDir: '.', ref: null, watched: true }, { branch: 'a.vibe.two', deployBranch: 'a-vibe-two', label: 'B', appDir: 'app', ref: 'f'.repeat(40), watched: false }];
  const tags = { 'a.vibe/first': '1'.repeat(40), 'a.vibe/v2': '2'.repeat(40), 'a.vibe.two/first': '3'.repeat(40) };
  it('matches the exact tag namespace', () => {
    expect(tagsOf(all[0], tags).map(t => t.tag)).toEqual(['a.vibe/first', 'a.vibe/v2']);
  });
  it('seeds on first sight, then QAs only new or moved tags (skipping commits that already have a report)', () => {
    const base = { event: 'schedule', tips: { 'a.vibe': 'x' }, tags, repo: 'o/r', api: () => ({ commits: [] }), all };
    const seeded = plan({ ...base, state: { branches: { 'a.vibe': { sha: 'x' } } } });
    expect(seeded.runs).toEqual([]);
    expect(Object.keys(seeded.tagUpdates)).toHaveLength(3);
    const state = { branches: { 'a.vibe': { sha: 'x' } }, tags: { 'a.vibe/first': { sha: '1'.repeat(40) }, 'a.vibe.two/first': { sha: '3'.repeat(40) } } };
    const next = plan({ ...base, state });
    expect(next.runs).toMatchObject([{ tag: 'a.vibe/v2', sha: '2'.repeat(40), key: 'a-vibe-2222222', appDir: '.' }]);
    const reported = plan({ ...base, state, reports: new Set(['a-vibe/2222222']) });
    expect(reported.runs).toEqual([]);
    expect(reported.tagUpdates['a.vibe/v2'].sha).toBe('2'.repeat(40));
  });
  it('dispatch --target tags runs every tag without a report, once per commit', () => {
    const p = plan({ event: 'workflow_dispatch', branch: 'all', target: 'tags', state: { branches: {} }, tips: { 'a.vibe': 'x' }, tags, reports: new Set(['a-vibe-two/3333333']), repo: 'o/r', all });
    expect(p.runs.map(r => r.tag)).toEqual(['a.vibe/first', 'a.vibe/v2']);
  });
});

describe('frozen metrics', () => {
  it('keeps frozen values and fills nulls from post-hoc values, marked', () => {
    const f = frozenMetrics({ metrics: { sloc: null, fileCount: 3, tsErrors: null }, postHocMetrics: { sloc: 10.04 }, naReasons: { tsErrors: 'JS', fileCount: 'unused' } });
    expect(f).toMatchObject({ metrics: { sloc: 10, fileCount: 3, tsErrors: null }, marked: ['sloc'], naReasons: { tsErrors: 'JS' } });
  });
  it('logRange parses git records', () => {
    const out = logRange(() => 'aaa\x1fbbb ccc\x1f2026-01-01T00:00:00Z\x1fMerge x\x1e\n', 'r');
    expect(out).toEqual([{ sha: 'aaa', parents: ['bbb', 'ccc'], authorDate: '2026-01-01T00:00:00Z', subject: 'Merge x', body: '' }]);
  });
});
