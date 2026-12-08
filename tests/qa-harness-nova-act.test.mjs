// Consistency checks for the Nova Act QA harness variant (qa-harness-nova-act/). The runner lives in the
// kirazygamecreator repo (scripts/nova-qa/run.py) and refuses an inconsistent harness at run time; this test
// catches the same problems at review time, without AWS or a browser.
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = join(import.meta.dirname, '..', 'qa-harness-nova-act');
const readJson = rel => JSON.parse(readFileSync(join(DIR, rel), 'utf8'));
const prompt = rel => readFileSync(join(DIR, rel), 'utf8').split(/\s+/).filter(Boolean).join(' ');
const placeholders = text => [...text.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/g)].map(m => m[1]);
const manifest = readJson('harness.json');

describe('qa-harness-nova-act manifest', () => {
  it('declares the variant, format and a semver harness version', () => {
    expect(manifest.variant).toBe('nova-act');
    expect(manifest.format_version).toBe(1);
    expect(manifest.harness_version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('points only at files that exist inside the folder', () => {
    const paths = [...Object.values(manifest.prompts), ...Object.values(manifest.schemas), manifest.report.schema];
    for (const p of paths) {
      expect(p.startsWith('/') || p.includes('..'), p).toBe(false);
      expect(existsSync(join(DIR, p)), p).toBe(true);
    }
    expect(Object.keys(manifest.prompts).sort()).toEqual(['move', 'orient', 'rules']);
    expect(Object.keys(manifest.schemas).sort()).toEqual(['move', 'orient']);
  });

  it('uses the iPhone 15 Pro device and positive budgets', () => {
    expect(manifest.device).toMatchObject({ width: 393, height: 852, scale: 3, mobile: true, touch: true });
    expect(manifest.device.user_agent).toContain('iPhone');
    for (const [k, v] of Object.entries(manifest.budgets)) expect(Number.isInteger(v) && v > 0, k).toBe(true);
    expect(manifest.budgets.timeout_s).toBeGreaterThanOrEqual(60);
    expect(manifest.budgets.timeout_s).toBeLessThanOrEqual(3600);
  });

  it('has evidence regexes that compile and read a score', () => {
    const { win_text_regex, score_regex, category_points } = manifest.evidence;
    expect(new RegExp(win_text_regex, 'i').test('Game Over - You Win!')).toBe(true);
    expect('Score: 300'.match(new RegExp(score_regex, 'i'))?.[1]).toBe('300');
    expect(category_points).toBeGreaterThan(0);
  });

  it('keeps the 7 metrics columns the pipeline results table uses', () => {
    expect(manifest.report.metrics_columns).toHaveLength(7);
  });
});

describe('qa-harness-nova-act prompts', () => {
  it('rules have no placeholders', () => {
    expect(placeholders(prompt(manifest.prompts.rules))).toEqual([]);
  });

  it('orient uses exactly {{rules}}; move uses exactly {{rules}} and {{recent_moves}}', () => {
    expect([...new Set(placeholders(prompt(manifest.prompts.orient)))].sort()).toEqual(['rules']);
    expect([...new Set(placeholders(prompt(manifest.prompts.move)))].sort()).toEqual(['recent_moves', 'rules']);
  });

  it('move prompt asks for every field the move schema requires', () => {
    const text = prompt(manifest.prompts.move);
    for (const field of readJson(manifest.schemas.move).required) expect(text, field).toContain(field);
  });
});

describe('qa-harness-nova-act schemas', () => {
  it('act schemas require only declared properties', () => {
    for (const rel of Object.values(manifest.schemas)) {
      const s = readJson(rel);
      expect(s.type).toBe('object');
      for (const r of s.required) expect(Object.keys(s.properties), `${rel}: ${r}`).toContain(r);
    }
  });

  it('report schema requires the harness block and the honest-outcome fields', () => {
    const s = readJson(manifest.report.schema);
    for (const k of ['harness', 'outcome', 'findings', 'acts', 'runtime_errors', 'estimated_cost_usd']) {
      expect(s.required).toContain(k);
    }
    expect(s.properties.harness.required).toEqual(
      expect.arrayContaining(['variant', 'format_version', 'harness_version', 'commit']));
    expect(s.properties.outcome.enum).toEqual(expect.arrayContaining(['WIN', 'INCOMPLETE', 'BLOCKED', 'BUILD_FAILED']));
  });
});
