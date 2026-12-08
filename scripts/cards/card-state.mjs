// Incremental card state, committed on main at state/cards-state.json:
//   apps[<branch>] = { tip, deployedSha, deployedAt, process, decision, checkedAt }
//   tags[<tag>]    = { sha, from, computedAt, row }   (see build-card-data.mjs)
//
// Decision per app (decideCard):
//   frozen     : frozen app (pinned frozenRef). Never built, deployed or re-screenshotted.
//   unchanged  : tip equals the recorded tip. Cached card data is reused; nothing is built or deployed.
//   docs-only  : tip moved but no build input changed since the deployed commit (only *.md, docs/, .github/,
//                LICENSE, or files outside appDir). Process stats refresh; no build, no Amplify deploy.
//   rebuild    : no recorded deploy, or a build input changed. Build, deploy to Amplify, recapture screenshots.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function readState(path) {
  const state = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  state.apps ||= {};
  state.tags ||= {};
  return state;
}

export function writeState(path, state) {
  mkdirSync(dirname(path), { recursive: true });
  const sorted = { ...state, apps: sortKeys(state.apps), tags: sortKeys(state.tags) };
  writeFileSync(path, JSON.stringify(sorted, null, 2) + '\n');
}

const sortKeys = obj => Object.fromEntries(Object.entries(obj || {}).sort(([a], [b]) => a.localeCompare(b)));

const NON_BUILD = [/(^|\/)[^/]+\.md$/i, /^docs\//, /^\.github\//, /^LICENSE$/, /^\.kiro\//];

/** True when a changed path can change the app's build output. */
export function isBuildInput(path, appDir = '.') {
  if (appDir && appDir !== '.' && !path.startsWith(`${appDir.replace(/\/$/, '')}/`)) return false;
  return !NON_BUILD.some(re => re.test(path));
}

/**
 * @param app       config entry (frozen, appDir)
 * @param tip       current commit of the app's source ref
 * @param recorded  state.apps[branch] or undefined
 * @param changedPaths(from, to) -> string[]  (git diff --name-only)
 */
export function decideCard(app, tip, recorded, changedPaths) {
  if (app.frozen) return { decision: 'frozen', reason: `pinned to ${app.frozenRef.slice(0, 7)}` };
  if (!recorded?.deployedSha) return { decision: 'rebuild', reason: 'no recorded deploy' };
  if (recorded.tip === tip) return { decision: 'unchanged', reason: `tip ${tip.slice(0, 7)} already recorded` };
  let paths;
  try {
    paths = changedPaths(recorded.deployedSha, tip);
  } catch (error) {
    return { decision: 'rebuild', reason: `cannot diff ${recorded.deployedSha.slice(0, 7)}..${tip.slice(0, 7)}: ${error.message.split('\n')[0]}` };
  }
  const inputs = paths.filter(p => isBuildInput(p, app.appDir));
  if (!inputs.length) return { decision: 'docs-only', reason: `${paths.length} non-build file(s) changed since deploy ${recorded.deployedSha.slice(0, 7)}` };
  return { decision: 'rebuild', reason: `${inputs.length} build input(s) changed, e.g. ${inputs.slice(0, 3).join(', ')}` };
}
