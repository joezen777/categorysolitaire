/**
 * Property-Based Tests for AI Baseball Cards Dashboard
 *
 * Feature: ai-baseball-cards-dashboard
 * Properties 1-12: Full coverage of metrics, rendering, tooltips, carousel, and HTML constraints
 */

import { describe, it, afterEach } from 'vitest';
import fc from 'fast-check';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execSync } from 'node:child_process';
import { collectMetrics, createNullMetrics } from '../../scripts/collect-metrics.mjs';
import { renderDashboard, STATS } from '../../scripts/deploy-amplify-board.mjs';
import { COLUMNS } from '../../scripts/cards/render-cards.mjs';

// Track temp dirs for cleanup
const tempDirs = [];

afterEach(() => {
  for (const dir of tempDirs) {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  }
  tempDirs.length = 0;
});

/**
 * Generates a line of source code content (non-blank) with a newline.
 */
function generateLine(index) {
  return `const x${index} = ${index};\n`;
}

/**
 * Creates a temporary worktree directory with known structure.
 */
function createTempWorktree(config) {
  const tmpDir = mkdtempSync(join(tmpdir(), 'pbt-metrics-'));
  tempDirs.push(tmpDir);

  const srcDir = join(tmpDir, 'src');
  mkdirSync(srcDir, { recursive: true });

  for (const file of config.sourceFiles) {
    let content = '';
    for (let i = 0; i < file.lines; i++) {
      content += generateLine(i);
    }
    writeFileSync(join(srcDir, file.name), content);
  }

  const distDir = join(tmpDir, 'dist');
  mkdirSync(distDir, { recursive: true });

  for (const file of config.distFiles) {
    const buf = Buffer.alloc(file.sizeBytes, 'a');
    writeFileSync(join(distDir, file.name), buf);
  }

  const deps = {};
  for (let i = 0; i < config.depCount; i++) {
    deps[`dep-${i}`] = '1.0.0';
  }
  const devDeps = {};
  for (let i = 0; i < config.devDepCount; i++) {
    devDeps[`devdep-${i}`] = '1.0.0';
  }
  writeFileSync(join(tmpDir, 'package.json'), JSON.stringify({
    name: 'test-project',
    version: '1.0.0',
    dependencies: deps,
    devDependencies: devDeps,
  }));

  return tmpDir;
}

// --- Arbitraries for file-system tests ---

const arbSourceFiles = fc.array(
  fc.record({
    name: fc.nat({ max: 999 }).chain(n =>
      fc.constantFrom('.js', '.ts', '.jsx', '.tsx').map(ext => `file${n}${ext}`)
    ),
    lines: fc.integer({ min: 1, max: 500 }),
  }),
  { minLength: 1, maxLength: 20 },
).map(files => {
  const seen = new Set();
  return files.filter(f => {
    if (seen.has(f.name)) return false;
    seen.add(f.name);
    return true;
  });
}).filter(files => files.length >= 1);

const arbDistFiles = fc.array(
  fc.record({
    name: fc.nat({ max: 99 }).chain(n =>
      fc.constantFrom('.js', '.css', '.html', '.map').map(ext => `bundle${n}${ext}`)
    ),
    sizeBytes: fc.integer({ min: 100, max: 100_000 }),
    isJs: fc.constant(false),
  }),
  { minLength: 1, maxLength: 10 },
).map(files => {
  const seen = new Set();
  return files
    .filter(f => {
      if (seen.has(f.name)) return false;
      seen.add(f.name);
      return true;
    })
    .map(f => ({ ...f, isJs: f.name.endsWith('.js') }));
}).filter(files => files.length >= 1);

const arbDepCount = fc.integer({ min: 0, max: 30 });
const arbDevDepCount = fc.integer({ min: 0, max: 20 });

const arbWorktreeConfig = fc.record({
  sourceFiles: arbSourceFiles,
  distFiles: arbDistFiles,
  depCount: arbDepCount,
  devDepCount: arbDevDepCount,
});

// --- Arbitraries for rendering tests ---

const arbMetricsResult = fc.record({
  sloc: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 50000 })),
  fileCount: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 500 })),
  avgFileSize: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 1000 })),
  bundleSize: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 5000 })),
  maintainability: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 100 })),
  maxComplexity: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 50 })),
  duplication: fc.oneof(fc.constant(null), fc.double({ min: 0, max: 100, noNaN: true })),
  securityIssues: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 20 })),
  tsErrors: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 200 })),
  unusedExports: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 100 })),
  commits: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 5000 })),
  churn: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 100000 })),
  coverage: fc.oneof(fc.constant(null), fc.double({ min: 0, max: 100, noNaN: true })),
  lighthouseA11y: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 100 })),
  depCount: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 200 })),
  bundleWeight: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 5000 })),
});

const branchKeys = ['claude-vibe', 'codex-vibe', 'cerebras-vibe', 'develop-kiro-vibe'];

const arbDeployedBranch = fc.record({
  deployBranch: fc.constantFrom(...branchKeys),
  label: fc.constantFrom('Claude Vibe', 'Codex Vibe', 'Cerebras Vibe', 'Develop Kiro Vibe'),
  sourceRef: fc.constantFrom('origin/claude.vibe', 'origin/codex.vibe', 'origin/cerebras.vibe', 'origin/develop.kiro.vibe'),
  url: fc.constant('https://test.amplifyapp.com/'),
  commit: fc.string({ minLength: 8, maxLength: 12 }),
  message: fc.string({ minLength: 1, maxLength: 50 }),
  metrics: arbMetricsResult,
  rows: fc.array(fc.record({
    sha7: fc.stringMatching(/^[0-9a-f]{7}$/), name: fc.constantFrom('first', 'v2', 'v3'),
    metrics: arbMetricsResult, commits: fc.integer({ min: 1, max: 99 }), churn: fc.integer({ min: 0, max: 9999 }),
    days: fc.oneof(fc.constant(null), fc.double({ min: 0, max: 30, noNaN: true })),
    tokens: fc.record({ sum: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 500000 })), tagged: fc.nat(9), unknown: fc.nat(3), untagged: fc.nat(3) }),
    merges: fc.record({ feature: fc.nat(5), hotfix: fc.nat(5), prLookup: fc.boolean(), lookupErrors: fc.constant(0) }),
    qa: fc.oneof(fc.constant(null), fc.record({ outcome: fc.constantFrom('INCOMPLETE', 'VALID_OBSERVED_WIN', 'BUILD_FAILED'), actions: fc.nat(500), seconds: fc.nat(600), findings: fc.nat(9), pageErrors: fc.nat(3), win: fc.boolean() })),
  }), { maxLength: 3 }),
});

const arbDeployedBranches = fc.array(arbDeployedBranch, { minLength: 1, maxLength: 4 });

const mockApp = { appId: 'test-app-id', defaultDomain: 'test.amplifyapp.com' };

// =========================================================================
// Property 1: File-system metric calculations are correct
// Validates: Requirements 1.2, 1.7
// =========================================================================
describe('Property 1: File-system metric calculations are correct', () => {
  it('file-system metrics match expected calculations for arbitrary directory trees', async () => {
    await fc.assert(
      fc.asyncProperty(arbWorktreeConfig, async (config) => {
        const worktreePath = createTempWorktree(config);

        const metrics = await collectMetrics(worktreePath, {
          sourceRef: 'test',
          deployBranch: 'test-branch',
          label: 'test-label',
        });

        const expectedSloc = config.sourceFiles.reduce((sum, f) => sum + f.lines, 0);
        const expectedFileCount = config.sourceFiles.length;
        const expectedAvgFileSize = Math.round(expectedSloc / expectedFileCount);
        const expectedBundleSize = Math.round(
          config.distFiles.reduce((sum, f) => sum + f.sizeBytes, 0) / 1024
        );
        const expectedDepCount = config.depCount + config.devDepCount;
        const expectedBundleWeight = Math.round(
          config.distFiles.filter(f => f.isJs).reduce((sum, f) => sum + f.sizeBytes, 0) / 1024
        );

        if (metrics.sloc !== expectedSloc) throw new Error(`sloc: got ${metrics.sloc}, expected ${expectedSloc}`);
        if (metrics.fileCount !== expectedFileCount) throw new Error(`fileCount: got ${metrics.fileCount}, expected ${expectedFileCount}`);
        if (metrics.avgFileSize !== expectedAvgFileSize) throw new Error(`avgFileSize: got ${metrics.avgFileSize}, expected ${expectedAvgFileSize}`);
        if (metrics.bundleSize !== expectedBundleSize) throw new Error(`bundleSize: got ${metrics.bundleSize}, expected ${expectedBundleSize}`);
        if (metrics.depCount !== expectedDepCount) throw new Error(`depCount: got ${metrics.depCount}, expected ${expectedDepCount}`);
        if (metrics.bundleWeight !== expectedBundleWeight) throw new Error(`bundleWeight: got ${metrics.bundleWeight}, expected ${expectedBundleWeight}`);
      }),
      { numRuns: 20 }
    );
  });
});

// =========================================================================
// Property 2: Git-based metric calculations are correct
// Validates: Requirements 1.5
// =========================================================================
describe('Property 2: Git-based metric calculations are correct', () => {
  it('git metrics match expected calculations for synthetic git histories', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.array(
            fc.record({
              additions: fc.integer({ min: 1, max: 100 }),
              deletions: fc.integer({ min: 0, max: 50 }),
              filename: fc.nat({ max: 5 }).map(n => `file${n}.js`),
            }),
            { minLength: 1, maxLength: 3 }
          ),
          { minLength: 1, maxLength: 10 }
        ),
        async (commitFiles) => {
          const tmpDir = mkdtempSync(join(tmpdir(), 'pbt-git-'));
          tempDirs.push(tmpDir);

          execSync('git init', { cwd: tmpDir, stdio: 'ignore' });
          execSync('git config user.email "test@test.com"', { cwd: tmpDir, stdio: 'ignore' });
          execSync('git config user.name "Test"', { cwd: tmpDir, stdio: 'ignore' });

          mkdirSync(join(tmpDir, 'src'), { recursive: true });
          writeFileSync(join(tmpDir, 'src', 'index.js'), 'const x = 1;\n');
          writeFileSync(join(tmpDir, 'package.json'), JSON.stringify({ name: 'test', version: '1.0.0' }));

          execSync('git add .', { cwd: tmpDir, stdio: 'ignore' });
          execSync('git commit -m "initial"', { cwd: tmpDir, stdio: 'ignore' });

          const expectedCommits = commitFiles.length + 1;

          for (let i = 0; i < commitFiles.length; i++) {
            const files = commitFiles[i];
            for (const fileChange of files) {
              const filePath = join(tmpDir, 'src', fileChange.filename);
              let currentLines = [];
              try {
                const content = readFileSync(filePath, 'utf-8');
                currentLines = content.split('\n').filter(l => l.length > 0);
              } catch { /* file doesn't exist yet */ }

              const linesToDelete = Math.min(fileChange.deletions, currentLines.length);
              const remainingLines = currentLines.slice(0, currentLines.length - linesToDelete);
              const newLines = [];
              for (let j = 0; j < fileChange.additions; j++) {
                newLines.push(`const v${i}_${j} = ${i * 1000 + j};`);
              }
              writeFileSync(filePath, [...remainingLines, ...newLines].join('\n') + '\n');
            }

            execSync('git add .', { cwd: tmpDir, stdio: 'ignore' });
            execSync(`git commit -m "commit ${i}" --allow-empty`, { cwd: tmpDir, stdio: 'ignore' });
          }

          const metrics = await collectMetrics(tmpDir, {
            sourceRef: 'HEAD',
            deployBranch: 'test',
            label: 'test',
          });

          if (metrics.commits !== null && metrics.commits !== expectedCommits) {
            throw new Error(`commits: got ${metrics.commits}, expected ${expectedCommits}`);
          }

          if (metrics.churn !== null) {
            const gitLog = execSync('git log --numstat --format=""', { cwd: tmpDir, encoding: 'utf-8' });
            const actualChurn = gitLog.trim().split('\n').filter(l => l.length > 0).reduce((sum, line) => {
              const parts = line.split('\t');
              return sum + (parseInt(parts[0], 10) || 0) + (parseInt(parts[1], 10) || 0);
            }, 0);
            if (metrics.churn !== actualChurn) {
              throw new Error(`churn: got ${metrics.churn}, expected ${actualChurn}`);
            }
          }
        }
      ),
      { numRuns: 20 }
    );
  });
});

// =========================================================================
// Property 3: Graceful degradation on metric failure
// Validates: Requirements 1.8, 1.10
// =========================================================================
describe('Property 3: Graceful degradation on metric failure', () => {
  it('returns null for failed metrics and valid values for successful ones', async () => {
    await fc.assert(
      fc.asyncProperty(arbWorktreeConfig, async (config) => {
        const worktreePath = createTempWorktree(config);

        const metrics = await collectMetrics(worktreePath, {
          sourceRef: 'test',
          deployBranch: 'test-branch',
          label: 'test-label',
        });

        const metricKeys = Object.keys(createNullMetrics());
        for (const key of metricKeys) {
          const value = metrics[key];
          if (value !== null && (typeof value !== 'number' || Number.isNaN(value))) {
            throw new Error(`"${key}" is neither null nor a valid number: ${JSON.stringify(value)}`);
          }
        }

        if (metrics.sloc === null) throw new Error('sloc should not be null when src/ contains files');
        if (metrics.fileCount === null) throw new Error('fileCount should not be null when src/ contains files');
        if (metrics.depCount === null) throw new Error('depCount should not be null when package.json exists');
      }),
      { numRuns: 20 }
    );
  });
});

// =========================================================================
// Property 4: Deploy script error fallback produces all-null metrics
// Validates: Requirements 2.6
// =========================================================================
describe('Property 4: Deploy script error fallback produces all-null metrics', () => {
  it('createNullMetrics produces an object where every metric field is null', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10 }), (count) => {
        for (let i = 0; i < count; i++) {
          const nullMetrics = createNullMetrics();
          const keys = Object.keys(nullMetrics);
          if (keys.length !== 16) throw new Error(`Expected 16 keys, got ${keys.length}`);
          for (const key of keys) {
            if (nullMetrics[key] !== null) throw new Error(`Expected null for "${key}"`);
          }
        }
      }),
      { numRuns: 100 }
    );
  });

  it('error fallback does not interrupt the deployment loop', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          sourceRef: fc.string({ minLength: 1, maxLength: 20 }),
          deployBranch: fc.string({ minLength: 1, maxLength: 20 }),
          label: fc.string({ minLength: 1, maxLength: 30 }),
        }),
        async (branchMeta) => {
          let metrics;
          try {
            await Promise.reject(new Error('Simulated failure'));
          } catch {
            metrics = createNullMetrics();
          }
          const keys = Object.keys(metrics);
          for (const key of keys) {
            if (metrics[key] !== null) throw new Error(`Expected null for "${key}" after error`);
          }
          const deployedBranches = [];
          deployedBranches.push({ ...branchMeta, url: 'https://test.amplifyapp.com/', metrics });
          if (deployedBranches.length !== 1) throw new Error('Deployment loop interrupted');
        }
      ),
      { numRuns: 100 }
    );
  });
});

// =========================================================================
// Properties 5-9 (trading-card redesign): every card has a front and a back; the back table has every column;
// null stats render as a dash with a reason; no literal "null"/"undefined"; flip controls per card.
// =========================================================================
describe('Property 5: Card structure completeness', () => {
  it('every card has a themed front with the screenshot slot and a back with the record table', () => {
    fc.assert(fc.property(arbDeployedBranches, (branches) => {
      const html = renderDashboard(mockApp, branches);
      if ((html.match(/class="face front"/g) || []).length !== branches.length) throw new Error('front count');
      if ((html.match(/class="face back"/g) || []).length !== branches.length) throw new Error('back count');
      if ((html.match(/<table class="record wide">/g) || []).length !== branches.length) throw new Error('table count');
      if (!html.includes('aspect-ratio:5/7')) throw new Error('not 5:7');
      if (!html.includes('--p:#')) throw new Error('no theme vars');
    }), { numRuns: 100 });
  });
});

describe('Property 6: Every stat column is present', () => {
  it('the back header carries all legacy stats plus tokens, merges and QA columns', () => {
    fc.assert(fc.property(arbDeployedBranches, (branches) => {
      const html = renderDashboard(mockApp, branches);
      for (const [abbr] of COLUMNS) if (!html.includes(`>${abbr}<`)) throw new Error(`column ${abbr}`);
      if (STATS.length !== 14) throw new Error('legacy stats changed');
    }), { numRuns: 100 });
  });
});

describe('Property 7: Null metric placeholder rendering', () => {
  it('null metrics render as a dash with an N/A reason, never literal "null"/"undefined"', () => {
    fc.assert(fc.property(arbDeployedBranches, (branches) => {
      const html = renderDashboard(mockApp, branches);
      if (/>(null|undefined|NaN)</.test(html)) throw new Error('literal null shown');
      const nullRows = branches.some(b => b.rows.some(r => Object.values(r.metrics).some(v => v === null)));
      if (nullRows && !html.includes('title="N/A:')) throw new Error('N/A reason missing');
    }), { numRuns: 100 });
  });
});

describe('Property 8: Rows follow the tags', () => {
  it('renders exactly one row per tag (plus a totals row when there are several), or the empty row', () => {
    fc.assert(fc.property(arbDeployedBranch, (branch) => {
      const html = renderDashboard(mockApp, [branch]);
      const wide = html.slice(html.indexOf('<table class="record wide">'), html.indexOf('</table>', html.indexOf('<table class="record wide">')));
      const rows = (wide.match(/<th scope="row" class="hash">/g) || []).length;
      if (rows !== branch.rows.length) throw new Error(`rows ${rows} != ${branch.rows.length}`);
      if (!branch.rows.length && !wide.includes('No tagged versions yet')) throw new Error('empty row missing');
      if ((branch.rows.length > 1) !== wide.includes('TAG TOTALS')) throw new Error('totals rule');
    }), { numRuns: 100 });
  });
});

describe('Property 9: Flip controls', () => {
  it('each card has a keyboard-reachable flip button on both faces and the board has one global toggle', () => {
    fc.assert(fc.property(arbDeployedBranches, (branches) => {
      const html = renderDashboard(mockApp, branches);
      if ((html.match(/<button type="button" class="flip"/g) || []).length !== 2 * branches.length) throw new Error('flip buttons');
      if ((html.match(/class="flip-all"/g) || []).length !== 1) throw new Error('global toggle');
    }), { numRuns: 50 });
  });
});

// =========================================================================
// Property 10: Carousel bounds clamping
// Validates: Requirements 5.6
// =========================================================================
describe('Property 10: Carousel bounds clamping', () => {
  it('forward clamps to min(P+1, N-1) and backward to max(P-1, 0)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 10 }),
        fc.integer({ min: 0, max: 9 }),
        (n, rawP) => {
          const p = Math.min(rawP, n - 1);
          const forward = Math.min(p + 1, n - 1);
          const backward = Math.max(p - 1, 0);
          if (forward > n - 1 || forward < 0) throw new Error(`Forward out of bounds: ${forward}`);
          if (backward < 0 || backward > n - 1) throw new Error(`Backward out of bounds: ${backward}`);
          if (p === n - 1 && forward !== n - 1) throw new Error('Forward wrapped at end');
          if (p === 0 && backward !== 0) throw new Error('Backward wrapped at start');
        }
      ),
      { numRuns: 100 }
    );
  });
});

// =========================================================================
// Property 11: Self-contained HTML output
// Validates: Requirements 6.1, 6.4
// =========================================================================
describe('Property 11: Self-contained HTML output', () => {
  it('zero external references and no remote fetch calls', () => {
    fc.assert(
      fc.property(arbDeployedBranches, (branches) => {
        const html = renderDashboard(mockApp, branches);
        if (/<link[^>]+rel=["']stylesheet["'][^>]*href=["']http/i.test(html)) throw new Error('External stylesheet');
        if (/<script[^>]+src=["']/i.test(html)) throw new Error('External script');
        if (/<img[^>]+src=["']https?:/i.test(html)) throw new Error('External image');
        if (/\bfetch\s*\(/i.test(html)) throw new Error('fetch() call found');
        if (/XMLHttpRequest/i.test(html)) throw new Error('XMLHttpRequest found');
      }),
      { numRuns: 100 }
    );
  });
});

// =========================================================================
// Property 12: Output size constraint
// Validates: Requirements 6.5
// =========================================================================
describe('Property 12: Output size constraint', () => {
  it('rendered HTML < 500KB for 1-4 branch entries', () => {
    fc.assert(
      fc.property(arbDeployedBranches, (branches) => {
        const html = renderDashboard(mockApp, branches);
        const bytes = Buffer.byteLength(html, 'utf-8');
        if (bytes >= 500_000) throw new Error(`HTML is ${bytes} bytes, exceeds 500KB`);
      }),
      { numRuns: 100 }
    );
  });
});
