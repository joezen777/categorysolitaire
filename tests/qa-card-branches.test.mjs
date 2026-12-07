import { describe, it, expect } from 'vitest';
import { cards, detectMerge, plan, historyReport } from '../scripts/qa/card-branches.mjs';
import { parseArgs } from '../scripts/qa-evaluate.mjs';
import { deviceProfile } from '../scripts/qa/devices.mjs';
import { summarizeQa } from '../scripts/qa-history.mjs';

const c = (sha, parents, message = 'x') => ({ sha, parents: parents.map(p => ({ sha: p })), commit: { message } });
const api = (commits, pulls = {}) => path => {
  if (path.includes('/compare/')) return { status: 'ahead', commits };
  const sha = path.match(/commits\/(\w+)\/pulls/)[1];
  return pulls[sha] || [];
};

describe('card QA watcher', () => {
  it('lists 12 cards, 5 watched', () => {
    expect(cards()).toHaveLength(12);
    expect(cards().filter(x => x.watched).map(x => x.branch)).toEqual(['claude.vibe', 'codex.vibe', 'cerebras.vibe', 'develop.kiro.vibe', 'gemini.antigravity.vibe']);
  });
  it('detects merge commits with PR numbers', () => {
    const m = detectMerge('o/r', 'claude.vibe', 'a', 'c', api([c('b', ['a']), c('c', ['b', 'z'], 'Merge pull request #12 from o/change/claude.vibe/x')]));
    expect(m).toMatchObject({ merge: true, pr: 12 });
  });
  it('detects squash merges through the PR API and ignores plain commits', () => {
    const commits = [c('b', ['a'])];
    expect(detectMerge('o/r', 'claude.vibe', 'a', 'b', api(commits, { b: [{ number: 3, merged_at: 'now', base: { ref: 'claude.vibe' } }] }))).toMatchObject({ merge: true, pr: 3 });
    expect(detectMerge('o/r', 'claude.vibe', 'a', 'b', api(commits, { b: [{ number: 4, merged_at: 'now', base: { ref: 'main' } }] })).merge).toBe(false);
  });
  it('seeds missing state without QA and advances on plain commits', () => {
    const tips = { 'claude.vibe': 'b', 'codex.vibe': 'x', 'cerebras.vibe': 'x', 'develop.kiro.vibe': 'x', 'gemini.antigravity.vibe': 'x' };
    const seeded = plan({ event: 'schedule', state: { branches: {} }, tips, repo: 'o/r', api: api([]) });
    expect(seeded.runs).toEqual([]);
    expect(Object.keys(seeded.updates)).toHaveLength(5);
    const state = { branches: Object.fromEntries(Object.keys(tips).map(b => [b, { sha: 'x' }])) };
    state.branches['claude.vibe'] = { sha: 'a' };
    const plain = plan({ event: 'schedule', state, tips, repo: 'o/r', api: api([c('b', ['a'])]) });
    expect(plain.runs).toEqual([]);
    expect(plain.updates['claude.vibe'].sha).toBe('b');
    const merged = plan({ event: 'schedule', state, tips, repo: 'o/r', api: api([c('b', ['a', 'q'], 'Merge pull request #9 from o/s')]) });
    expect(merged.runs).toMatchObject([{ branch: 'claude.vibe', sha: 'b', pr: 9, viewport: 'iphone-15-pro' }]);
  });
  it('dispatches frozen cards at their result commit', () => {
    const p = plan({ event: 'workflow_dispatch', branch: 'kirocrew.auto.spec', state: { branches: {} }, tips: {}, repo: 'o/r', api: api([]) });
    expect(p.runs[0].sha).toBe(cards().find(x => x.branch === 'kirocrew.auto.spec').ref);
  });
  it('writes history rows the board can read', () => {
    const h = historyReport({ outcome: 'INCOMPLETE', started: true, confirmed: 0, pageErrors: 0, sha: 'abc', finishedAt: 't' });
    expect(summarizeQa(h)).toEqual({ passed: true, cosmetic: null, logic: 0, ui: 0, wins: 0 });
    expect(summarizeQa(historyReport({ outcome: 'BUILD_FAILED' })).passed).toBe(false);
  });
});

describe('iphone-15-pro device profile', () => {
  it('is opt-in and backward compatible', () => {
    expect(parseArgs(['--url', 'http://127.0.0.1:1/']).device).toBeUndefined();
    expect(parseArgs(['--url', 'http://127.0.0.1:1/', '--device', 'iphone-15-pro']).device).toBe('iphone-15-pro');
    expect(() => parseArgs(['--url', 'http://127.0.0.1:1/', '--device', 'nokia'])).toThrow();
    expect(() => parseArgs(['--url', 'http://127.0.0.1:1/', '--input', 'tap'])).toThrow();
    expect(deviceProfile('iphone-15-pro')).toMatchObject({ width: 393, height: 852, deviceScaleFactor: 3, mobile: true, input: 'tap' });
    expect(deviceProfile('iphone-15-pro', 'drag').input).toBe('drag');
  });
});
