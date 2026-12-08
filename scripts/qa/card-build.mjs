#!/usr/bin/env node
// Build one card's app for QA. Usage: node card-build.mjs <checkout-dir> [appDir]
// App dir: the given appDir (config/app-branches.json); without one, the checkout root if its package.json has a
// build script, else app/ (kirocrew.auto.spec layout).
// Retries like scripts/deploy-amplify-board.mjs: npm ci|install + build, then npm install + build, then vite build.
import { existsSync, readFileSync, appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const checkout = resolve(process.argv[2] || '.');
const hasBuild = dir => { try { return Boolean(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).scripts?.build); } catch { return false; } };
const given = process.argv[3];
const appDir = given ? (hasBuild(join(checkout, given)) ? given : null) : hasBuild(checkout) ? '.' : hasBuild(join(checkout, 'app')) ? 'app' : null;
const out = (k, v) => process.env.GITHUB_OUTPUT && appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`);
if (!appDir) { console.error(`No package.json with a build script at ${given || '. or app/'}`); out('app_dir', ''); process.exit(1); }
const cwd = join(checkout, appDir);
const sh = (cmd, args) => { console.log(`$ (${appDir}) ${cmd} ${args.join(' ')}`); return spawnSync(cmd, args, { cwd, stdio: 'inherit' }).status === 0; };
const install = existsSync(join(cwd, 'package-lock.json')) ? ['ci', '--no-audit', '--no-fund'] : ['install', '--no-audit', '--no-fund'];
let ok = (sh('npm', install) || sh('npm', ['install', '--no-audit', '--no-fund'])) && sh('npm', ['run', 'build']);
if (!ok) { console.warn('::warning::build failed; retrying after npm install'); ok = sh('npm', ['install', '--no-audit', '--no-fund']) && sh('npm', ['run', 'build']); }
if (!ok) { console.warn('::warning::checked build failed; trying vite build without type checking'); ok = sh('npm', ['exec', '--', 'vite', 'build']); }
const dist = join(cwd, 'dist');
ok = ok && existsSync(join(dist, 'index.html'));
out('app_dir', appDir); out('dist', ok ? dist : '');
console.log(ok ? `Built ${appDir}/dist` : 'BUILD_FAILED');
process.exit(ok ? 0 : 1);
