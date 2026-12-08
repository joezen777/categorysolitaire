#!/usr/bin/env node
import { existsSync, mkdirSync, rmSync, writeFileSync, readFileSync, cpSync, appendFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { collectMetrics, createNullMetrics } from './collect-metrics.mjs';
import { renderBoard, renderProcessStats, esc, STATS } from './cards/render-cards.mjs';
import { buildCardRows } from './cards/build-card-data.mjs';
import { summarizeTokens, TOKEN_PARSER_VERSION } from './lib/commit-tokens.mjs';
import { formatCoverage } from './cards/check-token-coverage.mjs';
import { readState, writeState, decideCard } from './cards/card-state.mjs';

import { loadApps, loadSite } from './lib/app-config.mjs';

// Every card comes from config/app-branches.json (scripts/lib/app-config.mjs). Frozen apps are pinned to
// frozenRef: their sites stay live and on the board, but CI never builds or deploys them again.
const site = loadSite();
const config = {
  appName: process.env.AMPLIFY_APP_NAME || 'categorysolitaire-vibe-board',
  customDomain: process.env.AMPLIFY_CUSTOM_DOMAIN || site.domain,
  subdomainPrefix: process.env.AMPLIFY_SUBDOMAIN_PREFIX || site.prefix,
  dashboardBranch: 'dashboard',
  region: process.env.AWS_REGION,
  branches: loadApps().map(app => ({ ...app, buildDir: app.appDir === '.' ? undefined : app.appDir })),
};

const rootDir = resolve(dirname(new URL(import.meta.url).pathname), '..');
const worktreeDir = join(rootDir, '.amplify-worktrees');
const artifactDir = join(rootDir, '.amplify-artifacts');
const binDir = join(rootDir, 'node_modules', '.bin');
const scriptPath = process.argv[1] ? resolve(process.argv[1]) : '';
const scriptArgs = process.argv.slice(2);
const skipAws = scriptArgs.includes('--skip-aws');
const skipBuild = scriptArgs.includes('--skip-build');
const captureScreenshots = scriptArgs.includes('--capture-screenshots');
// One-time migration: record apps without state as already deployed at their current tip (no build, no deploy).
const seedState = scriptArgs.includes('--seed-state');
// Standard card screenshots: committed under screenshots/cards/<deployBranch>/{phone,desktop}.png.
// A deploy run may capture fresh ones into the (gitignored) .amplify-screenshots/, which win.
const committedShotsDir = join(rootDir, 'screenshots', 'cards');
const freshShotsDir = join(rootDir, '.amplify-screenshots');
const SHOT_VIEWS = ['phone', 'desktop'];

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd || rootDir,
    env: {
      ...process.env,
      PATH: existsSync(binDir) ? `${binDir}:${process.env.PATH}` : process.env.PATH,
    },
    encoding: 'utf8',
    stdio: options.capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
  });

  if (result.status !== 0) {
    const detail = options.capture ? `\n${result.stderr || result.stdout}` : '';
    throw new Error(`Command failed: ${command} ${args.join(' ')}${detail}`);
  }

  return options.capture ? result.stdout.trim() : '';
}

function aws(args, options = {}) {
  const fullArgs = [
    'amplify',
    ...args,
    '--region',
    config.region,
    '--output',
    'json',
    '--no-cli-pager',
  ];
  return run('aws', fullArgs, { ...options, capture: true });
}

function awsJson(args) {
  return JSON.parse(aws(args));
}

function getGitOutput(args) {
  return run('git', args, { capture: true });
}

function getBranchMeta(sourceRef) {
  return {
    commit: getGitOutput(['rev-parse', '--short=12', sourceRef]),
    message: getGitOutput(['log', '-1', '--format=%s', sourceRef]),
  };
}

/** Live URL of a card's site on the custom domain. */
function cardUrl(branch) {
  return branch.experiment?.liveUrl || `https://${branch.deployBranch}-${config.subdomainPrefix}.${config.customDomain}/`;
}

/** Every card that has a site to screenshot: [{ deployBranch, label, url }]. */
export function listCardTargets() {
  return config.branches
    .filter(branch => !(branch.experiment && branch.experiment.deployable === false))
    .map(branch => ({ deployBranch: branch.deployBranch, label: branch.label, url: cardUrl(branch) }));
}

/**
 * Process stats from git for base..sourceRef: commit count, token estimates summed by scripts/lib/commit-tokens.mjs
 * (every supported convention; author estimates), [kind:x] counts and first/last commit times. Null if git cannot answer.
 * Lines are `time|subject` from `git log --no-merges`.
 */
export function parseProcessLog(lines) {
  const commits = lines.filter(Boolean).map((line, i) => {
    const [time, ...rest] = line.split('|');
    const subject = rest.join('|');
    const kind = subject.match(/\[kind:([\w-]+)\]/) || subject.match(/^[AVS]: (\w+):/);
    return { sha: `line${i}`, time, subject, parents: ['p'], kind: kind ? kind[1] : null };
  });
  const t = summarizeTokens(commits);
  const kinds = {};
  for (const c of commits) if (c.kind) kinds[c.kind] = (kinds[c.kind] || 0) + 1;
  const times = commits.map(c => Date.parse(c.time)).filter(Number.isFinite).sort((a, b) => a - b);
  return {
    commits: commits.length,
    taggedCommits: t.counted,
    missingTokens: t.missing,
    tokenSources: t.sources,
    tokensEst: t.sum,
    kinds,
    first: times.length ? new Date(times[0]).toISOString() : null,
    last: times.length ? new Date(times[times.length - 1]).toISOString() : null,
  };
}

function collectProcessStats(branch) {
  try {
    const base = branch.experiment?.preparedSha
      || getGitOutput(['merge-base', branch.sourceRef, 'origin/main']);
    const lines = getGitOutput(['log', '--no-merges', '--format=%aI|%s', `${base}..${branch.sourceRef}`]).split('\n');
    const stats = parseProcessLog(lines);
    stats.base = base.slice(0, 7);
    stats.baseTime = getGitOutput(['log', '-1', '--format=%aI', base]);
    return stats;
  } catch (error) {
    console.warn(`[deploy] Process stats unavailable for ${branch.label}: ${error.message.split('\n')[0]}`);
    return null;
  }
}

/** Screenshot paths for a card, relative to the dashboard root; warns loudly when missing. */
function resolveCardShots(deployBranch, dashboardDir) {
  const shots = {};
  for (const view of SHOT_VIEWS) {
    const source = [freshShotsDir, committedShotsDir].map(dir => join(dir, deployBranch, `${view}.png`)).find(existsSync);
    if (!source) continue;
    const relative = `screenshots/cards/${deployBranch}/${view}.png`;
    if (dashboardDir) {
      mkdirSync(join(dashboardDir, 'screenshots', 'cards', deployBranch), { recursive: true });
      cpSync(source, join(dashboardDir, relative));
    }
    shots[view] = relative;
  }
  return shots;
}

function ensureCleanWorkingTree() {
  const dirty = getGitOutput(['status', '--porcelain']);
  if (dirty) {
    throw new Error(`Working tree has uncommitted changes. Commit or stash them before deploying.\n${dirty}`);
  }
}

function ensureDir(path) {
  mkdirSync(path, { recursive: true });
}

function cleanDir(path) {
  rmSync(path, { force: true, recursive: true });
  ensureDir(path);
}

function zipDirectory(sourceDir, zipPath) {
  rmSync(zipPath, { force: true });
  run('zip', ['-qr', zipPath, '.'], { cwd: sourceDir });
}

async function uploadFile(url, filePath) {
  run(
    'curl',
    [
      '--fail',
      '--silent',
      '--show-error',
      '--request',
      'PUT',
      '--header',
      'content-type: application/zip',
      '--upload-file',
      filePath,
      url,
    ],
    { capture: true },
  );
}

function delay(ms) {
  return new Promise((resolveDelay) => {
    setTimeout(resolveDelay, ms);
  });
}

function findExistingApp() {
  const apps = awsJson(['list-apps']).apps || [];
  return apps.find((app) => app.name === config.appName);
}

function createApp() {
  const customRules = JSON.stringify([{ source: '/<*>', target: '/index.html', status: '404-200' }]);
  return awsJson([
    'create-app',
    '--name',
    config.appName,
    '--description',
    'Manual Amplify board for Category Solitaire branch variants.',
    '--platform',
    'WEB',
    '--custom-rules',
    customRules,
    '--tags',
    'Project=categorysolitaire,ManagedBy=scripts/deploy-amplify-board.mjs',
  ]).app;
}

function ensureApp() {
  const existing = findExistingApp();
  if (existing) {
    console.log(`Using existing Amplify app ${existing.appId} (${existing.defaultDomain})`);
    return existing;
  }

  const created = createApp();
  console.log(`Created Amplify app ${created.appId} (${created.defaultDomain})`);
  return created;
}

function branchExists(appId, branchName) {
  const result = spawnSync(
    'aws',
    [
      'amplify',
      'get-branch',
      '--app-id',
      appId,
      '--branch-name',
      branchName,
      '--region',
      config.region,
      '--output',
      'json',
      '--no-cli-pager',
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
  return result.status === 0;
}

function ensureBranch(appId, branchName, displayName = branchName, stage = 'EXPERIMENTAL') {
  if (branchExists(appId, branchName)) {
    console.log(`Using existing branch ${branchName}`);
    return;
  }

  aws([
    'create-branch',
    '--app-id',
    appId,
    '--branch-name',
    branchName,
    '--display-name',
    displayName,
    '--stage',
    stage,
    '--framework',
    'React',
    '--no-enable-auto-build',
    '--ttl',
    '60',
  ]);
  console.log(`Created branch ${branchName}`);
}

export function mergeDomainSettings(existing, desired) {
  const settings = new Map(existing.map(setting => [setting.prefix, setting]));
  for (const setting of desired) settings.set(setting.prefix, setting);
  return [...settings.values()];
}

function ensureDomainAssociation(appId, deployedBranches) {
  // Build sub-domain settings: root → dashboard, each branch → its prefix
  const subDomainSettings = [
    { prefix: config.subdomainPrefix, branchName: config.dashboardBranch },
    ...deployedBranches.map(b => ({ prefix: `${b.deployBranch}-${config.subdomainPrefix}`, branchName: b.deployBranch })),
  ];

  // Preserve mappings owned by other sites on this shared domain.
  const associations = awsJson(['list-domain-associations', '--app-id', appId]).domainAssociations || [];
  const existing = associations.find(association => association.domainName === config.customDomain);
  const previous = (existing?.subDomains || []).map(domain => domain.subDomainSetting);
  const subDomainArg = JSON.stringify(mergeDomainSettings(previous, subDomainSettings));

  // Try update first (domain already associated), fall back to create
  const updateResult = spawnSync(
    'aws',
    [
      'amplify', 'update-domain-association',
      '--app-id', appId,
      '--domain-name', config.customDomain,
      '--sub-domain-settings', subDomainArg,
      '--region', config.region,
      '--output', 'json',
      '--no-cli-pager',
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );

  if (updateResult.status === 0) {
    console.log(`Updated domain association: ${config.customDomain}`);
    return;
  }

  // If update failed (domain not yet associated), create it
  const createResult = spawnSync(
    'aws',
    [
      'amplify', 'create-domain-association',
      '--app-id', appId,
      '--domain-name', config.customDomain,
      '--sub-domain-settings', subDomainArg,
      '--region', config.region,
      '--output', 'json',
      '--no-cli-pager',
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );

  if (createResult.status === 0) {
    console.log(`Created domain association: ${config.customDomain}`);
  } else {
    console.warn(`Domain association failed: ${createResult.stderr || createResult.stdout}`);
    console.warn('Branch subdomains may not be accessible on the custom domain.');
  }
}

function waitForJob(appId, branchName, jobId) {
  const terminal = new Set(['SUCCEED', 'FAILED', 'CANCELLED']);
  for (;;) {
    const job = awsJson(['get-job', '--app-id', appId, '--branch-name', branchName, '--job-id', jobId]).job.summary;
    const status = job.status;
    console.log(`  ${branchName} job ${jobId}: ${status}`);
    if (terminal.has(status)) {
      if (status !== 'SUCCEED') {
        throw new Error(`${branchName} deployment ended with ${status}`);
      }
      return;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000);
  }
}

function settlePreviousJobs(appId, branchName) {
  const jobs = awsJson(['list-jobs', '--app-id', appId, '--branch-name', branchName]).jobSummaries || [];
  const cancellable = new Set(['CREATED', 'PENDING']);
  const waitable = new Set(['PROVISIONING', 'RUNNING']);

  for (const job of jobs) {
    if (cancellable.has(job.status)) {
      console.log(`  stopping stale ${branchName} job ${job.jobId}: ${job.status}`);
      awsJson(['stop-job', '--app-id', appId, '--branch-name', branchName, '--job-id', job.jobId]);
    } else if (waitable.has(job.status)) {
      console.log(`  waiting for active ${branchName} job ${job.jobId}: ${job.status}`);
      waitForJob(appId, branchName, job.jobId);
    }
  }
}

async function deployZip(appId, branchName, zipPath) {
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      settlePreviousJobs(appId, branchName);
      const deployment = awsJson(['create-deployment', '--app-id', appId, '--branch-name', branchName]);
      console.log(`Uploading ${branchName} artifact${attempt > 1 ? ` (attempt ${attempt})` : ''}`);
      await uploadFile(deployment.zipUploadUrl, zipPath);
      const job = awsJson([
        'start-deployment',
        '--app-id',
        appId,
        '--branch-name',
        branchName,
        '--job-id',
        deployment.jobId,
      ]).jobSummary;
      waitForJob(appId, branchName, job.jobId);
      return;
    } catch (error) {
      if (attempt === maxAttempts) {
        throw error;
      }
      console.warn(`  ${branchName} upload/deploy attempt ${attempt} failed: ${error.message}`);
      await delay(3000 * attempt);
    }
  }
}

function addWorktree(sourceRef, name) {
  const path = join(worktreeDir, name);
  rmSync(path, { force: true, recursive: true });
  run('git', ['worktree', 'add', '--detach', path, sourceRef]);
  return path;
}

function removeWorktree(path) {
  run('git', ['worktree', 'remove', '--force', path]);
}

function runBranchBuild(worktree, measured = false) {
  if (measured) {
    run('npm', ['ci', '--no-audit', '--no-fund'], { cwd: worktree });
    run('npm', ['run', 'build'], { cwd: worktree });
    return;
  }
  try {
    run('npm', ['run', 'build'], { cwd: worktree });
  } catch (error) {
    console.warn(`Build failed with shared dependencies: ${error.message}`);
    console.warn('Installing branch-local dependencies and retrying build.');
    run('npm', ['install', '--no-audit', '--no-fund'], { cwd: worktree });
    try {
      run('npm', ['run', 'build'], { cwd: worktree });
    } catch (checkedBuildError) {
      console.warn(`Checked build failed: ${checkedBuildError.message}`);
      console.warn('Attempting Vite bundle directly without TypeScript checking.');
      run('npm', ['exec', 'vite', '--', 'build'], { cwd: worktree });
    }
  }
}

function buildBranch(branch) {
  const worktree = addWorktree(branch.sourceRef, branch.deployBranch);
  console.log(`Building ${branch.sourceRef}`);
  const buildRoot = branch.buildDir ? join(worktree, branch.buildDir) : worktree;
  if (!existsSync(join(buildRoot, 'package.json'))) {
    removeWorktree(worktree);
    throw new Error(`${branch.sourceRef} has no ${branch.buildDir || '.'}/package.json to build`);
  }
  runBranchBuild(buildRoot, Boolean(branch.experiment));
  const distDir = join(buildRoot, 'dist');
  if (!existsSync(join(distDir, 'index.html'))) {
    removeWorktree(worktree);
    throw new Error(`${branch.sourceRef} did not produce dist/index.html`);
  }
  const zipPath = join(artifactDir, `${branch.deployBranch}.zip`);
  zipDirectory(distDir, zipPath);
  return { zipPath, worktreePath: worktree };
}

const htmlEscape = esc;

// ---------------------------------------------------------------------------
// Cards: rendering lives in scripts/cards/render-cards.mjs; per-tag rows in scripts/cards/build-card-data.mjs;
// incremental decisions in scripts/cards/card-state.mjs (state committed at state/cards-state.json).
// ---------------------------------------------------------------------------

const appsByDeployBranch = new Map(config.branches.map(app => [app.deployBranch, app]));

/** Board HTML. Cards are config apps plus {commit, process, rows, shots}; unknown fields fall back to config. */
function renderDashboard(app, cards, options = {}) {
  return renderBoard(cards.map(card => {
    const merged = { ...(appsByDeployBranch.get(card.deployBranch) || {}), ...card };
    if (card.experiment) merged.deployable = card.experiment.deployable !== false;
    return merged;
  }), options);
}

export { renderDashboard, renderProcessStats, htmlEscape, config, STATS };

const statePath = join(rootDir, 'state', 'cards-state.json');
const git = args => getGitOutput(args);
const gitRaw = args => spawnSync('git', args, { cwd: rootDir, encoding: 'utf8', maxBuffer: 64 << 20 }).stdout || '';

/** GitHub PRs associated with a commit (squash/rebase merge detection). Throws when gh is unavailable. */
function lookupPulls(sha) {
  const out = spawnSync('gh', ['api', `repos/${site.repo}/commits/${sha}/pulls`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (out.status !== 0) throw new Error((out.stderr || 'gh api failed').split('\n')[0]);
  return JSON.parse(out.stdout || '[]');
}

/** Legacy board stats at one commit: build it in a temp worktree (honouring appDir) and run the collector. */
async function measureCommit(app, sha) {
  const name = `tag-${app.deployBranch}-${sha.slice(0, 7)}`;
  const worktree = addWorktree(sha, name);
  const buildRoot = app.appDir && app.appDir !== '.' ? join(worktree, app.appDir) : worktree;
  const naReasons = {};
  let buildOk = false;
  try {
    if (!existsSync(join(buildRoot, 'package.json'))) throw new Error(`no ${app.appDir}/package.json at ${sha.slice(0, 7)}`);
    try {
      run('npm', [existsSync(join(buildRoot, 'package-lock.json')) ? 'ci' : 'install', '--no-audit', '--no-fund'], { cwd: buildRoot });
    } catch {
      run('npm', ['install', '--no-audit', '--no-fund'], { cwd: buildRoot });
    }
    try {
      runBranchBuild(buildRoot);
      buildOk = existsSync(join(buildRoot, 'dist', 'index.html'));
    } catch (error) {
      console.warn(`[cards] ${app.label} ${sha.slice(0, 7)}: build failed: ${error.message.split('\n')[0]}`);
    }
    const metrics = await Promise.race([
      collectMetrics(worktree, { label: `${app.label} ${sha.slice(0, 7)}`, buildDir: app.appDir === '.' ? undefined : app.appDir }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('metrics timed out (120s)')), 125_000)),
    ]);
    for (const [key, value] of Object.entries(metrics)) {
      if (value !== null) continue;
      naReasons[key] = !buildOk && ['bundleSize', 'bundleWeight', 'lighthouseA11y'].includes(key)
        ? 'the tagged commit did not build'
        : key === 'tsErrors' ? 'no TypeScript compiler run possible at this commit (JavaScript project or no tsconfig)'
          : key === 'coverage' ? 'tests exist but no coverage report was produced'
            : 'the collector could not measure this at the tagged commit';
    }
    return { metrics, naReasons, marked: [], source: `legacy collector at ${sha.slice(0, 7)} (${buildOk ? 'built' : 'build failed'}, ${new Date().toISOString().slice(0, 10)})` };
  } catch (error) {
    console.warn(`[cards] ${app.label} ${sha.slice(0, 7)}: metrics unavailable: ${error.message.split('\n')[0]}`);
    const metrics = createNullMetrics();
    for (const key of Object.keys(metrics)) naReasons[key] = `not measurable: ${error.message.split('\n')[0]}`;
    return { metrics, naReasons, marked: [], source: 'legacy collector (failed)' };
  } finally {
    try { removeWorktree(worktree); } catch { /* already gone */ }
  }
}

function buildDashboard(app, cards) {
  const dashboardDir = join(artifactDir, 'dashboard');
  cleanDir(dashboardDir);
  const evidenceAssets = join(rootDir, 'experiments', 'claude-cli-20261014', 'screenshots');
  if (existsSync(evidenceAssets)) cpSync(evidenceAssets, join(dashboardDir, 'screenshots'), { recursive: true });
  const missing = [];
  for (const card of cards) {
    card.shots = resolveCardShots(card.deployBranch, dashboardDir);
    const absent = SHOT_VIEWS.filter(view => !card.shots[view]);
    if (absent.length) missing.push(`${card.label} (${absent.join(', ')})`);
  }
  if (missing.length) {
    // Loud but non-fatal: a missing screenshot must never block a deploy.
    console.warn('\n' + '!'.repeat(72));
    console.warn(`::warning title=Card screenshots missing::${missing.length} card(s) have no standard screenshot: ${missing.join('; ')}. Run node scripts/capture-screenshots.mjs and commit screenshots/cards/.`);
    console.warn('!'.repeat(72) + '\n');
  }
  writeFileSync(join(dashboardDir, 'index.html'), renderDashboard(app, cards));
  const zipPath = join(artifactDir, 'dashboard.zip');
  zipDirectory(dashboardDir, zipPath);
  return zipPath;
}

async function main() {
  // A real deploy must come from committed code; a local --skip-aws preview may run on a dirty tree.
  if (!skipAws) ensureCleanWorkingTree();
  ensureDir(worktreeDir);
  cleanDir(artifactDir);
  const state = readState(statePath);
  const now = new Date().toISOString();

  if (skipAws) console.log('Skipping AWS deployment because --skip-aws was provided.');
  const app = skipAws ? { appId: 'local-preview', defaultDomain: 'local-preview.amplifyapp.com' } : ensureApp();

  const cards = [];
  const rebuilt = [];
  for (const branch of config.branches) {
    let tip;
    try {
      tip = getGitOutput(['rev-parse', branch.sourceRef]);
    } catch (error) {
      if (!branch.frozen) throw error;
      console.warn(`[deploy] ${branch.label}: ref ${branch.sourceRef.slice(0, 7)} not found; using frozen metadata`);
      tip = branch.sourceRef;
    }
    const recorded = state.apps[branch.branch];
    let { decision, reason } = decideCard(branch, tip, recorded, (from, to) => git(['diff', '--name-only', from, to]).split('\n').filter(Boolean));
    if (decision === 'rebuild' && !recorded && seedState) { decision = 'seeded'; reason = 'first run of the incremental board: the live site already serves this code'; }
    if (decision === 'rebuild' && skipBuild) { decision = 'rebuild-skipped'; reason += ' (--skip-build)'; }
    console.log(`[cards] ${branch.label}: ${decision} — ${reason}`);

    const cachedProcess = recorded?.processTip === tip && recorded?.tokenParser === TOKEN_PARSER_VERSION ? recorded.process : undefined;
    const process = cachedProcess !== undefined ? cachedProcess : collectProcessStats(branch);
    let deployedSha = recorded?.deployedSha || null;
    let deployedAt = recorded?.deployedAt || null;
    if (decision === 'rebuild') {
      const { zipPath, worktreePath } = buildBranch(branch);
      removeWorktree(worktreePath);
      if (!skipAws) {
        ensureBranch(app.appId, branch.deployBranch, branch.deployBranch);
        await deployZip(app.appId, branch.deployBranch, zipPath);
        deployedSha = tip; deployedAt = now;
      }
      rebuilt.push(branch.deployBranch);
    } else if (decision === 'seeded') {
      deployedSha = tip; deployedAt = recorded?.deployedAt || null;
    }
    state.apps[branch.branch] = {
      tip, processTip: tip, tokenParser: TOKEN_PARSER_VERSION, process, deployedSha, deployedAt, decision, reason, checkedAt: now,
    };
    cards.push({ ...branch, commit: tip.slice(0, 12), url: branch.deployable ? cardUrl(branch) : null, process });
  }

  for (const card of cards) {
    card.rows = await buildCardRows(card, {
      git: gitRaw, lookupPulls, measure: measureCommit, cache: state.tags, root: rootDir, offline: skipBuild,
      log: message => console.log(message),
    });
    console.log(`[cards] ${card.label}: ${card.rows.length} tag row(s): ${card.rows.map(r => `${r.sha7} ${r.name}`).join(', ') || 'none'}`);
  }

  // Token coverage: a visible warning (never a failure) for every row whose commits lack a token record.
  const coverage = formatCoverage(cards.map(card => ({ label: card.label, branch: card.branch, rows: card.rows })));
  console.log(`\n${coverage.text}`);
  for (const w of coverage.warnings) console.warn(`::warning title=Token coverage::${w}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${coverage.markdown}\n`);

  if (captureScreenshots && rebuilt.length) {
    // Only cards whose site was just rebuilt get fresh phone/desktop captures (committed with the state).
    const capture = spawnSync('node', [join(rootDir, 'scripts', 'capture-screenshots.mjs'), '--only', rebuilt.join(',')],
      { cwd: rootDir, stdio: 'inherit', timeout: 10 * 60_000 });
    if (capture.status !== 0) console.warn(`::warning title=Screenshot capture::capture-screenshots exited ${capture.status ?? capture.signal}; using committed screenshots`);
  }

  const dashboardUrl = `https://${config.subdomainPrefix}.${config.customDomain}/`;
  const dashboardZip = buildDashboard(app, cards);
  if (!skipAws) {
    ensureBranch(app.appId, config.dashboardBranch, config.dashboardBranch, 'PRODUCTION');
    await deployZip(app.appId, config.dashboardBranch, dashboardZip);
    // Frozen cards are left out of the desired list; mergeDomainSettings keeps their existing mapping.
    ensureDomainAssociation(app.appId, cards.filter(card => card.url && !card.frozen));
  }
  if (!skipBuild || seedState) {
    state.updatedAt = now;
    writeState(statePath, state);
    console.log(`[cards] wrote ${statePath.replace(`${rootDir}/`, '')} (rebuilt: ${rebuilt.join(', ') || 'none'})`);
  }

  console.log('\nDeployment board');
  console.log(`Dashboard: ${dashboardUrl}`);
  for (const card of cards) console.log(`${card.label}: ${card.url || 'not deployed'}`);
}

// Only run main() when this script is executed directly, not when imported
const isDirectExecution = process.argv[1] && (
  process.argv[1].endsWith('deploy-amplify-board.mjs') ||
  process.argv[1].includes('deploy-amplify-board')
);

if (isDirectExecution) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
