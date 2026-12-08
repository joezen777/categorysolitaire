#!/usr/bin/env node
// Standard card screenshots: one phone (393x852, iPhone 15 Pro CSS size) and one desktop (1440x900) capture per card
// site; the phone capture is the card front. Targets come from config/app-branches.json via the deploy script.
//
//   node scripts/capture-screenshots.mjs                       # every card on the board, live URLs
//   node scripts/capture-screenshots.mjs --only claude-vibe,codex-vibe
//   node scripts/capture-screenshots.mjs --url my-branch=http://127.0.0.1:4173/   # e.g. a local dist
//   node scripts/capture-screenshots.mjs --out .amplify-screenshots              # deploy-time captures
//
// Writes <out>/<deployBranch>/{phone,desktop}.png (default out: screenshots/cards, which is committed).
// Each image is checked for blankness (luminance variance); blank or failed captures are not written
// (an earlier good file is kept).
// Exit code: 0 when every target got both views, 1 otherwise. The deploy treats it as non-fatal.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { PNG } from 'pngjs';
import { chromium } from 'playwright';

const rootDir = resolve(dirname(new URL(import.meta.url).pathname), '..');
const args = process.argv.slice(2);
const values = name => args.flatMap((arg, i) => (arg === name && args[i + 1] ? [args[i + 1]] : []));
const outDir = resolve(rootDir, values('--out')[0] || join('screenshots', 'cards'));
const only = new Set(values('--only').flatMap(v => v.split(',')).filter(Boolean));

const VIEWS = {
  phone: { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};

/** Luminance stats over a pixel sample. A blank page has near-zero spread and very few colours. */
function blankness(pngBuffer) {
  const png = PNG.sync.read(pngBuffer);
  const step = Math.max(1, Math.floor((png.width * png.height) / 20000));
  let sum = 0, sumSq = 0, n = 0;
  const colours = new Set();
  for (let p = 0; p < png.width * png.height; p += step) {
    const i = p * 4;
    const lum = 0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2];
    sum += lum; sumSq += lum * lum; n += 1;
    if (colours.size < 64) colours.add((png.data[i] >> 4) << 8 | (png.data[i + 1] >> 4) << 4 | (png.data[i + 2] >> 4));
  }
  const mean = sum / n;
  const stddev = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
  return { stddev, colours: colours.size, blank: stddev < 3 || colours.size < 4 };
}

async function targets() {
  const explicit = values('--url').map(pair => {
    const at = pair.indexOf('=');
    return { deployBranch: pair.slice(0, at), label: pair.slice(0, at), url: pair.slice(at + 1) };
  });
  if (explicit.length) return explicit;
  const { listCardTargets } = await import('./deploy-amplify-board.mjs');
  return listCardTargets().filter(t => !only.size || only.has(t.deployBranch));
}

async function capture(browser, target, view) {
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const context = await browser.newContext(VIEWS[view]);
    try {
      const page = await context.newPage();
      const response = await page.goto(target.url, { waitUntil: 'networkidle', timeout: 45_000 });
      if (!response || response.status() >= 400) throw new Error(`HTTP ${response?.status()}`);
      await page.waitForTimeout(1500 * attempt); // let deal/flip animations settle
      const buffer = await page.screenshot({ type: 'png' });
      const check = blankness(buffer);
      if (check.blank) throw new Error(`blank capture (stddev ${check.stddev.toFixed(1)}, ${check.colours} colours)`);
      return { buffer, check };
    } catch (error) {
      if (attempt === 2) throw error;
    } finally {
      await context.close();
    }
  }
  return null;
}

async function main() {
  const list = await targets();
  const browser = await chromium.launch();
  const failures = [];
  try {
    for (const target of list) {
      for (const view of Object.keys(VIEWS)) {
        const file = join(outDir, target.deployBranch, `${view}.png`);
        try {
          const { buffer, check } = await capture(browser, target, view);
          mkdirSync(dirname(file), { recursive: true });
          writeFileSync(file, buffer);
          console.log(`[screenshots] ${target.deployBranch} ${view}: ${Math.round(buffer.length / 1024)} KiB, stddev ${check.stddev.toFixed(1)}`);
        } catch (error) {
          failures.push(`${target.deployBranch} ${view}`);
          console.warn(`::warning title=Screenshot failed::${target.deployBranch} ${view} (${target.url}): ${error.message.split('\n')[0]}`);
        }
      }
    }
  } finally {
    await browser.close();
  }
  console.log(`[screenshots] ${list.length * 2 - failures.length}/${list.length * 2} captured into ${outDir}`);
  if (failures.length) process.exitCode = 1;
}

main().catch(error => {
  console.warn(`::warning title=Screenshot capture::${error.message}`);
  process.exitCode = 1;
});
