// Which database functions and tables does the code of each job and service use?
// Read from the code itself: every SQL text in it, with the comments left out. No database is asked here;
// `names` is what the database has (functions and tables), so an ordinary word is never taken for a table.
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SKIP = new Set(["node_modules", ".venv", "__pycache__", "test", "tests", "test-offline", "fixtures", "dist", "eval", "dev"]);
export function filesUnder(root, path) {
  const full = join(root, path);
  if (statSync(full).isFile()) return [path];
  return readdirSync(full, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? SKIP.has(e.name) ? [] : filesUnder(root, join(path, e.name))
      : /\.(ts|mjs|py|sh)$/.test(e.name) && !/\.(test|spec|d)\.ts$|^test[-_.]/.test(e.name) ? [relative(root, join(full, e.name))] : []);
}

/** The text parts of a TypeScript file. `role` is the database role of the `db.x(...)` call around it, if any. */
const CALLS = { service: "service_role", asUser: "authenticated", asAnon: "anon", asCaller: "caller" };
export function stringsOfTs(src) {
  const out = [];
  const stack = []; // open brackets, each with the role it sets
  const role = () => { for (let k = stack.length - 1; k >= 0; k--) if (stack[k]) return stack[k]; return null; };
  let last = ""; // the last code character, to tell a regular expression from a division
  let i = 0;
  const code = (stop) => {
    while (i < src.length) {
      const c = src[i], two = src.slice(i, i + 2);
      if (two === "//") { while (i < src.length && src[i] !== "\n") i++; continue; }
      if (two === "/*") { i = src.indexOf("*/", i + 2) + 2; continue; }
      if (c === "/" && /[=(,:;!&|?{}[\n]|^$/.test(last)) { // a regular expression
        let set = false; i++;
        while (i < src.length && src[i] !== "\n" && (set || src[i] !== "/")) {
          if (src[i] === "\\") i++; else if (src[i] === "[") set = true; else if (src[i] === "]") set = false;
          i++;
        }
        i++; last = "/"; continue;
      }
      if (c === "'" || c === '"') {
        let s = ""; i++;
        while (i < src.length && src[i] !== c) { if (src[i] === "\\") i++; s += src[i++]; }
        i++; out.push({ text: s, role: role() }); last = c; continue;
      }
      if (c === "`") { template(); last = "`"; continue; }
      if (stop && c === "}" && stack.length === stop.depth) { i++; return; }
      if ("({[".includes(c)) {
        const m = c === "(" ? /\.(service|asUser|asAnon|asCaller)\s*(<[^()]*>)?\s*$/.exec(src.slice(Math.max(0, i - 200), i)) : null;
        stack.push(m ? CALLS[m[1]] : null);
      } else if (")}]".includes(c)) stack.pop();
      if (!/\s/.test(c)) last = c;
      i++;
    }
  };
  const template = () => {
    let s = ""; const mine = role(); i++;
    while (i < src.length && src[i] !== "`") {
      if (src[i] === "\\") { i++; s += src[i++]; continue; }
      if (src.slice(i, i + 2) === "${") { i += 2; const from = i; code({ depth: stack.length }); s += `\${${src.slice(from, i - 1)}}`; continue; }
      s += src[i++];
    }
    i++; out.push({ text: s, role: mine });
  };
  code(null);
  return out;
}

/** The text parts of a Python file, without its doc texts; parts next to each other are one text. */
export function stringsOfPy(src) {
  const out = [];
  const re = /#[^\n]*|(\b[rbfuRBFU]{1,2})?("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/g;
  let end = -1;
  for (let m; (m = re.exec(src)); ) {
    if (!m[2]) continue;
    const q = /^("""|''')/.test(m[2]) ? 3 : 1;
    const text = m[2].slice(q, -q);
    const between = end < 0 ? "x" : src.slice(end, m.index).replace(/#[^\n]*/g, "");
    if (/^[\s]*$/.test(between)) out[out.length - 1].text += text;
    else if (!(q === 3 && /(^|:[ \t]*\n\s*)$/.test(src.slice(0, m.index).replace(/[rbfu]$/i, "")))) out.push({ text, role: null });
    else { end = -1; continue; }
    end = re.lastIndex;
  }
  return out;
}

const bare = (s) => s.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/"/g, "");

/** Splits at commas that are not inside brackets. */
const parts = (s) => {
  const out = [""]; let d = 0;
  for (const c of s) { if (c === "(") d++; if (c === ")") d--; if (d < 0) break; if (c === "," && !d) out.push(""); else out[out.length - 1] += c; }
  return out.map((x) => x.trim());
};

/**
 * What one SQL text uses: lines like `run private.config_value`, `select public.places`,
 * `update public.places.listing_status`. names: { functions: Set, tables: Map(name, Set(columns)) }, all as schema.name.
 */
export function usesOf(sql, names, { path = ["public"] } = {}) {
  const text = bare(sql), out = new Set();
  const table = (n) => {
    n = n.toLowerCase();
    if (n.includes(".")) return names.tables.has(n) ? n : null;
    for (const s of path) if (names.tables.has(`${s}.${n}`)) return `${s}.${n}`;
    return null;
  };
  for (const m of text.matchAll(/\b([a-z_]+\.[a-z_][a-z0-9_]*)\s*\(/gi)) {
    const f = m[1].toLowerCase();
    if (names.functions.has(f) && !/\b(into|references)\s+$/i.test(text.slice(0, m.index))) out.add(`run ${f}`);
  }
  for (const s of path) for (const m of text.matchAll(/(?<![.\w])([a-z_][a-z0-9_]*)\s*\(/gi))
    if (names.functions.has(`${s}.${m[1].toLowerCase()}`)) out.add(`run ${s}.${m[1].toLowerCase()}`);
  const NAME = String.raw`((?:[a-z_]+\.)?[a-z_][a-z0-9_]*)`;
  const each = (re, fn) => { for (const m of text.matchAll(new RegExp(re, "gi"))) { const t = table(m[1]); if (t) fn(t, m, text.slice(m.index + m[0].length)); } };
  each(String.raw`\b(?:from|join)\s+(?:only\s+)?(?:lateral\s+)?${NAME}(?!\s*\()`, (t) => out.add(`select ${t}`));
  // a list: from a x, b y
  for (const m of text.matchAll(/\bfrom\s+([^()]*?)(?=\bwhere\b|\bjoin\b|\bgroup\b|\border\b|\bon\b|\bset\b|$|\))/gi))
    for (const p of parts(m[1]).slice(1)) { const t = table(p.split(/\s+/)[0] ?? ""); if (t) out.add(`select ${t}`); }
  each(String.raw`\bdelete\s+from\s+(?:only\s+)?${NAME}`, (t, m, rest) => {
    out.add(`delete ${t}`);
    out.delete(`select ${t}`);
    if (/\b(where|using|returning)\b/i.test(rest)) out.add(`select ${t}`);
  });
  const sets = (t, rest) => {
    const body = rest.split(/\bwhere\b|\breturning\b/i)[0];
    let n = 0;
    for (const p of parts(body)) {
      const many = /^\(([^)]*)\)\s*=/.exec(p), one = /^([a-z_][a-z0-9_]*)\s*=/i.exec(p);
      for (const c of many ? many[1].split(",") : one ? [one[1]] : []) if (names.tables.get(t).has(c.trim().toLowerCase())) { out.add(`update ${t}.${c.trim().toLowerCase()}`); n++; }
    }
    if (!n) out.add(`update ${t}`);
  };
  each(String.raw`\bupdate\s+(?:only\s+)?${NAME}(?:\s+(?:as\s+)?(?!set\b)[a-z_][a-z0-9_]*)?\s+set\s+`, (t, m, rest) => { sets(t, rest); out.add(`select ${t}`); });
  each(String.raw`\binsert\s+into\s+${NAME}(?:\s+as\s+[a-z_]+)?`, (t, m, rest) => {
    const cols = /^\s*\(([^()$]*)\)/.exec(rest);
    const known = (cols?.[1].split(",") ?? []).map((c) => c.trim().toLowerCase()).filter((c) => names.tables.get(t).has(c));
    if (known.length) known.forEach((c) => out.add(`insert ${t}.${c}`)); else out.add(`insert ${t}`);
    const next = rest.search(/\binsert\s+into\b/i), mine = next < 0 ? rest : rest.slice(0, next);
    if (/\breturning\b|\bon\s+conflict\b/i.test(mine)) out.add(`select ${t}`);
    const up = /\bdo\s+update\s+set\s+/i.exec(mine);
    if (up) sets(t, mine.slice(up.index + up[0].length));
  });
  each(String.raw`\btruncate\s+(?:table\s+)?${NAME}`, (t) => out.add(`truncate ${t}`));
  each(String.raw`\bcopy\s+${NAME}\s*(?:\([^)]*\))?\s*from\s+stdin`, (t) => out.add(`insert ${t}`));
  // `for update` asks for the right to change the table: the ones named after `of`, or every one read.
  const lock = /\bfor\s+(?:no\s+key\s+)?(?:update|share)\b(?:\s+of\s+([a-z_][a-z0-9_, ]*))?/i.exec(text);
  if (lock) {
    const alias = new Map();
    each(String.raw`\b(?:from|join)\s+${NAME}(?!\s*\()(?:\s+(?:as\s+)?([a-z_][a-z0-9_]*))?`, (t, m) => { alias.set(m[2] ?? "", t); alias.set(m[1].split(".").pop(), t); });
    const of = lock[1]?.replace(/\b(skip|nowait)\b.*/i, "").split(",").map((x) => x.trim()).filter(Boolean);
    for (const t of of ? of.map((a) => alias.get(a)).filter(Boolean) : alias.values()) out.add(`update ${t}`);
  }
  return out;
}
