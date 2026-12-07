#!/usr/bin/env node
// One-time stats for a frozen card (a commit CI no longer rebuilds). Prints MetricsResult JSON.
// Usage: node scripts/measure-frozen-card.mjs --ref <sha> [--app-dir app] [--base <sha>] [--coverage]
//   --app-dir   directory holding package.json/src (default: repo root of the ref)
//   --base      limit commit/churn counts to base..ref
//   --coverage  run the branch's own vitest suite with v8 coverage (json-summary) first
// The result is meant to be pasted into a results.json `metrics`/`postHocMetrics` block with a note.
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { collectMetrics } from './collect-metrics.mjs';

const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const ref = opt('--ref');
const appDir = opt('--app-dir');
const base = opt('--base');
const coverage = args.includes('--coverage');
if (!ref) { console.error('--ref is required'); process.exit(2); }

const rootDir = resolve(dirname(new URL(import.meta.url).pathname), '..');
const sh = (cmd, cmdArgs, cwd, allowFail = false) => {
  const r = spawnSync(cmd, cmdArgs, { cwd, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
  if (r.status !== 0 && !allowFail) throw new Error(`${cmd} ${cmdArgs.join(' ')} failed:\n${r.stderr || r.stdout}`);
  return r;
};

const worktree = join(rootDir, '.amplify-worktrees', `measure-${ref.slice(0, 12)}`);
rmSync(worktree, { recursive: true, force: true });
sh('git', ['worktree', 'add', '--detach', worktree, ref], rootDir);
try {
  const app = appDir ? join(worktree, appDir) : worktree;
  sh('npm', ['ci', '--no-audit', '--no-fund'], app);
  if (sh('npm', ['run', 'build'], app, true).status !== 0) console.error('[measure] build failed; dist metrics may be null');
  if (coverage) {
    const vitestPkg = join(app, 'node_modules', 'vitest', 'package.json');
    if (!existsSync(vitestPkg)) {
      console.error('[measure] no vitest installed; coverage stays null');
    } else {
      const version = JSON.parse(readFileSync(vitestPkg, 'utf8')).version;
      sh('npm', ['i', '--no-save', '--no-audit', '--no-fund', `@vitest/coverage-v8@${version}`], app);
      const run = sh('npx', ['vitest', 'run', '--coverage.enabled', '--coverage.provider=v8',
        '--coverage.reporter=json-summary', '--coverage.reportsDirectory=coverage', '--coverage.include=src/**'], app, true);
      console.error(`[measure] vitest exit ${run.status}: ${(run.stdout.match(/Tests\s+.*$/m) || ['no summary'])[0]}`);
    }
  }
  const metrics = await collectMetrics(worktree, { label: ref.slice(0, 7), buildDir: appDir, processBase: base });
  console.log(JSON.stringify(metrics));
} finally {
  sh('git', ['worktree', 'remove', '--force', worktree], rootDir, true);
}
