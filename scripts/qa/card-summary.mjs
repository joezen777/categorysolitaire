#!/usr/bin/env node
// Summarise one QA leg of .github/workflows/qa-card-branches.yml.
// Usage: node card-summary.mjs --report DIR --result FILE --markdown FILE [--build success|failure] [--qa-exit N]
// Env: BRANCH DEPLOY_BRANCH LABEL SHA HARNESS_SHA VIEWPORT RUN_URL
// Writes result.json (read by card-branches.mjs record) and a markdown summary; prunes screenshots so the
// artifact stays small (keeps opening/final, every 25th step and the last 10 steps; all JSON/trace files stay).
import { readFileSync, writeFileSync, existsSync, readdirSync, rmSync, mkdirSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';

const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf(`--${k}`); return i > -1 ? a[i + 1] : d; };
const reportDir = opt('report'), resultFile = opt('result'), mdFile = opt('markdown');
const build = opt('build', 'success'), qaExit = opt('qa-exit', '');
const env = process.env;
const r = { branch: env.BRANCH, deployBranch: env.DEPLOY_BRANCH, ...(env.TAG ? { tag: env.TAG } : {}), label: env.LABEL, sha: env.SHA, harnessSha: env.HARNESS_SHA, viewport: env.VIEWPORT, runUrl: env.RUN_URL, finishedAt: new Date().toISOString() };

const reportPath = reportDir && join(reportDir, 'report.json');
if (build !== 'success') Object.assign(r, { outcome: 'BUILD_FAILED', started: false });
else if (!reportPath || !existsSync(reportPath) || (qaExit && qaExit !== '0')) Object.assign(r, { outcome: 'HARNESS_ERROR', started: false, error: `qa-evaluate exit ${qaExit || '?'}${reportPath && existsSync(reportPath) ? '' : ', no report.json'}` });
if (!r.outcome || (r.outcome === 'HARNESS_ERROR' && reportPath && existsSync(reportPath))) {
  const rep = JSON.parse(readFileSync(reportPath, 'utf8')), g = rep.games?.[0] || {};
  const findings = g.ledger?.findings || [];
  Object.assign(r, {
    outcome: r.outcome || g.outcome, stop: g.stop, started: Boolean(g.started), actions: g.actions ?? 0, seconds: g.seconds ?? 0,
    score: g.finalScore ?? null, error: r.error || g.error || null,
    confirmed: findings.filter(f => f.status === 'confirmed').length, suspected: findings.filter(f => f.status !== 'confirmed').length,
    findingTypes: [...new Set(findings.map(f => `${f.type}:${f.status}`))],
    pageErrors: (g.runtime || []).filter(e => e.type === 'pageerror').length,
    consoleErrors: (g.runtime || []).filter(e => e.type === 'console').length,
    profile: g.profile, counts: rep.counts,
  });
  // Prune PNGs of the game folder.
  const gameDir = join(reportDir, g.id || 'game-01');
  if (existsSync(gameDir)) {
    const keep = new Set([g.opening, g.final].filter(Boolean).map(p => basename(p)));
    const step = f => Number((f.match(/^(?:gesture-)?(\d+)/) || [])[1]);
    const last = r.actions;
    for (const f of readdirSync(gameDir).filter(f => f.endsWith('.png'))) {
      const n = step(f);
      if (keep.has(f) || f.startsWith('start') || (Number.isFinite(n) && (n % 25 === 0 || n > last - 10))) continue;
      rmSync(join(gameDir, f));
    }
  }
}
mkdirSync(dirname(resultFile), { recursive: true });
writeFileSync(resultFile, JSON.stringify(r, null, 2) + '\n');

const vp = r.profile ? `${r.profile.width}x${r.profile.height} @${r.profile.deviceScaleFactor ?? 1}x ${r.profile.mobile ? 'mobile+touch' : 'desktop'} ${r.profile.input}` : r.viewport;
const md = [
  `### QA: ${r.label} (\`${r.branch}\`${r.tag ? `, tag \`${r.tag}\`` : ''})`, '',
  '| | |', '|---|---|',
  `| Outcome | **${r.outcome}**${r.stop ? ` (${r.stop})` : ''} |`,
  `| Actions / duration | ${r.actions ?? '-'} / ${r.seconds ?? '-'} s |`,
  `| Findings | ${r.confirmed ?? '-'} confirmed, ${r.suspected ?? '-'} suspected${r.findingTypes?.length ? ` (${r.findingTypes.join(', ')})` : ''} |`,
  `| Runtime errors | ${r.pageErrors ?? '-'} page, ${r.consoleErrors ?? '-'} console |`,
  `| Branch commit | \`${r.sha}\` |`,
  `| Harness commit (main) | \`${r.harnessSha}\` |`,
  `| Viewport | ${r.viewport}: ${vp} (Chromium emulation) |`,
  r.error ? `| Error | ${String(r.error).replace(/\|/g, '/').slice(0, 300)} |` : null,
  '', `DOM observer, 1 game. Exploratory: an INCOMPLETE outcome means the budget or policy ended the game, not a defect. Report and screenshots: [run artifacts](${r.runUrl}).`, '',
].filter(x => x !== null).join('\n');
writeFileSync(mdFile, md);
console.log(md);
