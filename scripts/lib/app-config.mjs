// Loader for config/app-branches.json, the single list of app branches (one board card each).
// Every script that needs the list (deploy board, QA watcher, screenshots, card data, tests) calls loadApps().
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CONFIG_PATH = join(ROOT, 'config', 'app-branches.json');

const METHODS = new Set(['vibe', 'steering', 'spec']);
const HEX = /^#[0-9a-f]{6}$/i;
const SHA = /^[0-9a-f]{40}$/;

/** Default deployBranch for a branch name: dots become dashes. */
export const defaultDeployBranch = branch => branch.replaceAll('.', '-');

/** Throws with every problem found; returns the parsed config otherwise. */
export function validateConfig(config) {
  const errors = [];
  if (!config || !Array.isArray(config.apps) || !config.apps.length) errors.push('apps must be a non-empty array');
  if (!config?.site?.domain || !config?.site?.prefix) errors.push('site.domain and site.prefix are required');
  const seen = new Map();
  for (const [i, app] of (config?.apps || []).entries()) {
    const at = `apps[${i}] (${app?.branch || '?'})`;
    for (const key of ['branch', 'deployBranch', 'label', 'method', 'model', 'tool', 'appDir']) {
      if (typeof app?.[key] !== 'string' || !app[key]) errors.push(`${at}: ${key} is required`);
    }
    if (app?.method && !METHODS.has(app.method)) errors.push(`${at}: method must be one of ${[...METHODS].join('|')}`);
    if (app?.deployBranch && !/^[a-z0-9-]+$/.test(app.deployBranch)) errors.push(`${at}: deployBranch must be [a-z0-9-]`);
    if (typeof app?.frozen !== 'boolean') errors.push(`${at}: frozen must be true or false`);
    if (app?.frozen && !SHA.test(app.frozenRef || '')) errors.push(`${at}: a frozen app needs a 40-char frozenRef`);
    if (!app?.frozen && app?.frozenRef) errors.push(`${at}: frozenRef is only for frozen apps`);
    if (typeof app?.watchQa !== 'boolean') errors.push(`${at}: watchQa must be true or false`);
    if (app?.frozen && app?.watchQa) errors.push(`${at}: a frozen app cannot be watched (its tip is not the card)`);
    for (const key of ['primary', 'secondary', 'accent', 'text', 'accentText']) {
      if (!HEX.test(app?.theme?.[key] || '')) errors.push(`${at}: theme.${key} must be #rrggbb`);
    }
    for (const key of ['branch', 'deployBranch']) {
      if (!app?.[key]) continue;
      if (seen.has(`${key}:${app[key]}`)) errors.push(`${at}: duplicate ${key} ${app[key]}`);
      seen.set(`${key}:${app[key]}`, true);
    }
  }
  if (errors.length) throw new Error(`Invalid config/app-branches.json:\n- ${errors.join('\n- ')}`);
  return config;
}

const experimentCache = new Map();
function experimentFor(app, base) {
  if (!app.experiment) return null;
  const path = join(base, app.experiment);
  if (!experimentCache.has(path)) experimentCache.set(path, existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : []);
  return experimentCache.get(path).find(result => result.branch === app.branch) || null;
}

/**
 * The apps in board order, each with derived fields:
 *   sourceRef  frozenRef for frozen apps, else `origin/<branch>` (the tip)
 *   host, url  live site (subdomain on the custom domain, or the experiment's liveUrl)
 *   experiment the matching frozen results.json entry, if any
 *   cardNumber 1-based board position
 */
export function loadApps({ base = ROOT, config } = {}) {
  const cfg = validateConfig(config || JSON.parse(readFileSync(join(base, 'config', 'app-branches.json'), 'utf8')));
  const { domain, prefix } = cfg.site;
  const pattern = cfg.site.subdomainPattern || '{deployBranch}-{prefix}.{domain}';
  return cfg.apps.map((app, index) => {
    const experiment = experimentFor(app, base);
    const host = pattern.replace('{deployBranch}', app.deployBranch).replace('{prefix}', prefix).replace('{domain}', domain);
    const deployable = experiment ? experiment.deployable !== false : true;
    return {
      ...app,
      cardNumber: index + 1,
      sourceRef: app.frozen ? app.frozenRef : `origin/${app.branch}`,
      host,
      url: experiment?.liveUrl || `https://${host}/`,
      deployable,
      experiment,
    };
  });
}

export function loadSite({ base = ROOT } = {}) {
  const cfg = JSON.parse(readFileSync(join(base, 'config', 'app-branches.json'), 'utf8'));
  return { repo: cfg.repo, ...cfg.site };
}
