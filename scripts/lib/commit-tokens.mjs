// The one parser for token estimates in commit messages. Used by the card builder (scripts/cards/build-card-data.mjs),
// the board's process stats (scripts/deploy-amplify-board.mjs), the deploy history (scripts/qa-history.mjs), the QA
// watcher's range report (scripts/qa/card-branches.mjs) and the coverage check (scripts/cards/check-token-coverage.mjs).
// The commit-msg hook (scripts/hooks/commit-msg) is a self-contained copy of checkSubject(); tests keep them in step.
//
// Formats read from a commit (subject unless noted), in precedence order. The first VALID one wins and the others are
// ignored, so a commit is never counted twice; a second valid value that disagrees adds a warning.
//   1. tokens-est     `[tokens-est:N]` / `[tokens-est:unknown]` anywhere in the subject (explicit bracket form)
//   2. crew-estimate  `[~Nk tokens]` / `[~N tokens]` (Kiro Crew pipeline style; `1.5k` allowed here)
//   3. underscore     `<tokens>_<description>` at the start: `12000_x`, `12,000_x`, `12k_x`, `0_x`, `unknown_x`
//                     (the standard in AGENTS.md since 2026-12; Gemini's June commits already used it)
//   4. trailer        a `Tokens: N` line in the body (only when the caller passes the body)
// N is the estimate for THAT commit alone (never a running total), so a range total is the plain sum.
// Unparseable values (`12000_` with no description, `1.5k_x`, negative or absurd numbers, `[tokens-est:abc]`) are
// NOT summed: the commit counts as missing and a warning says why.
// Merge commits (more than one parent, or a `Merge ...` subject when parents are unknown) are infrastructure, not
// tasks: they are excluded from the sum and from the missing count.

/** Bump when parsing changes: cached card rows store it and recompute their token fields once when it differs. */
export const TOKEN_PARSER_VERSION = 2;
/** A single commit claiming more than this is treated as a typo, not summed. */
export const MAX_COMMIT_TOKENS = 2_000_000;
export const SOURCES = ['tokens-est', 'crew-estimate', 'underscore', 'trailer', 'none'];
export const SOURCE_LABELS = {
  'tokens-est': '[tokens-est:N]', 'crew-estimate': '[~Nk tokens]', underscore: '<tokens>_<description>', trailer: 'Tokens: trailer', none: 'no token record',
};

const MERGE_SUBJECT = /^Merge (pull request #\d+ |branch(es)? |remote-tracking branch |tag |commit |[0-9a-f]{7,40} )/;

export function isMergeCommit(subject, parents) {
  if (Array.isArray(parents) && parents.length) return parents.length > 1;
  return MERGE_SUBJECT.test(String(subject || ''));
}

/** '12000' | '12,000' | '12k' (| '1.5k' when allowDecimalK) -> { value } or { error }. */
function parseAmount(raw, { allowDecimalK = false } = {}) {
  const s = String(raw).trim();
  const m = s.match(/^(\d+(?:\.\d+)?|\d{1,3}(?:,\d{3})+)(k)?$/i);
  if (!m) return { error: /^[-+]/.test(s) ? `negative or signed value "${s}"` : `not a number "${s}"` };
  const [, digits, k] = m;
  if (digits.includes('.') && !(k && allowDecimalK)) return { error: `decimal value "${s}"` };
  const value = Math.round(Number(digits.replace(/,/g, '')) * (k ? 1000 : 1));
  if (!Number.isFinite(value)) return { error: `not a number "${s}"` };
  if (value > MAX_COMMIT_TOKENS) return { error: `absurd value ${value.toLocaleString('en-US')} (> ${MAX_COMMIT_TOKENS.toLocaleString('en-US')} for one commit)` };
  return { value };
}

const unknownWord = s => /^unknown$/i.test(String(s).trim());

/** Each format's reading of a message: [{ source, tokens, unknown } | { source, error }]. */
function readings(subject, body) {
  const out = [];
  const s = String(subject || '');
  const est = s.match(/\[tokens-est:\s*([^\]]*)\]/i);
  if (est) out.push(unknownWord(est[1]) ? { source: 'tokens-est', tokens: null, unknown: true } : { source: 'tokens-est', ...amount(est[1]) });
  const crew = s.match(/\[~\s*([^\]\s]+)\s*tokens?\]/i);
  if (crew) out.push({ source: 'crew-estimate', ...amount(crew[1], { allowDecimalK: true }) });
  const und = s.match(/^\s*([-+]?[0-9][0-9.,]*k?|unknown)_(.*)$/i);
  if (und) {
    const desc = und[2].replace(/\[[^\]]*\]/g, '').trim();
    if (!desc) out.push({ source: 'underscore', error: `"${und[1]}_" has no description` });
    else if (unknownWord(und[1])) out.push({ source: 'underscore', tokens: null, unknown: true });
    else out.push({ source: 'underscore', ...amount(und[1]) });
  }
  const trailer = String(body || '').match(/^Tokens:\s*(\S+)\s*$/im);
  if (trailer) out.push(unknownWord(trailer[1]) ? { source: 'trailer', tokens: null, unknown: true } : { source: 'trailer', ...amount(trailer[1]) });
  return out;
}

function amount(raw, opts) {
  const r = parseAmount(raw, opts);
  return r.error ? { error: r.error } : { tokens: r.value, unknown: false };
}

/**
 * One commit -> { tokens: number|null, source: 'tokens-est'|'crew-estimate'|'underscore'|'trailer'|'none', isMerge,
 *                 unknown: boolean (author declared unknown), warnings: string[] }.
 */
export function parseCommitTokens(subject, { body = '', parents } = {}) {
  const isMerge = isMergeCommit(subject, parents);
  const all = readings(subject, body);
  const warnings = all.filter(r => r.error).map(r => `unparseable ${SOURCE_LABELS[r.source]}: ${r.error}`);
  const valid = all.filter(r => !r.error);
  const win = valid[0];
  if (!win) return { tokens: null, source: 'none', isMerge, unknown: false, warnings };
  for (const other of valid.slice(1)) {
    if (other.tokens !== win.tokens) warnings.push(`${SOURCE_LABELS[other.source]} (${other.unknown ? 'unknown' : other.tokens}) ignored; ${SOURCE_LABELS[win.source]} wins`);
  }
  return { tokens: win.unknown ? null : win.tokens, source: win.source, isMerge, unknown: Boolean(win.unknown), warnings };
}

/**
 * Token summary over commits [{ sha, subject, body?, parents? }] (each sha counted once):
 *   sum (null if no commit has a number), counted (commits with a number), missing (non-merge commits without one;
 *   includes declared unknowns), unknown (of missing: declared unknown), merges (excluded), taskCommits (non-merge),
 *   sources { 'tokens-est': n, ..., none } over non-merge commits (unknown/unparseable -> none), lowerBound (sum is a lower bound: missing > 0),
 *   missingShas, warnings [{ sha7, subject, message }], parser (TOKEN_PARSER_VERSION).
 */
export function summarizeTokens(commits) {
  const unique = [...new Map((commits || []).map(c => [c.sha, c])).values()];
  const t = { sum: null, counted: 0, missing: 0, unknown: 0, merges: 0, taskCommits: 0, sources: {}, lowerBound: false, missingShas: [], warnings: [], parser: TOKEN_PARSER_VERSION };
  let sum = 0;
  for (const c of unique) {
    const p = parseCommitTokens(c.subject, { body: c.body, parents: c.parents });
    const sha7 = String(c.sha || '').slice(0, 7);
    for (const message of p.warnings) t.warnings.push({ sha7, subject: String(c.subject).slice(0, 80), message });
    if (p.isMerge) { t.merges += 1; continue; }
    t.taskCommits += 1;
    // Source mix counts where NUMBERS came from; declared-unknown and unparseable commits count as 'none'.
    const key = typeof p.tokens === 'number' ? p.source : 'none';
    t.sources[key] = (t.sources[key] || 0) + 1;
    if (typeof p.tokens === 'number') { sum += p.tokens; t.counted += 1; } else {
      t.missing += 1;
      if (p.unknown) t.unknown += 1;
      t.missingShas.push(sha7);
    }
  }
  t.sum = t.counted ? sum : null;
  t.lowerBound = t.counted > 0 && t.missing > 0;
  return t;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "10 [tokens-est:N], 3 no token record" (task commits only). */
export function sourceMixText(t) {
  const parts = SOURCES.filter(s => t.sources?.[s]).map(s => `${t.sources[s]} ${SOURCE_LABELS[s]}`);
  return parts.join(', ') || 'no commits';
}

/** Plain-language coverage: "6 of 16 commits have no token record (1 merge commit not counted)". */
export function coverageText(t) {
  const merges = t.merges ? ` (${plural(t.merges, 'merge commit')} not counted)` : '';
  if (!t.taskCommits) return `no task commits${merges}`;
  const unknown = t.unknown ? `, ${t.unknown} marked unknown` : '';
  if (!t.missing) return `all ${plural(t.taskCommits, 'commit')} have a token record${merges}`;
  return `${t.missing} of ${plural(t.taskCommits, 'commit')} ${t.missing === 1 ? 'has' : 'have'} no token record${unknown}${merges}`;
}

// ---- Conformance (commit-msg hook and QA watcher). Keep scripts/hooks/commit-msg in step with these patterns. ----
export const STANDARD_SUBJECT = /^(?:[0-9]+|unknown)_[a-z0-9]+(?:[._-][a-z0-9]+)*(?: \[[^\]]+\])*$/;
export const LEGACY_SUBJECT = /\[tokens-est:(?:[0-9]+|unknown)\]|\[~[0-9]+(?:\.[0-9]+)?k? tokens?\]/i;
export const EXEMPT_SUBJECT = /^(?:Merge |Revert "|fixup! |squash! |amend! )/;
export const FORMAT_HELP = 'Start the subject with <tokens>_<description>: tokens = your estimate for THIS commit\'s task alone '
  + '(digits only, include sub-agents; unknown_ if you cannot estimate), description = lowercase words joined by _ or -, '
  + 'optional [kind:...] and [skip ci] after it. Example: 12000_add_hint_button [kind:feature]. '
  + 'The older [tokens-est:N] form (and the crew\'s [~Nk tokens]) is still accepted.';

/** { ok, why } for one commit subject under the AGENTS.md standard. */
export function checkSubject(subject) {
  const s = String(subject || '').trim();
  if (EXEMPT_SUBJECT.test(s)) return { ok: true, why: 'exempt (merge/revert/fixup/squash)' };
  if (LEGACY_SUBJECT.test(s)) return { ok: true, why: 'older [tokens-est:N] / [~Nk tokens] form (backward compatible)' };
  if (STANDARD_SUBJECT.test(s)) {
    const n = s.match(/^([0-9]+)_/);
    if (n && Number(n[1]) > MAX_COMMIT_TOKENS) return { ok: false, why: `token count ${n[1]} is not plausible for one commit` };
    return { ok: true, why: 'standard <tokens>_<description>' };
  }
  if (/^[-+]?[0-9][0-9.,]*k?_/i.test(s)) return { ok: false, why: 'token prefix must be plain digits (no commas, k, decimals or sign) followed by a lowercase description' };
  return { ok: false, why: 'no <tokens>_ prefix' };
}
