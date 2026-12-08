// Trading-card board: one 5:7 card per app. Self-contained HTML/CSS/JS (no external requests).
// FRONT: the portrait phone screenshot as the card photo, in a 1990-style front (halftone border, corner blocks,
//        bevelled photo window, slanted team script, name plate), coloured with the app's config theme.
// BACK:  a 1990-style card back (number badge, bio lines, name box, "complete record" table with one row per tag,
//        a scoreboard and a cartoon fact), plus the earlier process/evidence text under "Lab notes".
// Flip: phone portrait = front, phone landscape = back (CSS media query + matchMedia fallback);
//       elsewhere click/tap/Enter on the flip button or the card. prefers-reduced-motion = no rotation animation.

import { coverageText, sourceMixText } from '../lib/commit-tokens.mjs';

export const esc = value => String(value ?? '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

/** Legacy board stats, in the order the earlier board showed them. */
export const STATS = [
  { key: 'sloc', abbr: 'SLOC', label: 'Source lines of code' },
  { key: 'fileCount', abbr: 'FILES', label: 'Source file count' },
  { key: 'avgFileSize', abbr: 'AVG', label: 'Average lines per file' },
  { key: 'bundleSize', abbr: 'BNDL', label: 'Bundle size (KiB)' },
  { key: 'maintainability', abbr: 'MI', label: 'Maintainability index (legacy heuristic)' },
  { key: 'maxComplexity', abbr: 'CPLX', label: 'Max cyclomatic complexity' },
  { key: 'duplication', abbr: 'DUP%', label: 'Duplication %' },
  { key: 'securityIssues', abbr: 'VULN', label: 'Security vulnerabilities (npm audit)' },
  { key: 'tsErrors', abbr: 'TSE', label: 'TypeScript strict errors' },
  { key: 'unusedExports', abbr: 'UNUS', label: 'Unused exports' },
  { key: 'coverage', abbr: 'COV%', label: 'Test coverage %' },
  { key: 'lighthouseA11y', abbr: 'A11Y', label: 'Accessibility score (static check)' },
  { key: 'depCount', abbr: 'DEPS', label: 'Dependency count' },
  { key: 'bundleWeight', abbr: 'JSKB', label: 'JS bundle weight (KiB)' },
];

const METHOD_LABEL = { vibe: 'Vibe', steering: 'Steering', spec: 'Spec' };
const OUTCOME_ABBR = {
  VALID_OBSERVED_WIN: 'WIN', WIN_CLAIM_WITH_VIOLATIONS: 'CLM!', WIN_CLAIM_UNVERIFIED: 'CLM?', INCOMPLETE: 'INC',
  NOT_STARTED: 'N/S', BUILD_FAILED: 'BLD✗', HARNESS_ERROR: 'ERR', NO_RESULT: 'N/R',
};

const num = v => (typeof v === 'number' ? (Number.isInteger(v) ? v.toLocaleString('en-US') : (Math.round(v * 10) / 10).toLocaleString('en-US')) : String(v));
const cell = (value, title, cls = '') => `<td${cls ? ` class="${cls}"` : ''}${title ? ` title="${esc(title)}"` : ''}>${value}</td>`;
const na = reason => cell('—', `N/A: ${reason}`, 'na');
const day = iso => (iso ? String(iso).slice(0, 10) : 'N/A');
const shortHost = url => String(url || '').replace(/^https?:\/\//, '').replace(/\/$/, '');

function statCells(row) {
  return STATS.map(stat => {
    const v = row.metrics?.[stat.key];
    if (v === null || v === undefined) {
      const why = row.naReasons?.[stat.key] || (row.metrics ? 'the collector could not measure this at the tagged commit' : row.metricsSource === 'not computed' ? 'not computed in this preview build' : 'not measured');
      return na(why);
    }
    const marked = (row.marked || []).includes(stat.key);
    return cell(`${esc(num(v))}${marked ? '*' : ''}`, `${stat.label}${marked ? ' (post-hoc value, see notes)' : ''}`);
  });
}

function tokenCell(t) {
  if (!t) return na('no commit data');
  if (t.taskCommits === undefined) return na('token fields predate parser v2; rebuild the card data');
  const coverage = coverageText(t);
  const mix = sourceMixText(t);
  if (t.sum === null) return cell('N/A', `N/A: no token record. ${coverage}. Sources: ${mix}`, 'na');
  if (t.lowerBound) return cell(`${esc(num(t.sum))}†`, `Lower bound: ${coverage}. Sum of the ${t.counted} recorded estimate${t.counted === 1 ? '' : 's'}. Sources: ${mix}`);
  return cell(esc(num(t.sum)), `Sum of per-commit estimates: ${coverage}. Sources: ${mix}`);
}

function qaCells(qa) {
  if (!qa) return [cell('not run', 'The QA player has not run at this commit yet', 'na qa-none'), ...Array(5).fill(na('QA not run'))];
  const o = OUTCOME_ABBR[qa.outcome] || esc(qa.outcome || '?');
  const where = `${qa.viewport || 'iphone-15-pro'}${qa.at ? `, ${day(qa.at)}` : ''}`;
  const v = (x, label) => (x === null || x === undefined ? na(`${label} not reported`) : cell(esc(num(x)), label));
  return [
    cell(o, `QA outcome ${qa.outcome}${qa.stop ? ` (${qa.stop})` : ''} at ${where}`, `qa-${String(qa.outcome || '').toLowerCase()}`),
    v(qa.actions, 'QA actions'), v(qa.seconds, 'QA duration (s)'), v(qa.findings, 'Confirmed rule findings'),
    v(qa.pageErrors, 'Page errors'), qa.win === null ? na('win not reported') : cell(qa.win ? 'Y' : 'N', qa.win ? 'Valid observed win' : 'No valid observed win'),
  ];
}

export const COLUMNS = [
  ['HASH', 'Tagged commit (abbreviated)'], ['TAG', 'Tag name (after <app-branch>/)'],
  ...STATS.map(s => [s.abbr, s.label]),
  ['CMTS', 'Commits in this row\'s range'], ['CHRN', 'Churn: lines added + deleted in the range'], ['DAYS', 'Days from the first to the last commit in the range'],
  ['TOKENS', 'Sum of per-commit token estimates in the range (author estimates: <tokens>_ prefix, [tokens-est:N] or [~Nk tokens]); † = lower bound, some commits have no token record'], ['FEAT', 'Merges from feature/ branches'], ['HFX', 'Merges from hotfix/ branches'],
  ['QA', 'QA player outcome (iPhone 15 Pro)'], ['ACTS', 'QA actions'], ['SECS', 'QA duration (s)'], ['FIND', 'QA confirmed findings'], ['PGER', 'QA page errors'], ['WIN', 'QA valid observed win'],
];

function mergeCell(row, key) {
  const n = row.merges?.[key];
  if (n === null || n === undefined) return na('merge data missing');
  const note = row.merges.prLookup ? (row.merges.lookupErrors ? `; ${row.merges.lookupErrors} PR lookups failed` : '; squash/rebase merges checked via GitHub PRs') : '; PR lookup unavailable, merge commits only';
  return cell(esc(num(n)), `${key}/ merges in the range${note}`);
}

/** The cells of one row, in COLUMNS order (hash first). */
export function rowCells(row) {
  return [
    `<th scope="row" class="hash">${esc(row.sha7)}</th>`, `<td class="tagname">${esc(row.name)}</td>`,
    ...statCells(row),
    cell(esc(num(row.commits)), `Commits ${row.from ? `${row.from}..${row.sha7}` : `..${row.sha7}`}`),
    cell(esc(num(row.churn)), 'Lines added + deleted'),
    row.days === null ? na('no dates') : cell(esc(num(row.days)), `${day(row.first)} to ${day(row.last)}`),
    tokenCell(row.tokens), mergeCell(row, 'feature'), mergeCell(row, 'hotfix'), ...qaCells(row.qa),
  ];
}

export function renderRow(row) {
  return `<tr>${rowCells(row).join('')}</tr>`;
}

function totalsRow(rows) {
  const sum = f => rows.reduce((s, r) => s + (f(r) || 0), 0);
  const tagged = sum(r => r.tokens?.counted), missing = sum(r => r.tokens?.missing);
  const tokens = rows.some(r => r.tokens?.sum !== null) ? `${num(sum(r => r.tokens?.sum))}${missing ? '†' : ''}` : 'N/A';
  return `<tr class="totals"><th scope="row" colspan="2">TAG TOTALS</th><td colspan="${STATS.length}" class="na">stats are per version</td>
    <td>${num(sum(r => r.commits))}</td><td>${num(sum(r => r.churn))}</td><td>${num(Math.round(sum(r => r.days) * 10) / 10)}</td>
    <td title="${tagged} commits with a token record; ${missing} without one${missing ? ' (total is a lower bound)' : ''}">${tokens}</td><td>${num(sum(r => r.merges?.feature))}</td><td>${num(sum(r => r.merges?.hotfix))}</td><td colspan="6"></td></tr>`;
}

// Portrait backs split the record into three bands (each repeats HASH and TAG) so it fits a 5:7 card;
// landscape backs show the single wide table. Same cells, same order.
export const BANDS = [
  ['Code', [1, 2, 3, 4, 5, 6, 7, 8]],
  ['Health & deps', [9, 10, 11, 12, 13, 14, 15]],
  ['Process: commits, tokens, merges', [16, 17, 18, 19, 20, 21]],
  ['QA player (iPhone 15 Pro)', [22, 23, 24, 25, 26, 27]],
];

function table(rows, indexes, cls, caption = '') {
  const cols = [0, ...indexes];
  const head = cols.map(i => `<th scope="col" title="${esc(COLUMNS[i][1])}">${esc(COLUMNS[i][0])}</th>`).join('');
  const body = rows.length
    ? rows.map(r => { const c = rowCells(r); return `<tr>${cols.map(i => c[i]).join('')}</tr>`; }).join('') + (rows.length > 1 && cls === 'record wide' ? totalsRow(rows) : '')
    : `<tr class="empty"><td colspan="${cols.length}">No tagged versions yet: add a tag named &lt;app-branch&gt;/&lt;name&gt; to give this card its first row.</td></tr>`;
  return `<table class="${cls}">${caption ? `<caption>${esc(caption)}</caption>` : ''}<thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

export function renderStatTable(rows) {
  return table(rows, COLUMNS.slice(1).map((_, i) => i + 1), 'record wide');
}

export function renderStatBands(rows) {
  return BANDS.map(([caption, idx]) => table(rows, idx, 'record band', caption)).join('');
}

function kindsOf(card) {
  const kinds = {};
  for (const row of card.rows || []) for (const [k, n] of Object.entries(row.kinds || {})) kinds[k] = (kinds[k] || 0) + n;
  return Object.entries(kinds).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** Visible per-row token coverage under the record (the TOKENS cell's tooltip says the same). */
export function tokenNotes(rows) {
  const notes = (rows || []).filter(r => r.tokens && r.tokens.taskCommits !== undefined).map(r => {
    const t = r.tokens;
    const value = t.sum === null ? 'N/A (no token record)' : `${num(t.sum)}${t.lowerBound ? ' is a lower bound' : ''}`;
    return `<b>${esc(r.name)}</b>: ${esc(value)} — ${esc(coverageText(t))}; sources: ${esc(sourceMixText(t))}.`;
  });
  return notes.length ? `<p class="legend token-note">TOKENS · ${notes.join(' · ')}</p>` : '';
}

function scoreboard(card) {
  const kinds = kindsOf(card).slice(0, 6);
  if (!kinds.length) return `<div class="scoreboard"><h5>Commit-kind scoreboard</h5><p class="sb-empty">No [kind:x] tags on the tagged commits.</p></div>`;
  return `<div class="scoreboard"><h5>Commit-kind scoreboard</h5><table><tr><th>KIND</th>${kinds.map(([k]) => `<th>${esc(k.slice(0, 5).toUpperCase())}</th>`).join('')}</tr>
    <tr><th>CMTS</th>${kinds.map(([, n]) => `<td>${n}</td>`).join('')}</tr></table></div>`;
}

/** One real, checkable fact for the cartoon box. */
export function triviaFact(card) {
  const rows = card.rows || [];
  if (!rows.length) return `${card.label} has no tagged version yet, so its record is still blank.`;
  const all = rows.reduce((a, r) => ({ commits: a.commits + (r.tokens?.taskCommits ?? r.commits), tagged: a.tagged + (r.tokens?.counted || 0), tokens: a.tokens + (r.tokens?.sum || 0), churn: a.churn + r.churn }), { commits: 0, tagged: 0, tokens: 0, churn: 0 });
  const top = kindsOf(card)[0];
  if (!all.tagged) return `None of the ${all.commits} commit${all.commits === 1 ? '' : 's'} behind ${card.label}'s tagged version${rows.length > 1 ? 's' : ''} carry a token estimate: ${num(all.churn)} lines of churn arrived with no token record.`;
  const per = Math.round(all.tokens / Math.max(1, all.churn) * 10) / 10;
  return `${all.tagged} of ${all.commits} commits carry token estimates: ${num(all.tokens)}${all.tagged < all.commits ? '+' : ''} tokens, ${per} per changed line.${top ? ` Top kind: ${top[0]} (${top[1]}).` : ''}`;
}

// Two-tone mascots for the cartoon box (inline, no external assets).
const MASCOTS = {
  claude: '<path d="M23 30h50l8 12v30L68 84H28L15 72V42z"/><path class="m2" d="M28 26h40l9 12H19zM30 42h36v30H30z"/><path d="M36 50h8v8h-8zM54 50h8v8h-8zM40 66h18v4H40z"/>',
  codex: '<path d="M17 40h62v32L68 84H28L17 72z"/><path class="m2" d="M20 35h56l-8-17H34zM29 45h38v26H29z"/><path d="M34 51h8v8h-8zM54 51h8v8h-8zM40 66h16v4H40z"/>',
  cerebras: '<path d="M48 12l29 18v32L48 85 19 62V30z"/><path class="m2" d="M48 20l22 14v24L48 76 26 58V34z"/><path d="M32 35h32v9H32zM36 48h9v9h-9zM51 48h9v9h-9zM38 63h20v5H38z"/>',
  kiro: '<path d="M20 35c0-16 12-25 28-25s28 9 28 25v45l-10-7-9 8-9-8-9 8-9-8-10 7z"/><path class="m2" d="M28 36c0-12 8-18 20-18s20 6 20 18v28l-7-5-7 6-6-6-6 6-7-6-7 5z"/><path d="M35 39h8v9h-8zM53 39h8v9h-8zM39 56h18v5H39z"/>',
  gemini: '<path d="M22 28h52l7 10v32l-9 12H26L15 70V38z"/><path class="m2" d="M26 24h44l7 10H19zM30 40h36v28H30z"/><path d="M38 48h6v6h-6zM52 48h6v6h-6zM42 60h12v3H42z"/>',
};
const mascot = name => `<svg viewBox="0 0 96 96" class="mascot ${esc(name)}-mascot" aria-hidden="true">${MASCOTS[name] || MASCOTS.kiro}</svg>`;

const minutes = v => (Number.isFinite(v) ? `${(v / 60).toFixed(1)} min` : 'N/A');
const tokensText = v => (Number.isFinite(v) ? v.toLocaleString('en-US') : 'N/A');

/** Frozen experiment evidence (unchanged wording from the earlier board). */
export function renderExperimentEvidence(result) {
  return `<div class="evidence">
    <p><strong>${esc(result.status)}</strong> · ${esc(result.runNote || 'medium effort · first pass')}</p>
    <p>Active: ${minutes(result.activeSeconds)} · Wall: ${minutes(result.wallSeconds)}</p>
    ${result.timeNote ? `<p>${esc(result.timeNote)}</p>` : ''}
    <p>Tokens estimated: ${result.estimatedTokensRange ? result.estimatedTokensRange.map(tokensText).join('–') : tokensText(result.estimatedTokens)} · Provider total: ${tokensText(result.actualTokens)}</p>
    ${result.tokensNote ? `<p>${esc(result.tokensNote)}</p>` : ''}
    ${result.usageBreakdown ? `<p>Input: ${tokensText(result.usageBreakdown.input_tokens)} · Cache write: ${tokensText(result.usageBreakdown.cache_creation_input_tokens)} · Cache read: ${tokensText(result.usageBreakdown.cache_read_input_tokens)} · Output: ${tokensText(result.usageBreakdown.output_tokens)}</p>` : ''}
    <p>Prepared: ${esc(String(result.preparedSha).slice(0, 7))} · Result: ${esc(String(result.resultSha).slice(0, 7))}</p>
    ${result.postHocNote ? `<p>* ${esc(result.postHocNote)}</p>` : ''}
    ${result.metricsNote ? `<p>Stats: ${esc(result.metricsNote)}</p>` : ''}
    ${result.ruleChecks ? `<p>Targeted rule probes: ${result.ruleChecks.passed}/${result.ruleChecks.total} passed · Confirmed deviations: ${result.defects?.length || 0}</p>` : ''}
    <p>Independent gameplay: ${esc(result.gameplayStatus || 'Not evaluated')} · UX rating: N/A</p>
    ${result.summary ? `<p class="summary">${esc(result.summary)}</p>` : ''}
    <a href="${esc(result.evidenceUrl)}" target="_blank" rel="noreferrer">Results, limitations and evidence</a>
  </div>`;
}

const span = ms => (ms >= 2 * 3600_000 ? `${(ms / 3600_000).toFixed(1)} h` : `${(ms / 60_000).toFixed(1)} min`);

/** Tokens, time and commit-kind text from git for the whole branch (same text as the earlier board). */
export function renderProcessStats(process, legacy = false) {
  if (!process) return '<p>Process (git): N/A — commit history not available in this checkout.</p>';
  const kinds = Object.entries(process.kinds || {}).map(([kind, n]) => `${kind} ${n}`).join(', ');
  const s = process.first && process.last ? Date.parse(process.last) - Date.parse(process.first) : null;
  const sinceBase = process.baseTime && process.last ? Date.parse(process.last) - Date.parse(process.baseTime) : null;
  const tokenText = process.tokensEst === null
    ? `Tokens: N/A — ${legacy ? 'commits predate the token conventions; no usage was recorded' : 'no token record (<tokens>_, [tokens-est:N] or [~Nk tokens]) on these commits'}`
    : `Tokens (commit tags, author estimates): ${process.tokensEst.toLocaleString('en-US')} over ${process.taggedCommits}/${process.commits} commits${process.taggedCommits < process.commits ? ' (lower bound)' : ''}`;
  const timeText = s === null ? 'Time: N/A'
    : process.commits > 1
      ? `Commit span: ${span(s)} first→last; ${span(sinceBase)} from base ${process.base}`
      : `Single commit, ${span(sinceBase)} after base ${process.base} (upper bound; includes idle time)`;
  return `<p>Process (git ${esc(process.base)}..): ${process.commits} commits · ${esc(tokenText)}</p>
    <p>${esc(timeText)} · Kinds: ${esc(kinds || 'N/A — untagged')}</p>`;
}

function themeStyle(theme = {}) {
  const t = { primary: '#0b2c48', secondary: '#f3df9e', accent: '#d6ad38', text: '#ffffff', accentText: '#111111', ...theme };
  return `--p:${t.primary};--s:${t.secondary};--a:${t.accent};--t:${t.text};--at:${t.accentText}`;
}

export function renderCard(card) {
  const n = String(card.cardNumber || 0).padStart(2, '0');
  const method = METHOD_LABEL[card.method] || card.method || 'N/A';
  const rows = card.rows || [];
  const exp = card.experiment;
  const deployable = card.deployable !== false;
  const url = deployable ? card.url : null;
  const debutYear = rows[0]?.date ? `'${String(rows[0].date).slice(2, 4)}` : 'NEW';
  const phone = card.shots?.phone;
  const process = card.process;
  const firstDate = rows[0]?.first || process?.first;
  const lastDate = process?.last || rows.at(-1)?.last;
  const naNotes = rows.flatMap(r => Object.entries(r.naReasons || {}).map(([k, why]) => `${r.sha7} ${(STATS.find(s => s.key === k) || { abbr: k }).abbr}: ${why}`));
  const shotLinks = ['phone', 'desktop'].filter(v => card.shots?.[v]).map(v => `<a href="${esc(card.shots[v])}" target="_blank" rel="noreferrer">${v}</a>`).join(' · ');
  const tip = card.commit ? String(card.commit).slice(0, 7) : null;
  return `<div class="slide">
<article class="tcard" id="card-${esc(card.deployBranch)}" data-card="${esc(card.deployBranch)}" style="${themeStyle(card.theme)}" aria-label="${esc(card.label)} card">
 <div class="side side-front">
  <section class="face front" aria-label="Card front">
   <span class="corner c-tr" aria-hidden="true"></span><span class="corner c-bl" aria-hidden="true"></span>
   <div class="photo">
    ${phone ? `<img class="art" src="${esc(phone)}" alt="${esc(card.label)} game at iPhone portrait size" loading="lazy" decoding="async"/>` : `<div class="art no-art">No screenshot yet</div>`}
    <div class="team" style="--tl:${Math.max(4, String(card.team || card.tool).length)}" aria-hidden="true">${esc(card.team || card.tool)}</div>
    <div class="maker" aria-hidden="true">cardbrdbx</div>
    <div class="rookie" title="Year of the first tagged version"><b>${esc(debutYear)}</b><small>${rows.length > 1 ? `${rows.length} TAGS` : 'DEBUT'}</small></div>
    <div class="plate"><h2 style="--pl:${Math.max(12, `${card.model} • ${method}`.length)}">${esc(card.model)} <span>• ${esc(method.toUpperCase())}</span></h2></div>
   </div>
   <footer class="front-foot">
    <span class="no">No. ${n}</span>
    ${url ? `<a class="site" href="${esc(url)}" target="_blank" rel="noreferrer">${esc(shortHost(url))}</a>` : '<span class="site">not deployed</span>'}
    <button type="button" class="flip" aria-label="Flip ${esc(card.label)} card to the back">Flip ↻</button>
   </footer>
  </section>
 </div>
 <div class="side side-back">
  <section class="face back" aria-label="Card back">
   <header class="bk-head">
    <div class="bk-num">${n}</div>
    <div class="bk-bio">
     <span><b>METHOD:</b> ${esc(method)}</span><span><b>MODEL:</b> ${esc(card.model)}</span><span><b>TOOL:</b> ${esc(card.tool)}</span><span><b>LANG:</b> ${esc(card.language || 'N/A')}</span>
     <span><b>BRANCH:</b> ${esc(card.branch)}</span><span><b>FIRST COMMIT:</b> ${esc(day(firstDate))}</span><span><b>LAST:</b> ${esc(day(lastDate))}</span>${tip ? `<span><b>CARD TIP:</b> <code>${esc(tip)}</code></span>` : ''}
    </div>
    <h3 class="bk-name" style="--nl:${Math.max(14, `${card.label} • ${method}`.length)}">${esc(card.label)} <span>• ${esc(method.toUpperCase())}</span></h3>
   </header>
   <h4 class="bk-title">Complete Tagged-Version Record</h4>
   <div class="record-wrap" tabindex="0" role="region" aria-label="${esc(card.label)} stats by tag">${renderStatTable(rows)}<div class="bands">${renderStatBands(rows)}</div></div>
   <p class="legend">Rows: one per tag, oldest first; each covers the commits since the previous tag (first row: since the fork from main). — = N/A (hover for why) · * = post-hoc value · † = lower bound: some commits have no token record.</p>
   ${tokenNotes(rows)}
   <div class="bk-bottom">
    ${scoreboard(card)}
    <div class="cartoon">${mascot(card.mascot)}<p>${esc(triviaFact(card))}</p></div>
   </div>
   <details class="notes"><summary>Lab notes &amp; evidence</summary>
    ${exp ? renderExperimentEvidence(exp) : '<p>Legacy collector: some quality and UX values are heuristics and are not directly comparable with the experiment measurements.</p>'}
    ${renderProcessStats(process, !exp)}
    ${naNotes.length ? `<p>N/A: ${esc(naNotes.join('; '))}</p>` : ''}
    <p>Screens: ${shotLinks || 'N/A — none captured yet'}</p>
   </details>
   <footer class="back-foot">
    ${url ? `<a class="open" href="${esc(url)}" target="_blank" rel="noreferrer">OPEN APP →</a>` : `<span class="open">${exp && !deployable ? 'Not deployable — see evidence' : 'not deployed'}</span>`}
    <button type="button" class="flip" aria-label="Flip ${esc(card.label)} card to the front">Flip ↻</button>
   </footer>
  </section>
 </div>
</article>
</div>`;
}

// Orientation picks the side on EVERY device: portrait = the FRONT block, landscape = the BACK block.
// They are two separate blocks with their own layouts; CSS only chooses which one is displayed (nothing is reshaped).
const LANDSCAPE_COMMON = `
 .tcard .side-front{display:none;max-width:440px;margin:0 auto}
 .tcard .side-back{display:block;aspect-ratio:auto}
 .back{position:relative;inset:auto;overflow:visible;font-size:11px}
 .record.wide{display:table}
 .bands{display:none}
`;
// Short landscape screens (phones turned sideways): one full-viewport back per swipe.
const PHONE_LANDSCAPE_RULES = `
 .board{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:12px;padding:0 4px 8px;grid-template-columns:none}
 .slide{flex:0 0 calc(100vw - 32px);scroll-snap-align:center;height:calc(100svh - 44px)}
 .tcard{height:100%}
 .tcard .side-back{height:100%}
 .tcard .side-front{width:auto;height:100%;aspect-ratio:5/7}
 .back{position:absolute;inset:0;overflow-y:auto;padding:5px 7px 4px}
 .record-wrap{max-height:62%}
 header.page-head{margin-bottom:4px}
 header.page-head p{display:none}
 .flip-all{display:none}
`;
// Tall-enough landscape windows (desktops, tablets): each back is one wide card spanning the row.
const DESKTOP_LANDSCAPE_RULES = `
 .slide{grid-column:1 / -1;justify-self:center;width:100%;max-width:1320px}
 .slide:has(.tcard[data-side="front"]){grid-column:auto;max-width:none}
 .record-wrap{max-height:none}
`;
// Manual overrides (desktop toggle / per-card flip) set data-side; they beat the orientation default in either orientation.
const FORCED_SIDE_RULES = `
.tcard[data-side="front"] .side-front{display:block}
.tcard[data-side="front"] .side-back{display:none}
.tcard[data-side="back"] .side-front{display:none}
.tcard[data-side="back"] .side-back{display:block}
`;

export const CARD_CSS = `
*{box-sizing:border-box;margin:0;padding:0}
:root{--yel:#f4d33f;--yel2:#f9e37a;--ink:#17130b;--maroon:#8e1b2b;--sans:"Arial Narrow","Helvetica Neue",Arial,sans-serif;--slab:Rockwell,"Roboto Slab",Georgia,serif;--impact:Impact,"Arial Black","Arial Narrow",sans-serif}
body{font-family:var(--sans);background:#20242c radial-gradient(circle at 20% 0,#3a4150,#191c22 70%);color:#f3f3f3;min-height:100vh;padding:16px 12px}
main{max-width:1400px;margin:0 auto}
header.page-head{text-align:center;margin-bottom:14px}header.page-head h1{font:900 13px/1.2 var(--sans);letter-spacing:4px;text-transform:uppercase;color:#f4d33f}
header.page-head p{font-size:11px;color:#c9ccd3;margin-top:4px}
.board{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:26px 22px;align-items:start}
.slide{min-width:0}
.tcard{position:relative;width:100%;color:var(--ink)}
/* TWO DISTINCT SIDES per card, each with its own layout. Portrait card = front (5:7). The back is its own block. */
.side{position:relative;width:100%;container-type:inline-size}
.side-front{aspect-ratio:5/7}
.side-back{display:none;aspect-ratio:5/7}
.face{position:absolute;inset:0;border-radius:10px;overflow:hidden;box-shadow:0 10px 24px rgba(0,0,0,.45)}
@keyframes side-in{from{transform:perspective(1400px) rotateY(-90deg);opacity:0}to{transform:none;opacity:1}}
.side.swap{animation:side-in .45s cubic-bezier(.2,.7,.2,1)}
/* FRONT: halftone border fading accent -> primary -> secondary, solid corner blocks, bevelled photo window */
.front{background:radial-gradient(circle at 50% 50%,rgba(0,0,0,.2) 0 34%,transparent 36%) 0 0/7px 7px,linear-gradient(165deg,var(--a) 0%,var(--p) 52%,var(--s) 100%);padding:6.5% 6.5% 0;display:flex;flex-direction:column}
.corner{position:absolute;width:18%;height:12%}.c-tr{top:0;right:0;background:var(--s);border-bottom-left-radius:2px}.c-bl{bottom:0;left:0;background:var(--a)}
.photo{position:relative;flex:1;min-height:0;border-style:solid;border-width:6px 6px 6px 6px;border-color:var(--a) #6f6f73 #6f6f73 var(--a);background:#222;box-shadow:0 0 0 2px var(--ink)}
.photo .art{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 0}
.no-art{display:grid;place-items:center;color:#ddd;font-weight:900;letter-spacing:1px}
.team{position:absolute;left:4%;top:2%;max-width:78%;font:italic 900 min(13cqw,calc(64cqw / var(--tl) / .56),56px)/.9 var(--impact);letter-spacing:.5px;color:var(--a);-webkit-text-stroke:1.5px var(--ink);text-shadow:3px 3px 0 var(--ink);transform:rotate(-4deg) skewX(-8deg);transform-origin:left top;text-transform:uppercase;white-space:nowrap;overflow:visible}
.maker{position:absolute;right:4%;top:3%;font:italic 900 13px/1 var(--sans);color:#fff;text-shadow:1px 1px 0 var(--ink),-1px -1px 0 var(--ink);letter-spacing:.5px}
.rookie{position:absolute;left:3%;bottom:15%;width:54px;height:54px;display:grid;place-content:center;text-align:center;border-radius:50%;background:#fffbe6;color:var(--ink);border:3px solid var(--ink);box-shadow:2px 2px 0 var(--ink);transform:rotate(-10deg)}
.rookie b{font:900 18px/1 var(--impact);color:var(--p);-webkit-text-stroke:.4px var(--ink)}.rookie small{font:900 8px/1 var(--sans);letter-spacing:.5px}
.plate{position:absolute;right:-3%;bottom:3%;width:84%;background:var(--a);color:var(--at);border:3px solid var(--ink);transform:skewX(-14deg);box-shadow:3px 3px 0 var(--ink);padding:5px 12px}
.plate h2{transform:skewX(14deg);font:900 min(6.6cqw,calc(118cqw / var(--pl)),28px)/1.05 var(--sans);text-transform:uppercase;letter-spacing:.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.plate h2 span{font-size:.8em}
.front-foot{position:relative;z-index:1;display:flex;align-items:center;gap:8px;height:11%;min-height:34px;padding:0 1%;color:var(--t)}
.front-foot .no{font:900 12px var(--impact);background:var(--p);color:var(--t);padding:2px 6px;border:2px solid var(--ink)}
.front-foot .site{flex:1;min-width:0;font:700 10.5px var(--sans);color:var(--ink);background:rgba(255,255,255,.86);padding:3px 6px;border-radius:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-decoration:none}
.front-foot a.site:hover,.front-foot a.site:focus{text-decoration:underline}
.flip{font:900 11px var(--sans);letter-spacing:.5px;text-transform:uppercase;border:2px solid var(--ink);background:var(--p);color:var(--t);padding:5px 9px;border-radius:4px;cursor:pointer;box-shadow:2px 2px 0 var(--ink)}
.flip:focus-visible,.record-wrap:focus-visible,.back a:focus-visible,.front a:focus-visible{outline:3px solid #fff;outline-offset:2px;box-shadow:0 0 0 5px #000}
/* BACK: 1990-style yellow cardstock, number badge, bio lines, name box, record table */
.back{background:var(--yel) repeating-linear-gradient(0deg,rgba(120,90,0,.05) 0 1px,transparent 1px 4px);display:flex;flex-direction:column;overflow-y:auto;padding:8px 9px 6px;font-size:10px;border:5px solid var(--yel2);outline:1px solid #b89a1c;outline-offset:-9px}
.bk-head{position:relative;display:grid;grid-template-columns:auto 1fr;gap:2px 8px;align-items:start;padding-bottom:2px;border-bottom:3px solid var(--p)}
.bk-num{grid-row:1 / span 2;width:54px;height:54px;margin:0 2px;display:grid;place-items:center;font:900 21px/1 var(--impact);color:var(--t);background:var(--p);clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%);filter:drop-shadow(1px 1px 0 var(--ink))}
.bk-bio{display:flex;flex-wrap:wrap;gap:0 9px;font:700 8.6px/1.35 var(--sans);text-transform:uppercase;color:var(--ink);padding-top:2px}
.bk-bio span{white-space:nowrap}.bk-bio b{font-weight:900}.bk-bio code{font:700 9px ui-monospace,Menlo,Consolas,monospace;text-transform:none}
.bk-name{grid-column:2;background:#fffbe6;border:2px solid var(--ink);border-radius:12px;padding:2px 10px;font:900 min(5.4cqw,calc(132cqw / var(--nl)),24px)/1.15 var(--slab);color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bk-name span{color:var(--maroon)}
.bk-title{text-align:center;font:900 10.5px/1.2 var(--sans);letter-spacing:.6px;text-transform:uppercase;margin:5px 0 3px}
.record-wrap{overflow:auto;background:#fff6cf;border:1.5px solid var(--ink);flex:0 1 auto;min-height:0;-webkit-overflow-scrolling:touch}
.record.wide{display:none;font-size:clamp(5px,.8vw,11px)}.bands{display:grid;gap:3px}
.record caption{caption-side:top;text-align:left;font:900 8.5px/1.2 var(--sans);text-transform:uppercase;letter-spacing:.5px;padding:2px 4px;background:var(--p);color:var(--t)}
.record.band{width:100%;font-size:9px}
.record{border-collapse:collapse;font:700 9.5px/1.2 var(--sans);font-stretch:condensed;letter-spacing:-.015em;white-space:nowrap;color:var(--ink);min-width:100%}
.record th,.record td{padding:.12em .18em;text-align:right;border-bottom:1px solid rgba(23,19,11,.25)}
.record thead th{position:sticky;top:0;background:var(--ink);color:var(--yel);font-weight:900;letter-spacing:-.01em;cursor:help}
.record .hash,.record thead th:first-child{position:sticky;left:0;text-align:left;background:#fff6cf;z-index:1;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:9.5px}
.record thead th:first-child{background:var(--ink);z-index:2}
.record .tagname{text-align:left;color:var(--maroon);font-weight:900}
.record .na{color:#6b5a1a}.record .qa-none{font-style:italic}
.record .qa-valid_observed_win{color:#0b6b2b;font-weight:900}.record .qa-build_failed,.record .qa-harness_error{color:#a1121e;font-weight:900}
.record tr.totals th,.record tr.totals td{border-top:2px solid var(--ink);font-weight:900;text-align:right}.record tr.totals th{text-align:left;background:#fff6cf;position:sticky;left:0}
.record tr.empty td{text-align:center;font-style:italic;padding:8px;white-space:normal}
.legend{font:italic 600 8px/1.3 var(--sans);margin:3px 0 4px;color:#3b3110}
.bk-bottom{flex:none;display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr);gap:6px;align-items:stretch;min-height:0}
.scoreboard{border:2px solid var(--ink);background:#fff6cf;padding:3px 4px;overflow:hidden}
.scoreboard h5{font:900 8.5px/1.1 var(--sans);text-transform:uppercase;background:var(--ink);color:var(--yel);padding:2px 4px;margin:-3px -4px 3px}
.scoreboard table{border-collapse:collapse;font:800 8.5px var(--sans);width:100%}.scoreboard th,.scoreboard td{padding:1px 2px;text-align:center;border-bottom:1px solid rgba(0,0,0,.2)}.scoreboard th:first-child{text-align:left}
.sb-empty{font:italic 8.5px var(--sans)}
.cartoon{display:grid;grid-template-columns:34px 1fr;gap:5px;align-items:center;border:2px solid var(--ink);border-radius:10px;background:#fffdf0;padding:4px}
.cartoon p{font:italic 700 8.2px/1.25 var(--slab);color:var(--ink)}
.mascot{width:34px;height:34px;fill:var(--ink)}.mascot .m2{fill:var(--p)}
.notes{margin-top:4px;font-size:8.5px;line-height:1.35;overflow:auto;min-height:0;flex:1 1 0}
.notes summary{cursor:pointer;font:900 9px var(--sans);text-transform:uppercase}
.notes p,.notes .evidence p{margin:2px 0;overflow-wrap:anywhere}.notes a{color:var(--maroon)}
.back-foot{display:flex;justify-content:space-between;align-items:center;gap:8px;padding-top:4px}
.back-foot .open{font:900 10px var(--sans);text-transform:uppercase;letter-spacing:.6px;color:var(--t);background:var(--p);border:2px solid var(--ink);padding:4px 9px;text-decoration:none;box-shadow:2px 2px 0 var(--ink)}
.back .flip{background:var(--ink);color:var(--yel)}
footer.page-footer{text-align:center;margin-top:16px;color:#aeb3bd;font-size:10px}
.hint-landscape{display:none}
.flip-all{display:none;margin:8px auto 0;font:900 12px var(--sans);letter-spacing:1px;text-transform:uppercase;border:2px solid #000;background:#f4d33f;color:#17130b;padding:7px 14px;border-radius:4px;cursor:pointer;box-shadow:2px 2px 0 #000}
.flip-all:focus-visible{outline:3px solid #fff;outline-offset:2px}
@media (hover:hover) and (pointer:fine){.flip-all{display:inline-block}}
@media (max-width:700px) and (orientation:portrait){
 body{padding:10px 0}.board{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:14px;padding:0 16px 10px;scrollbar-width:none}.board::-webkit-scrollbar{display:none}
 .slide{flex:0 0 min(calc(100vw - 40px),calc((100svh - 96px) * 5 / 7));scroll-snap-align:center}
 .hint-landscape{display:block}
}
@media (orientation:landscape){${LANDSCAPE_COMMON}}
@media (orientation:landscape) and (max-height:540px){${PHONE_LANDSCAPE_RULES}}
@media (orientation:landscape) and (min-height:541px){${DESKTOP_LANDSCAPE_RULES}}
${FORCED_SIDE_RULES}
@media (prefers-reduced-motion:reduce){.side.swap{animation:none}}
`;

export const CARD_JS = `(function(){
  // Portrait shows each card's FRONT block, landscape its BACK block: that choice lives in CSS (media queries).
  // Here we only record manual OVERRIDES in data-side (desktop toggle, per-card flip) and fit the record table to one row.
  var landscape=window.matchMedia('(orientation: landscape)');
  var cards=document.querySelectorAll('.tcard');
  var all=document.querySelector('.flip-all');
  function showsBack(card){var s=card.getAttribute('data-side');return s?s==='back':landscape.matches;}
  function faces(card){
    var back=showsBack(card);
    var f=card.querySelector('.front'),b=card.querySelector('.back');
    if(f){f.setAttribute('aria-hidden',String(back));if('inert' in f)f.inert=back;}
    if(b){b.setAttribute('aria-hidden',String(!back));if('inert' in b)b.inert=!back;}
  }
  function swapIn(card){
    var el=card.querySelector(showsBack(card)?'.side-back':'.side-front');
    if(!el)return;
    el.classList.remove('swap');void el.offsetWidth;el.classList.add('swap');
    el.addEventListener('animationend',function done(){el.classList.remove('swap');el.removeEventListener('animationend',done);});
  }
  function setSide(card,back,animate){
    if(back===landscape.matches)card.removeAttribute('data-side');else card.setAttribute('data-side',back?'back':'front');
    faces(card);
    if(animate)swapIn(card);
  }
  function updateButton(){
    if(!all)return;
    var every=cards.length>0;
    for(var i=0;i<cards.length;i++){if(!showsBack(cards[i])){every=false;break;}}
    all.setAttribute('aria-pressed',String(every));
    all.textContent=every?'Show fronts':'Show backs';
  }
  function key(){return 'cards-side-'+(landscape.matches?'l':'p');}
  function store(v){try{if(v)window.sessionStorage.setItem(key(),v);else window.sessionStorage.removeItem(key());}catch(e){}}
  function stored(){try{return window.sessionStorage.getItem(key());}catch(e){return null;}}
  function setAll(backs,save,animate){
    for(var i=0;i<cards.length;i++)setSide(cards[i],backs,animate);
    updateButton();fitSoon();
    if(save)store(backs===landscape.matches?null:(backs?'back':'front'));
  }
  // Fit every wide record table on ONE row: scale its font size so the whole table is as wide as its box.
  var MIN_FONT=4.5,MAX_FONT=12;
  function fit(wrap){
    var t=wrap.querySelector('table.record.wide');
    if(!t||!landscape.matches||!wrap.clientWidth)return;
    t.style.fontSize='';t.style.width='max-content';t.style.minWidth='0';
    var base=parseFloat(window.getComputedStyle(t).fontSize)||10;
    var natural=t.getBoundingClientRect().width;
    if(!natural){t.style.width='';t.style.minWidth='';return;}
    var avail=wrap.clientWidth-3;
    var size=Math.max(MIN_FONT,Math.min(MAX_FONT,base*avail/natural*0.985));
    t.style.fontSize=size+'px';t.style.width='100%';t.style.minWidth='100%';
    wrap.setAttribute('data-fit',size.toFixed(1));
  }
  function fitAll(){var w=document.querySelectorAll('.record-wrap');for(var i=0;i<w.length;i++)fit(w[i]);}
  var pending=0;
  function fitSoon(){if(pending)return;pending=window.requestAnimationFrame(function(){pending=0;fitAll();});}
  function sync(){
    for(var i=0;i<cards.length;i++){cards[i].removeAttribute('data-side');faces(cards[i]);}
    var s=stored();
    if(s)setAll(s==='back',false,false);else updateButton();
    fitSoon();
  }
  if(landscape.addEventListener)landscape.addEventListener('change',sync);else if(landscape.addListener)landscape.addListener(sync);
  window.addEventListener('orientationchange',function(){setTimeout(sync,60);});
  window.addEventListener('resize',fitSoon);
  if(window.ResizeObserver){var ro=new window.ResizeObserver(fitSoon);var wraps=document.querySelectorAll('.record-wrap');for(var r=0;r<wraps.length;r++)ro.observe(wraps[r]);}
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fitSoon);
  function flip(card){
    setSide(card,!showsBack(card),true);updateButton();fitSoon();
    var btn=card.querySelector(showsBack(card)?'.side-back .flip':'.side-front .flip');
    if(btn&&document.activeElement&&card.contains(document.activeElement))btn.focus({preventScroll:true});
  }
  for(var i=0;i<cards.length;i++)(function(card){
    card.addEventListener('click',function(e){
      var t=e.target;
      if(t.closest('.flip')){flip(card);return;}
      if(t.closest('a,summary,details,.record-wrap,.scoreboard'))return;
      if(window.getSelection&&String(window.getSelection()).length)return;
      flip(card);
    });
  })(cards[i]);
  if(all)all.addEventListener('click',function(){setAll(all.getAttribute('aria-pressed')!=='true',true,true);});
  sync();
})();`;

export function renderBoard(cards, { generatedAt = new Date().toISOString() } = {}) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1.0"/>
<title>Category Solitaire - Branch Variants</title>
<style>${CARD_CSS}</style>
</head>
<body>
<main>
  <header class="page-head">
    <h1>Category Solitaire &middot; Branch Variants</h1>
    <button type="button" class="flip-all" aria-pressed="false" aria-controls="card-board">Show backs</button>
    <p>Each card is one app branch. Portrait shows the front; landscape shows the back, one row per tagged version (turn your phone sideways, or make the window wider than it is tall). Flip any card with its button or a tap.</p>
  </header>
  <section class="board" aria-label="App branch trading cards" id="card-board">
${cards.map(renderCard).join('\n')}
  </section>
  <footer class="page-footer">Data as of ${esc(String(generatedAt).slice(0, 10))} · stats per tag are cached on main (state/cards-state.json)</footer>
</main>
<script>${CARD_JS}</script>
</body>
</html>`;
}
