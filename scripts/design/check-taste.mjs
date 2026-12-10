#!/usr/bin/env node
/**
 * check-taste.mjs: a fast design-taste scanner for the Plansy monorepo.
 *
 * Plain Node 22, ES modules, no dependencies. It reads source files line by
 * line and counts places where the code breaks the design rules. It does not
 * parse code, so a few false positives are expected. It is meant to be quick
 * (well under 5 seconds over `apps packages`).
 *
 * Usage:
 *   node scripts/design/check-taste.mjs [--strict] [--json] <paths...>
 *
 *   --strict   exit 1 when there is at least one hit (default exit is 0)
 *   --json     print {total, byRule, files:[{file, hits:[{line, rule, text}]}]}
 *   paths      files or folders to scan (default: apps packages)
 *
 * What it scans
 *   Extensions: .ts .tsx .js .jsx .mjs .css .astro .html  (.json is skipped).
 *   Skipped folders: node_modules, dist, .next, .expo, build, coverage,
 *   __snapshots__, __tests__, e2e, .git, .turbo.
 *   Skipped files: anything with "generated" in the file name, *.test.*,
 *   everything under scripts/design/, and the generated token copies
 *   packages/ui-native/src/v2/tokens.ts, packages/ui-web/src/v2/tokens.ts and
 *   packages/tokens/src/**.
 *   Comments are blanked before matching (// lines, block comments, HTML
 *   comments), so a rule word inside a comment is not a hit. Lines longer than
 *   2000 characters (minified) are skipped.
 *
 * The rules (one hit per rule per line)
 *   loop             Endless motion. Matches Animated.loop(, withRepeat(, a CSS
 *                    "animation" declaration that contains "infinite" (also on
 *                    continuation lines of a multi-line CSS declaration), and
 *                    animation-iteration-count: infinite.
 *   duration         A motion time that is not 120, 150, 180 or 240 ms. Checks
 *                    "duration: <n>" and "duration={<n>}" in JS (n is ms), and
 *                    the times inside CSS-style transition / animation values
 *                    (<n>ms or <n>s). In shorthand ("transition: opacity 200ms
 *                    ease 50ms") only the first time of each comma segment is
 *                    the duration; the second is a delay and is ignored.
 *                    "-delay" properties are ignored. Zero is ignored. Values
 *                    inside var(...) are ignored (so var(--motion-fast) is
 *                    fine). setTimeout is not checked. A line that also
 *                    contains the word "spinner" (any case) may use up to
 *                    1000 ms: the one allowed button spinner.
 *   glow             variant="glow", variant: "glow", tone="glow", kind="glow"
 *                    (also with {"glow"} braces, and single quotes).
 *   gradient-button  A gradient on a button. Matches a line that has
 *                    linear-gradient, GradientFill or LinearGradient AND the
 *                    word btn or button (any case) on the same line, or a
 *                    gradient line inside a CSS rule whose selector contains
 *                    btn or button (tracked in .css files and in <style>
 *                    blocks of .astro / .html files). Import / export-from
 *                    lines are ignored.
 *   uppercase        textTransform: "uppercase" (either quote) or
 *                    text-transform: uppercase.
 *   banned-copy      Words we no longer use, matched case-sensitively and only
 *                    when they sit inside a string literal or JSX / HTML text:
 *                    "Tonightly", "Tonight, sorted", "Source not recorded",
 *                    "Illustration: photos coming", "(fixture)".
 *                    "Tonightly" must stand alone: it is ignored inside code
 *                    names (useTonightly, TonightlyProvider) and lowercase
 *                    forms are never matched (@tonightly/, tonightly://,
 *                    app.tonightly, tonightly).
 *                    JSX text is guessed: text between > and <, or a line of
 *                    plain words with no code characters. This can miss or
 *                    over-match on odd formatting.
 *
 * Output
 *   Default: a table of rule and count, the top 15 files by hits (with a rule
 *   breakdown), and the total. --json prints the full list of hits instead.
 */

import fs from 'node:fs';
import path from 'node:path';

const RULES = ['loop', 'duration', 'glow', 'gradient-button', 'uppercase', 'banned-copy'];
const EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.css', '.astro', '.html']);
const SKIP_DIRS = new Set([
  'node_modules', 'dist', '.next', '.expo', 'build', 'coverage',
  '__snapshots__', '__tests__', 'e2e', '.git', '.turbo',
]);
const SKIP_PATH_PARTS = [
  '/scripts/design/',
  '/packages/tokens/src/',
];
const SKIP_PATH_ENDS = [
  '/packages/ui-native/src/v2/tokens.ts',
  '/packages/ui-web/src/v2/tokens.ts',
];
const ALLOWED_MS = new Set([120, 150, 180, 240]);
const SPINNER_MAX_MS = 1000;
const MAX_LINE = 2000;
const BANNED_PHRASES = [
  'Tonightly', 'Tonight, sorted', 'Source not recorded',
  'Illustration: photos coming', '(fixture)',
];

// ---------- arguments ----------

const argv = process.argv.slice(2);
const flags = new Set();
const inputs = [];
for (const a of argv) {
  if (a.startsWith('--')) flags.add(a);
  else inputs.push(a);
}
for (const f of flags) {
  if (f !== '--strict' && f !== '--json') {
    console.error(`check-taste: unknown flag ${f}`);
    console.error('Usage: node scripts/design/check-taste.mjs [--strict] [--json] <paths...>');
    process.exit(2);
  }
}
const STRICT = flags.has('--strict');
const AS_JSON = flags.has('--json');
if (inputs.length === 0) inputs.push('apps', 'packages');

// ---------- file walk ----------

function isSkippedFile(abs) {
  const posix = abs.split(path.sep).join('/');
  const base = path.posix.basename(posix);
  if (base.includes('generated')) return true;
  if (/\.test\./.test(base)) return true;
  if (SKIP_PATH_PARTS.some((p) => posix.includes(p))) return true;
  if (SKIP_PATH_ENDS.some((p) => posix.endsWith(p))) return true;
  return false;
}

function walk(abs, out) {
  let st;
  try {
    st = fs.lstatSync(abs);
  } catch {
    console.error(`check-taste: cannot read ${abs}`);
    return;
  }
  if (st.isSymbolicLink()) return;
  if (st.isDirectory()) {
    if (SKIP_DIRS.has(path.basename(abs))) return;
    let entries;
    try {
      entries = fs.readdirSync(abs, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.isDirectory() && SKIP_DIRS.has(e.name)) continue;
      walk(path.join(abs, e.name), out);
    }
    return;
  }
  if (!st.isFile()) return;
  if (!EXTENSIONS.has(path.extname(abs))) return;
  if (isSkippedFile(abs)) return;
  out.push(abs);
}

// ---------- line helpers ----------

const spaces = (n) => ' '.repeat(n);

/** Blank out comments on one line. `st.block` carries a block comment over lines. */
function stripComments(line, st, jsLike, markup) {
  let out = '';
  let quote = null;
  let i = 0;
  const len = line.length;
  while (i < len) {
    if (st.block) {
      const idx = line.indexOf(st.end, i);
      if (idx < 0) {
        out += spaces(len - i);
        i = len;
      } else {
        out += spaces(idx + st.end.length - i);
        i = idx + st.end.length;
        st.block = false;
      }
      continue;
    }
    const c = line[i];
    if (quote) {
      out += c;
      if (c === '\\' && i + 1 < len) {
        out += line[i + 1];
        i += 2;
        continue;
      }
      if (c === quote) quote = null;
      i++;
      continue;
    }
    if (c === '"' || c === '`' || (c === "'" && !/[A-Za-z]/.test(line[i - 1] || ' '))) {
      quote = c;
      out += c;
      i++;
      continue;
    }
    if (c === '/' && line[i + 1] === '*') {
      st.block = true;
      st.end = '*/';
      out += '  ';
      i += 2;
      continue;
    }
    if (markup && line.startsWith('<!--', i)) {
      st.block = true;
      st.end = '-->';
      out += spaces(4);
      i += 4;
      continue;
    }
    if (jsLike && c === '/' && line[i + 1] === '/' && line[i - 1] !== ':') {
      out += spaces(len - i);
      break;
    }
    out += c;
    i++;
  }
  return out;
}

/** Is position `pos` of `code` inside a '...', "..." or `...` string? */
function inStringAt(code, pos) {
  let quote = null;
  for (let i = 0; i < pos; i++) {
    const c = code[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === '`' || (c === "'" && !/[A-Za-z]/.test(code[i - 1] || ' '))) {
      quote = c;
    }
  }
  return quote !== null;
}

/** Best guess that `pos` sits in JSX / HTML text rather than code. */
function inMarkupTextAt(code, pos, phrase) {
  const lastGt = code.lastIndexOf('>', pos);
  const lastLt = code.lastIndexOf('<', pos);
  if (lastGt > lastLt && !code.slice(lastGt + 1, pos).includes('{')) return true;
  const rest = code.slice(0, pos) + code.slice(pos + phrase.length);
  return !/[=;{}<>`]|\(|\)/.test(rest);
}

/** Split on commas that are not inside parentheses. */
function splitTopLevel(s) {
  const parts = [];
  let depth = 0;
  let cur = '';
  for (const c of s) {
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    if (c === ',' && depth === 0) {
      parts.push(cur);
      cur = '';
    } else cur += c;
  }
  parts.push(cur);
  return parts;
}

const TIME_RE = /(?<![\w#.-])(\d*\.?\d+)(ms|s)(?![\w-])/g;

function timesIn(text) {
  const out = [];
  for (const m of text.matchAll(TIME_RE)) {
    out.push(m[2] === 's' ? Number(m[1]) * 1000 : Number(m[1]));
  }
  return out;
}

const DECL_RE = /(?<![\w-])(transition|animation)(-duration|-delay)?\s*:\s*([^;{}]*)/g;
const JS_DURATION_RE = /(?<![\w-])duration\s*[:=]\s*\{?\s*(\d+(?:\.\d+)?)(?![\d.])(?!\s*(?:ms|s)\b)/g;
const GRADIENT_RE = /linear-gradient|GradientFill|LinearGradient/;
const BUTTON_RE = /btn|button/i;
const GLOW_RE = /\b(?:variant|tone|kind)\s*(?::|=)\s*\{?\s*["']glow["']/;
const UPPER_RE = /textTransform\s*:\s*["']uppercase["']|text-transform\s*:\s*uppercase/;

// ---------- per-file scan ----------

function scanFile(abs) {
  let text;
  try {
    text = fs.readFileSync(abs, 'utf8');
  } catch {
    return [];
  }
  const ext = path.extname(abs);
  const cssFile = ext === '.css';
  const markup = ext === '.astro' || ext === '.html';
  const jsLike = !cssFile && !markup;
  const jsxLike = ext === '.tsx' || ext === '.jsx' || markup;
  const lines = text.split('\n');
  const hits = [];
  const cstate = { block: false, end: '*/' };

  // CSS rule tracking, for the "selector contains btn/button" gradient check.
  let inStyle = cssFile;
  const selStack = [];
  let pendingSel = '';
  // Multi-line CSS declaration tracking (transition / animation).
  let cont = null;

  for (let n = 0; n < lines.length; n++) {
    const raw = lines[n];
    if (raw.length > MAX_LINE) continue;
    const code = stripComments(raw, cstate, jsLike, markup);
    if (code.trim() === '') continue;

    const seen = new Set();
    const hit = (rule) => {
      if (seen.has(rule)) return;
      seen.add(rule);
      hits.push({ line: n + 1, rule, text: raw.trim().slice(0, 160) });
    };

    if (markup) {
      if (/<style\b/i.test(code)) inStyle = true;
      if (/<\/style>/i.test(code)) inStyle = false;
    }

    // ---- motion declarations (transition / animation) ----
    const noVar = code.replace(/var\([^)]*\)/g, ' ');
    const decls = [];
    for (const m of noVar.matchAll(DECL_RE)) {
      decls.push({ prop: m[1], suffix: m[2] || '', value: m[3] });
    }
    if (decls.length === 0 && cont && (cssFile || (markup && inStyle))) {
      decls.push({ prop: cont.prop, suffix: cont.suffix, value: noVar });
    }
    cont = null;
    if ((cssFile || (markup && inStyle)) && decls.length > 0 && !/[;{}]/.test(noVar.slice(noVar.lastIndexOf(':')))) {
      const last = decls[decls.length - 1];
      cont = { prop: last.prop, suffix: last.suffix };
    }

    const spinner = /spinner/i.test(code);
    const badMs = (ms) => ms !== 0 && !ALLOWED_MS.has(ms) && !(spinner && ms <= SPINNER_MAX_MS);

    for (const d of decls) {
      if (d.suffix === '-delay') continue;
      if (d.prop === 'animation' && d.suffix === '' && /\binfinite\b/.test(d.value)) hit('loop');
      if (d.suffix === '-duration') {
        if (timesIn(d.value).some(badMs)) hit('duration');
      } else {
        for (const seg of splitTopLevel(d.value)) {
          const first = timesIn(seg)[0];
          if (first !== undefined && badMs(first)) hit('duration');
        }
      }
    }
    if (/animation-iteration-count\s*:\s*infinite/.test(code)) hit('loop');
    if (/Animated\.loop\(|withRepeat\(/.test(code)) hit('loop');

    for (const m of noVar.matchAll(JS_DURATION_RE)) {
      if (badMs(Number(m[1]))) hit('duration');
    }

    // ---- glow ----
    if (GLOW_RE.test(code)) hit('glow');

    // ---- uppercase ----
    if (UPPER_RE.test(code)) hit('uppercase');

    // ---- gradient on a button ----
    const hasGradient = GRADIENT_RE.test(code);
    if (hasGradient && BUTTON_RE.test(code) && !/^\s*(import|export)\b.*\bfrom\b/.test(code)) hit('gradient-button');

    if (inStyle) {
      const startedIn = selStack.some((s) => BUTTON_RE.test(s));
      for (const c of code) {
        if (c === '{') {
          selStack.push(pendingSel.trim());
          pendingSel = '';
        } else if (c === '}') {
          selStack.pop();
          pendingSel = '';
        } else if (c === ';') {
          pendingSel = '';
        } else pendingSel += c;
      }
      pendingSel += ' ';
      if (hasGradient && (startedIn || selStack.some((s) => BUTTON_RE.test(s)))) hit('gradient-button');
    }

    // ---- banned copy ----
    for (const phrase of BANNED_PHRASES) {
      let from = 0;
      for (;;) {
        const pos = code.indexOf(phrase, from);
        if (pos < 0) break;
        from = pos + phrase.length;
        if (phrase === 'Tonightly') {
          const before = code[pos - 1] || ' ';
          const after = code[pos + phrase.length] || ' ';
          if (/[\w$]/.test(before) || /[\w$]/.test(after)) continue;
        }
        if (inStringAt(code, pos) || (jsxLike && inMarkupTextAt(code, pos, phrase))) {
          hit('banned-copy');
          break;
        }
      }
    }
  }
  return hits;
}

// ---------- main ----------

const started = process.hrtime.bigint();
const cwd = process.cwd();
const files = [];
for (const input of inputs) {
  const abs = path.resolve(cwd, input);
  if (!fs.existsSync(abs)) {
    console.error(`check-taste: path not found: ${input}`);
    continue;
  }
  walk(abs, files);
}

const byRule = Object.fromEntries(RULES.map((r) => [r, 0]));
const results = [];
let total = 0;
for (const abs of [...new Set(files)].sort()) {
  const hits = scanFile(abs);
  if (hits.length === 0) continue;
  for (const h of hits) {
    byRule[h.rule]++;
    total++;
  }
  results.push({ file: path.relative(cwd, abs).split(path.sep).join('/'), hits });
}
const scanned = new Set(files).size;
const seconds = Number(process.hrtime.bigint() - started) / 1e9;

if (AS_JSON) {
  process.stdout.write(JSON.stringify({ total, byRule, files: results }, null, 2) + '\n');
} else {
  const out = [];
  out.push(`Design taste scan: ${scanned} files in ${seconds.toFixed(2)}s`);
  out.push('');
  out.push('Rule'.padEnd(18) + 'Count');
  out.push('-'.repeat(24));
  for (const r of RULES) out.push(r.padEnd(18) + String(byRule[r]).padStart(5));
  out.push('');
  const top = [...results].sort((a, b) => b.hits.length - a.hits.length || a.file.localeCompare(b.file)).slice(0, 15);
  out.push(`Top ${top.length} files by hits`);
  out.push('-'.repeat(24));
  for (const f of top) {
    const counts = {};
    for (const h of f.hits) counts[h.rule] = (counts[h.rule] || 0) + 1;
    const detail = Object.entries(counts).map(([r, c]) => `${r}:${c}`).join(' ');
    out.push(`${String(f.hits.length).padStart(4)}  ${f.file}  (${detail})`);
  }
  if (top.length === 0) out.push('(none)');
  out.push('');
  out.push(`Total: ${total} hits in ${results.length} files`);
  process.stdout.write(out.join('\n') + '\n');
}

// Set the code instead of calling process.exit, so piped output is not cut off.
process.exitCode = STRICT && total > 0 ? 1 : 0;
