#!/usr/bin/env node
// Post-deploy QA report: baseball card stats from the dashboard + app feature inventory.
// Usage: node scripts/qa/deploy-report.mjs --branch NAME --sha FULL_SHA [--out DIR] [--wait-seconds 900]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
};
const branch = arg('branch');
const sha = arg('sha', '');
if (!branch) throw new Error('--branch is required');
const sha7 = sha.slice(0, 7) || 'unknown';
const domain = process.env.AMPLIFY_CUSTOM_DOMAIN || 'cardbrdbx.com';
const prefix = process.env.AMPLIFY_SUBDOMAIN_PREFIX || 'solitaire';
const appUrl = arg('url', `https://${branch}-${prefix}.${domain}/`);
const dashboardUrl = arg('dashboard', `https://${prefix}.${domain}/`);
const out = arg('out', join('docs', 'qa-runs', branch, sha7));
const waitMs = Number(arg('wait-seconds', '900')) * 1000;
const checksPath = arg('checks', 'qa/deploy-checks.json');
mkdirSync(out, { recursive: true });

const sleep = ms => new Promise(r => setTimeout(r, ms));

// Read the branch's baseball card from the dashboard. Retries until the card shows this commit.
async function readCard(browser) {
  const deadline = Date.now() + waitMs;
  let last = { found: false, reason: 'not attempted' };
  while (Date.now() < deadline) {
    const page = await browser.newPage();
    try {
      await page.goto(dashboardUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
      const card = await page.evaluate(b => {
        const cards = [...document.querySelectorAll('.baseball-card')];
        const el = cards.find(c => [...c.querySelectorAll('.micro-meta span')].some(s => s.textContent.trim() === `branch: ${b}`));
        if (!el) return null;
        const text = n => (n ? n.textContent.trim().replace(/\s+/g, ' ') : null);
        const stats = {};
        for (const box of el.querySelectorAll('.stat-box')) {
          const group = text(box.querySelector('.stat-head strong'));
          stats[group] = {};
          for (const row of box.querySelectorAll('.stat-row')) {
            const abbr = row.querySelector('.stat-abbr');
            const label = abbr ? abbr.childNodes[0].textContent.trim() : '?';
            stats[group][label] = text(row.querySelector('.stat-value'));
          }
        }
        return {
          commit: text(el.querySelector('.commit-tag')),
          title: text(el.querySelector('.card-title')),
          meta: [...el.querySelectorAll('.micro-meta span')].map(text),
          scoutingReport: text(el.querySelector('.report-copy p')),
          traits: text(el.querySelector('.trait-strip')),
          stats,
        };
      }, branch);
      if (card) {
        last = { found: true, ...card };
        if (!sha7 || sha7 === 'unknown' || card.commit === sha7) return { ...last, matchesSha: true };
        last.reason = `card shows ${card.commit}, waiting for ${sha7}`;
      } else {
        last = { found: false, reason: `no card with "branch: ${branch}"` };
      }
    } catch (e) {
      last = { found: false, reason: String(e.message || e) };
    } finally {
      await page.close();
    }
    await sleep(15000);
  }
  return { ...last, matchesSha: false };
}

// Inventory what the deployed app exposes at phone and desktop sizes.
async function inventory(browser, name, viewport) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  const consoleErrors = [];
  const failedRequests = [];
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', e => consoleErrors.push(String(e)));
  page.on('requestfailed', r => failedRequests.push(`${r.method()} ${r.url()}`));
  let status = null;
  const result = { viewport, status, loaded: false };
  try {
    const resp = await page.goto(appUrl, { waitUntil: 'networkidle', timeout: 45000 });
    result.status = resp ? resp.status() : null;
    result.loaded = true;
    await page.screenshot({ path: join(out, `${name}.png`), fullPage: true });
    Object.assign(result, await page.evaluate(() => ({
      title: document.title,
      headings: [...document.querySelectorAll('h1,h2,h3')].map(h => h.textContent.trim()),
      buttons: [...document.querySelectorAll('button,[role=button]')].map(b => (b.getAttribute('aria-label') || b.textContent || '').trim()).filter(Boolean),
      links: [...document.querySelectorAll('a[href]')].map(a => a.href),
      landmarks: [...document.querySelectorAll('[role],main,nav,header,footer')].map(e => e.getAttribute('role') || e.tagName.toLowerCase()),
      visibleText: document.body.innerText.slice(0, 4000),
      horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    })));
  } catch (e) {
    result.error = String(e.message || e);
  }
  result.consoleErrors = consoleErrors;
  result.failedRequests = failedRequests;
  await ctx.close();
  return result;
}

// Operator-defined checks (qa/deploy-checks.json). Format:
// { "checks": [ { "id": "score-visible", "viewport": "phone|desktop", "text": "Score" } ,
//               { "id": "menu", "viewport": "phone", "selector": "[aria-label=Menu]" } ] }
async function runChecks(browser) {
  if (!existsSync(checksPath)) return { defined: false, results: [] };
  const defs = JSON.parse(readFileSync(checksPath, 'utf8')).checks || [];
  const sizes = { phone: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } };
  const results = [];
  for (const def of defs) {
    const ctx = await browser.newContext({ viewport: sizes[def.viewport || 'desktop'] });
    const page = await ctx.newPage();
    try {
      await page.goto(appUrl, { waitUntil: 'networkidle', timeout: 45000 });
      let pass = true;
      if (def.text) pass = pass && (await page.getByText(def.text, { exact: false }).count()) > 0;
      if (def.selector) pass = pass && (await page.locator(def.selector).count()) > 0;
      results.push({ id: def.id, viewport: def.viewport || 'desktop', pass });
    } catch (e) {
      results.push({ id: def.id, pass: false, error: String(e.message || e) });
    }
    await ctx.close();
  }
  return { defined: true, results };
}

const browser = await chromium.launch();
let report;
try {
  const card = await readCard(browser);
  const phone = await inventory(browser, 'phone', { width: 390, height: 844 });
  const desktop = await inventory(browser, 'desktop', { width: 1440, height: 900 });
  const checks = await runChecks(browser);
  // summary feeds the main-branch baseball card history. null = not measured (shown as a dash).
  // The QA agent fills bug counts and wins; until then they stay null.
  const passed = checks.defined && checks.results.length ? phone.loaded && desktop.loaded && checks.results.every(c => c.pass) : null;
  const summary = { passed, cosmeticBugs: null, logicBugs: null, uiBugs: null, wins: null };
  report = { branch, sha, appUrl, dashboardUrl, generatedAt: new Date().toISOString(), card, phone, desktop, checks, summary };
} finally {
  await browser.close();
}
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));

const row = (k, v) => `| ${k} | ${v ?? 'N/A'} |`;
const lines = [`# Deploy QA: ${branch} @ ${sha7}`, '', `App: ${appUrl}`, `Generated: ${report.generatedAt}`, '', '## Baseball card stats',
  report.card.found ? (report.card.matchesSha ? '' : `Card did not show this commit in time (${report.card.reason}).`) : `Card not found (${report.card.reason}).`, ''];
for (const [group, stats] of Object.entries(report.card.stats || {})) {
  lines.push(`### ${group}`, '| Stat | Value |', '|---|---|', ...Object.entries(stats).map(([k, v]) => row(k, v)), '');
}
for (const [name, r] of [['Phone (390x844)', report.phone], ['Desktop (1440x900)', report.desktop]]) {
  lines.push(`## App features: ${name}`, row('HTTP status', r.status).replace('| HTTP status |', '| HTTP status |'),
    `- loaded: ${r.loaded}${r.error ? ` (${r.error})` : ''}`, `- title: ${r.title ?? 'N/A'}`,
    `- horizontal overflow: ${r.horizontalOverflow ?? 'N/A'}`,
    `- buttons: ${(r.buttons || []).join(', ') || 'none'}`,
    `- headings: ${(r.headings || []).join(', ') || 'none'}`,
    `- console errors: ${(r.consoleErrors || []).length}`, `- failed requests: ${(r.failedRequests || []).length}`, '');
}
lines.push('## Operator-defined checks', report.checks.defined ? '' : `None defined yet (add \`${checksPath}\`).`);
for (const c of report.checks.results) lines.push(`- ${c.pass ? 'PASS' : 'FAIL'} ${c.id} (${c.viewport || ''})${c.error ? ` ${c.error}` : ''}`);
writeFileSync(join(out, 'report.md'), lines.join('\n') + '\n');
console.log(`Wrote ${out}/report.md`);
