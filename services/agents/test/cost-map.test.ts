/**
 * The cost map check (pbp08). The code is read, not run: every model call, paid tool method and
 * outbound network file in the agents package, `apps/api/src` and every `services/*` `src` folder
 * must be listed in `src/guardrails/cost-map.ts`, and every line in the map must still match the
 * code. A call the map does not list fails the test. Paths are relative to the repo root.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { STEP_ESTIMATE, MVP_LIMITS, SERVICES } from '../src/finder/limits.js';
import { serviceForTier } from '../src/guardrails/cost.js';
import {
  DISCOVERY_READERS,
  FREE_COST_FUNCTIONS,
  FREE_TOOLS,
  PYTHON_NETWORK_FILES,
  MODEL_ADAPTER_FILES,
  MODEL_TASKS,
  PASS_THROUGH_FILES,
  PAID_TOOLS,
  maxModelCallUsd,
  networkFiles,
  type ModelTaskEntry,
  type PaidToolEntry,
} from '../src/guardrails/cost-map.js';
import { DEFAULT_PRICES } from '../src/model/provider.js';
import { TOOL_PRICES } from '../src/tools/mocks/index.js';

// ---------- reading the code ----------

interface SourceFile {
  path: string; // relative to the repo root, with forward slashes
  text: string;
}

const AGENTS = 'services/agents';
const AGENTS_ROOT = fileURLToPath(new URL('..', import.meta.url));
const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
// Only test folders and build output are skipped, at any depth. A folder named `sets`, `fixtures`,
// `reports` or `recordings` is read like any other: code hiding there is still code.
const SKIP_DIRS = new Set(['node_modules', 'dist', '.next', '.expo', 'test', 'tests', '__tests__']);
const CODE_FILE = /\.(?:ts|tsx|js|jsx|mjs|cjs)$/;

function walk(dir: string, out: SourceFile[]): void {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) walk(full, out);
    } else if (CODE_FILE.test(e.name) && !/\.(?:test|spec)\.\w+$/.test(e.name) && !e.name.endsWith('.d.ts')) {
      out.push({ path: relative(ROOT, full).split(sep).join('/'), text: readFileSync(full, 'utf8') });
    }
  }
}

function subdirs(rel: string): string[] {
  return existsSync(join(ROOT, rel)) ? readdirSync(join(ROOT, rel), { withFileTypes: true }).filter((s) => s.isDirectory()).map((s) => s.name) : [];
}

/**
 * The folders whose package carries the wiring test (see the lean-command tests below): the agents
 * package, `apps/api/src` and each `services/*\/src`.
 */
function wiredFolders(): string[] {
  const dirs = [`${AGENTS}/src`, `${AGENTS}/eval`, 'apps/api/src'];
  for (const s of subdirs('services')) if (s !== 'agents') dirs.push(`services/${s}/src`);
  return dirs.filter((d) => existsSync(join(ROOT, d)));
}

/**
 * Folders that are read too but have no wiring test yet (the other apps and the shared packages):
 * a change only there is checked by the agents package's own run, not by the lean command.
 */
function extraFolders(): string[] {
  const dirs: string[] = [];
  for (const a of subdirs('apps')) {
    if (a === 'api') continue;
    dirs.push(`apps/${a}/src`, `apps/${a}/app`);
  }
  for (const p of subdirs('packages')) dirs.push(`packages/${p}/src`);
  return dirs.filter((d) => existsSync(join(ROOT, d)));
}

/** The folders that hold code which can spend money, relative to the repo root. */
function codeFolders(): string[] {
  return [...wiredFolders(), ...extraFolders()];
}

/** Every non-test source file in the folders above. */
function readCode(): SourceFile[] {
  const out: SourceFile[] = [];
  for (const d of codeFolders()) walk(join(ROOT, d), out);
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

// ---------- model calls ----------

interface ModelCall {
  file: string;
  task?: string;
  tier?: string;
  maxOutputTokens?: number;
  via?: string; // the helper the call goes through, when it is not a direct `.complete(`
}

/**
 * The text of the object a `.complete(` call passes: from its `{` to the matching `}`. Quoted text
 * is skipped, so a brace inside a string does not count. Returns undefined when no match is found.
 */
function callWindow(text: string, from: number): string | undefined {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    const c = text[i]!;
    if (c === "'" || c === '"' || c === '`') {
      for (i++; i < text.length && text[i] !== c; i++) if (text[i] === '\\') i++;
      continue;
    }
    if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return text.slice(from, i + 1);
  }
  return undefined;
}

function scanModelCalls(files: SourceFile[]): { calls: ModelCall[]; problems: string[] } {
  const calls: ModelCall[] = [];
  const problems: string[] = [];
  for (const f of files) {
    for (const m of f.text.matchAll(/\.complete\(\s*/g)) {
      const at = (m.index ?? 0) + m[0].length;
      if (f.text[at] !== '{') {
        // `inner.complete(req)`: only a listed pass-through file may do this.
        if (!PASS_THROUGH_FILES.includes(f.path)) problems.push(`${f.path}: a model call passes a request it does not build here; name the task in an object, or list the file as a pass-through`);
        continue;
      }
      const w = callWindow(f.text, at);
      if (w === undefined) {
        problems.push(`${f.path}: a model call has no closing brace the check can find`);
        continue;
      }
      const task = /\btask:\s*'([^']+)'/.exec(w)?.[1];
      const tier = /\btier:\s*'(\w+)'/.exec(w)?.[1];
      const out = /\bmaxOutputTokens:\s*(\d+)/.exec(w)?.[1];
      if (!task) problems.push(`${f.path}: a model call does not name its task as a plain string`);
      calls.push({ file: f.path, task, tier, maxOutputTokens: out ? Number(out) : undefined });
    }
  }
  return { calls, problems };
}

/**
 * The exported functions and classes in the agents code that run a model step, with the task each
 * one runs. Code outside the agents package reaches a model step through these (for example
 * `extractFromText`), not through `.complete(`.
 */
function modelHelpers(files: SourceFile[]): { name: string; task: string; kind: 'function' | 'class'; file: string }[] {
  const out: { name: string; task: string; kind: 'function' | 'class'; file: string }[] = [];
  const known = (name: string, task: string) => out.some((h) => h.name === name && h.task === task);
  const chunks: { name: string; kind: 'function' | 'class'; text: string; file: string }[] = [];
  for (const f of files) {
    if (!f.path.startsWith(`${AGENTS}/src/`)) continue;
    const decls = [...f.text.matchAll(/^export\s+(?:async\s+)?(function|class)\s+(\w+)/gm)];
    decls.forEach((d, i) => {
      const text = f.text.slice(d.index ?? 0, decls[i + 1]?.index ?? f.text.length);
      chunks.push({ name: d[2]!, kind: d[1] as 'function' | 'class', text, file: f.path });
      if (!text.includes('.complete(')) return;
      for (const t of text.matchAll(/\btask:\s*'([^']+)'/g)) out.push({ name: d[2]!, task: t[1]!, kind: d[1] as 'function' | 'class', file: f.path });
    });
  }
  // An exported function that calls a helper in the same file runs that helper's step too
  // (`readReply` runs `readReplyByModel`). Follow the chain until no new helper turns up. A factory
  // in another file that only builds the pieces (`createTilly`) is not followed.
  for (let grew = true; grew; ) {
    grew = false;
    for (const c of chunks) {
      for (const h of [...out]) {
        if (h.name === c.name || c.file !== h.file) continue;
        if (!new RegExp(`(?<![.\\w])${h.name}\\(|\\bnew\\s+${h.name}\\(`).test(c.text)) continue;
        if (!known(c.name, h.task)) {
          out.push({ name: c.name, task: h.task, kind: c.kind, file: c.file });
          grew = true;
        }
      }
    }
  }
  return out;
}

/** True when the file declares its own function, class or constant with this name (so a call to it is not ours). */
function declaresLocally(text: string, name: string): boolean {
  return new RegExp(`\\b(?:function|class)\\s+${name}\\b|\\b(?:const|let|var)\\s+${name}\\s*=`).test(text);
}

/** Calls, from code outside the agents package, to a helper that runs a model step. */
function scanHelperCalls(files: SourceFile[]): ModelCall[] {
  const helpers = modelHelpers(files);
  const calls: ModelCall[] = [];
  for (const f of files) {
    if (f.path.startsWith(`${AGENTS}/`)) continue;
    for (const h of helpers) {
      const re = h.kind === 'function' ? new RegExp(`(?<![.\\w])${h.name}\\(`) : new RegExp(`\\bnew\\s+${h.name}\\(`);
      if (re.test(f.text) && !declaresLocally(f.text, h.name)) calls.push({ file: f.path, task: h.task, via: h.name });
    }
  }
  return calls;
}

// ---------- tool methods that return Costed<...> ----------

interface CostedMethod {
  id: string; // Interface.method
  iface: string;
  method: string;
  file: string;
}

function scanCostedMethods(files: SourceFile[]): CostedMethod[] {
  const out: CostedMethod[] = [];
  for (const f of files) {
    for (const m of f.text.matchAll(/(?:^|\n)(?:export\s+)?interface\s+(\w+)[^{\n]*\{\n([\s\S]*?)\n\}/g)) {
      const iface = m[1]!;
      const body = m[2]!;
      const starts = [...body.matchAll(/^ {2}(\w+)\(/gm)];
      starts.forEach((s, i) => {
        const chunk = body.slice(s.index ?? 0, starts[i + 1]?.index ?? body.length);
        if (chunk.includes('Promise<Costed<')) out.push({ id: `${iface}.${s[1]}`, iface, method: s[1]!, file: f.path });
      });
    }
  }
  return out;
}

/**
 * Every `Promise<Costed<` the interface scan did not attribute: a method in a `type X = { ... }`, a
 * class with no interface, or a plain function. It passes only when the method it sits in has the
 * name of a method the map lists (a class that implements a listed interface); otherwise it is
 * a paid-looking method with no map line.
 */
function unattributedCosted(files: SourceFile[], listedMethods: Set<string>): string[] {
  const out: string[] = [];
  for (const f of files) {
    const total = [...f.text.matchAll(/Promise<Costed</g)].length;
    if (total === 0) continue;
    // Methods and functions declared with a return type of `Promise<Costed<...>>`, by name.
    const named = [...f.text.matchAll(/(\w+)\s*\((?:[^()]|\([^()]*\))*\)\s*:\s*Promise<Costed</g)].map((m) => m[1]!);
    if (total > named.length) out.push(`${f.path}: a Promise<Costed<...>> return the check cannot attribute to a method`);
    for (const n of new Set(named)) if (!listedMethods.has(n)) out.push(`${f.path}: ${n} returns a cost and is not a method the cost map lists`);
  }
  return out;
}

/** `web: WebSearch;` in the `Tools` interface gives WebSearch -> "web". */
function beltKeys(files: SourceFile[]): Map<string, string> {
  const keys = new Map<string, string>();
  for (const f of files) {
    const m = /interface\s+Tools\s*\{\n([\s\S]*?)\n\}/.exec(f.text);
    if (!m) continue;
    for (const l of m[1]!.matchAll(/^ {2}(\w+):\s*(\w+);/gm)) keys.set(l[2]!, l[1]!);
  }
  return keys;
}

// A bare `fetch` that is called or passed on (not `.fetch` of an object, not a word that ends in
// fetch, not a property name), `require(` and dynamic `import(` of any module, the Node network
// modules, and the common provider and HTTP libraries.
const NETWORK = new RegExp(
  [
    String.raw`\bfetchImpl\b`,
    // A bare `fetch(` call is read by `hasBareFetchCall` below (it must tell a call from a method named fetch).
    String.raw`(?<![.\w$])fetch\b\s*(?=[;,)\]}]|$)`,
    String.raw`(?:=|\?\?|\|\||&&)\s*fetch\b(?!\s*:)`,
    String.raw`\bopts\.fetch\(`,
    String.raw`\bglobalThis\.fetch\b`,
    String.raw`\brequire\s*\(`,
    String.raw`\bimport\s*\(`,
    String.raw`from ['"](?:node:)?(?:https?|http2|net|dgram|tls|dns)['"]`,
    String.raw`from ['"](?:undici|axios|got|ky|node-fetch|superagent|ws|openai|@anthropic-ai/sdk|@google/generative-ai|@google-cloud/[\w-]+|cohere-ai|@mistralai/mistralai|groq-sdk|@aws-sdk/[\w-]+)['"]`,
  ].join('|'),
  'm',
);

/** The text with `/* ... *\/` and whole-line or trailing `//` comments taken out, so a word in a comment is not a call. */
function withoutComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{}()])\/\/.*$/gm, '$1');
}

/**
 * A static named import from `net` or `node:net` whose names are all address checkers (`isIP`,
 * `isIPv4`, `isIPv6`, `BlockList`, with or without `as` aliases). Those only parse a string and open no
 * connection, so the import is taken out of the text before the network match. Any other form
 * (default, namespace, `connect`, a mix, `export ... from`) is left in and still counts.
 */
const ADDRESS_ONLY_NET_IMPORT =
  /\bimport\s*\{\s*(?:isIP|isIPv4|isIPv6|BlockList)(?:\s+as\s+[\w$]+)?(?:\s*,\s*(?:isIP|isIPv4|isIPv6|BlockList)(?:\s+as\s+[\w$]+)?)*\s*,?\s*\}\s*from\s*['"](?:node:)?net['"]\s*;?/g;

/**
 * True when the text calls a bare `fetch(...)`: `void fetch(u)`, `fetch(u).then(...)` at the start
 * of a line, `await fetch(u)`. A method declared with the name `fetch` (`async fetch(url): Promise<X>`,
 * `fetch(url) {`) is not a call.
 */
function hasBareFetchCall(text: string): boolean {
  for (const m of text.matchAll(/(?<![.\w$])fetch\s*\(/g)) {
    const open = (m.index ?? 0) + m[0].length - 1;
    let depth = 0;
    let close = -1;
    for (let i = open; i < text.length; i++) {
      if (text[i] === '(') depth++;
      else if (text[i] === ')' && --depth === 0) {
        close = i;
        break;
      }
    }
    const after = close < 0 ? '' : (/^\s*(\S)/.exec(text.slice(close + 1))?.[1] ?? '');
    const lineStart = text.lastIndexOf('\n', m.index ?? 0) + 1;
    const before = text.slice(lineStart, m.index ?? 0).trim();
    const declaration = (after === ':' || after === '{') && /^(?:(?:async|public|private|protected|readonly|static)\s*)*$/.test(before);
    if (!declaration) return true;
  }
  return false;
}

function makesOutboundCalls(raw: string): boolean {
  const text = withoutComments(raw).replace(ADDRESS_ONLY_NET_IMPORT, '');
  return NETWORK.test(text) || hasBareFetchCall(text);
}

/**
 * Other ways a paid tool is reached, as regex sources. The WhatsApp tool is the one entry point of
 * the WhatsApp service: its code sends with `sender.send(`, the sender posts through
 * `transport.request({ method: 'POST'`, and `new FetchTransport(` builds the live transport.
 */
const EXTRA_CALL_PATTERNS: Record<string, string[]> = {
  'WhatsAppSend.send': [
    // Any name that ends in `sender` (`ctx.sender`, `waSender`), with optional chaining or a line
    // break before `.send(`.
    String.raw`\b\w*[sS]ender\s*\??\.\s*send\s*\(`,
    // Any call to a transport's `request`, whatever order its options come in, and whether the
    // method is a literal or a variable. Only the listed sender and adapter may talk to the transport.
    String.raw`\b\w*[tT]ransport\s*\??\.\s*request\s*\(`,
    // The live transport, built directly or under another name.
    String.raw`\bnew\s+\w*FetchTransport\w*\s*\(`,
    String.raw`\bFetchTransport\s+as\s+\w+`,
  ],
};

// ---------- the check ----------

interface MapShape {
  models: Record<string, ModelTaskEntry>;
  paid: Record<string, PaidToolEntry>;
  free: Record<string, string>;
}

const REAL_MAP: MapShape = { models: MODEL_TASKS, paid: PAID_TOOLS, free: FREE_TOOLS };

/** Every way the code and the map can disagree, as plain lines. Empty means the map is complete and true. */
function checkCostMap(files: SourceFile[], map: MapShape = REAL_MAP): string[] {
  const problems: string[] = [];

  // Model calls.
  const scan = scanModelCalls(files);
  problems.push(...scan.problems);
  const filesByTask = new Map<string, Set<string>>();
  const note = (task: string, file: string) => (filesByTask.get(task) ?? filesByTask.set(task, new Set()).get(task)!).add(file);
  for (const c of scan.calls) {
    if (!c.task) continue;
    note(c.task, c.file);
    const entry = map.models[c.task];
    if (!entry) {
      problems.push(`${c.file}: model task "${c.task}" is not in the cost map`);
      continue;
    }
    if (!entry.calledFrom.includes(c.file)) problems.push(`${c.file}: calls "${c.task}", which the cost map lists only for ${entry.calledFrom.join(', ')}`);
    if (c.tier !== entry.tier) problems.push(`${c.file}: "${c.task}" runs on tier ${String(c.tier)}, the cost map says ${entry.tier}`);
    if (c.maxOutputTokens !== entry.maxOutputTokens) problems.push(`${c.file}: "${c.task}" allows ${String(c.maxOutputTokens)} output tokens, the cost map says ${entry.maxOutputTokens}`);
  }
  // Model steps reached through a helper from outside the agents package.
  for (const c of scanHelperCalls(files)) {
    note(c.task!, c.file);
    const entry = map.models[c.task!];
    if (entry && !entry.calledFrom.includes(c.file)) problems.push(`${c.file}: runs model step "${c.task}" through ${c.via}, which the cost map lists only for ${entry.calledFrom.join(', ')}`);
  }
  for (const [task, entry] of Object.entries(map.models)) {
    const found = filesByTask.get(task);
    if (!found) problems.push(`cost map lists model task "${task}" but no code calls it`);
    else for (const f of entry.calledFrom) if (!found.has(f)) problems.push(`cost map says ${f} calls "${task}" but it does not`);
    if (entry.breaker !== serviceForTier(entry.tier)) problems.push(`"${task}": a ${entry.tier} model is billed to ${serviceForTier(entry.tier)}, the cost map says ${entry.breaker}`);
  }

  // Paid and free tool methods.
  const methods = scanCostedMethods(files);
  const belt = beltKeys(files);
  const seen = new Set(methods.map((m) => m.id));
  for (const m of methods) {
    const inPaid = m.id in map.paid;
    const inFree = m.id in map.free;
    if (!inPaid && !inFree) problems.push(`${m.file}: tool method ${m.id} returns a cost and is in neither PAID_TOOLS nor FREE_TOOLS`);
    if (inPaid && inFree) problems.push(`${m.id} is listed as both paid and free`);
  }
  for (const id of [...Object.keys(map.paid), ...Object.keys(map.free)]) if (!seen.has(id)) problems.push(`cost map lists tool ${id} but no interface declares it`);
  // A cost-returning method that no interface declares (a type, a class, a plain function) must
  // carry the name of a listed method.
  const listedMethods = new Set([...Object.keys(map.paid), ...Object.keys(map.free)].map((id) => id.split('.')[1]!).concat(Object.keys(FREE_COST_FUNCTIONS)));
  problems.push(...unattributedCosted(files, listedMethods));

  const calledFilesSkipped = new Set([...PASS_THROUGH_FILES, ...networkFiles(map.paid)]);
  for (const [id, entry] of Object.entries(map.paid)) {
    const m = methods.find((x) => x.id === id);
    if (!m) continue;
    const key = belt.get(m.iface);
    // A paid method is reached as `.<belt key>.<method>(`; some callers hold the tool under another name
    // (`rt.stt.transcribe(`), so the method name alone is matched when the belt has no key for it.
    const direct = key ? `\\.${key}\\.${m.method}\\(` : `\\.${m.method}\\(`;
    const call = new RegExp([direct, ...(EXTRA_CALL_PATTERNS[id] ?? [])].join('|'));
    // A tool taken out of the belt first (`const { web } = tools; web.search(...)`).
    const destructured = (text: string) =>
      key !== undefined && new RegExp(`\\{[^}]*\\b${key}\\b[^}]*\\}\\s*=`).test(text) && new RegExp(`(?<![.\\w])${key}\\.${m.method}\\(`).test(text);
    const callers = files
      .filter((f) => !f.path.startsWith(`${AGENTS}/src/tools/mocks/`) && !calledFilesSkipped.has(f.path) && (call.test(f.text) || destructured(f.text)))
      .map((f) => f.path);
    for (const f of callers) if (!entry.calledFrom.includes(f)) problems.push(`${f}: calls paid tool ${id}, which the cost map lists only for ${entry.calledFrom.join(', ')}`);
    for (const f of entry.calledFrom) if (!callers.includes(f)) problems.push(`cost map says ${f} calls ${id} but it does not`);
    if (entry.breaker === 'none' && !entry.noBreakerReason) problems.push(`${id}: no breaker service and no reason`);
    if (entry.breaker !== 'none' && !(SERVICES as readonly string[]).includes(entry.breaker)) problems.push(`${id}: "${entry.breaker}" is not a breaker service`);
  }

  // Outbound network calls come only from files the map lists.
  // The other apps and the shared packages are read for model and tool calls, but not for outbound
  // calls: they reach our own API by design.
  const wired = wiredFolders().map((d) => `${d}/`);
  const listed = new Set(networkFiles(map.paid));
  for (const f of files) {
    if (!wired.some((d) => f.path.startsWith(d))) continue;
    if (makesOutboundCalls(f.text) && !listed.has(f.path)) problems.push(`${f.path}: makes outbound calls and is not a listed adapter in the cost map`);
  }
  for (const f of listed) if (!files.some((x) => x.path === f && makesOutboundCalls(x.text))) problems.push(`cost map lists adapter ${f} but it makes no outbound call`);

  return problems;
}

// ---------- tests ----------

const code = readCode();
const A = (p: string) => `${AGENTS}/${p}`;

describe('cost map: the code on main', { timeout: 60_000 }, () => {
  it('reads the agents package, apps/api and every service source folder', () => {
    const paths = code.map((f) => f.path);
    expect(paths).toContain(A('src/finder/classify.ts'));
    expect(paths).toContain(A('eval/bakeoff/harness.ts'));
    expect(paths).toContain('apps/api/src/modules/ask/reader.ts');
    expect(paths).toContain('apps/api/src/modules/ask/stream.ts');
    expect(paths).toContain('services/whatsapp/src/send/transport.ts');
    expect(paths).toContain('services/notify/src/channels/expo.ts');
    // Every service folder that has TypeScript in `src` is read.
    for (const s of readdirSync(join(ROOT, 'services'), { withFileTypes: true })) {
      if (!s.isDirectory() || s.name === 'agents' || !existsSync(join(ROOT, 'services', s.name, 'src'))) continue;
      const ts: SourceFile[] = [];
      walk(join(ROOT, 'services', s.name, 'src'), ts);
      for (const f of ts) expect(paths, f.path).toContain(f.path);
    }
  });

  it('lists every model task, paid tool and network file, and every line is true', () => {
    expect(checkCostMap(code)).toEqual([]);
  });

  it('finds the model tasks that are in the code today', () => {
    const { calls, problems } = scanModelCalls(code);
    expect(problems).toEqual([]);
    expect(new Set(calls.map((c) => c.task))).toEqual(
      new Set(['finder.classify', 'finder.extract', 'booking.read_reply', 'plan.read_message', 'review.draft', 'discovery.read_poster']),
    );
    expect(Object.keys(MODEL_TASKS).sort()).toEqual([...new Set(calls.map((c) => c.task))].sort());
  });

  it('finds the model step the submission reader runs through a helper', () => {
    const via = scanHelperCalls(code).filter((c) => c.file === 'apps/api/src/modules/ask/reader.ts');
    expect(via.map((c) => c.task)).toContain('finder.extract');
  });

  it('finds the paid tools that are in the code today', () => {
    const paid = scanCostedMethods(code).map((m) => m.id);
    for (const id of Object.keys(PAID_TOOLS)) expect(paid).toContain(id);
    expect(paid.filter((id) => id in PAID_TOOLS || id in FREE_TOOLS).length).toBe(paid.length);
  });

  it('names the real code that calls the paid tools outside the agents package', () => {
    expect(PAID_TOOLS['PageExtract.fetch']!.calledFrom).toContain('apps/api/src/modules/ask/reader.ts');
    expect(PAID_TOOLS['SpeechToText.transcribe']!.calledFrom).toContain('apps/api/src/modules/ask/stream.ts');
    expect(MODEL_TASKS['finder.extract'].calledFrom).toContain('apps/api/src/modules/ask/reader.ts');
    expect(PAID_TOOLS['WhatsAppSend.send']!.adapters).toContain('services/whatsapp/src/send/transport.ts');
  });

  it('keeps the ModelTask type, the map and the code in step', () => {
    const provider = readFileSync(join(AGENTS_ROOT, 'src/model/provider.ts'), 'utf8');
    const union = /export type ModelTask =([\s\S]*?);/.exec(provider)?.[1] ?? '';
    const names = [...union.matchAll(/'([a-z_.]+)'/g)].map((m) => m[1]!).sort();
    expect(names.length).toBeGreaterThan(0);
    expect(Object.keys(MODEL_TASKS).sort()).toEqual(names);
  });

  it('gives every line a rung, a breaker and a budget that match the code', () => {
    for (const [task, e] of Object.entries(MODEL_TASKS)) {
      expect(['a', 'b', 'c', 'd'], task).toContain(e.rung);
      expect(e.maxInputTokens, task).toBeGreaterThan(0);
      expect(e.maxOutputTokens, task).toBeGreaterThan(0);
      expect(SERVICES as readonly string[], task).toContain(e.breaker);
    }
    for (const [id, e] of Object.entries(PAID_TOOLS)) {
      expect(['a', 'b', 'c', 'd'], id).toContain(e.rung);
      expect(e.unitUsd, id).toBeGreaterThanOrEqual(0);
    }
    // The model lines cost the same as the step estimates that book the company breaker.
    const small = DEFAULT_PRICES.small;
    expect(maxModelCallUsd(MODEL_TASKS['finder.classify'], small)).toBeCloseTo(STEP_ESTIMATE.classify[0]!.usd, 9);
    expect(maxModelCallUsd(MODEL_TASKS['finder.extract'], small)).toBeCloseTo(STEP_ESTIMATE.extract[0]!.usd, 9);
    expect(maxModelCallUsd(MODEL_TASKS['review.draft'], small)).toBeCloseTo(STEP_ESTIMATE.takeDraft[0]!.usd, 9);
    // The tool lines carry the same prices and limits as the code.
    expect(PAID_TOOLS['WebSearch.search']!.unitUsd).toBe(TOOL_PRICES.webSearch);
    expect(PAID_TOOLS['PageExtract.fetch']!.unitUsd).toBe(TOOL_PRICES.pageFetch);
    expect(PAID_TOOLS['SocialSearch.search']!.unitUsd).toBe(TOOL_PRICES.socialPull);
    expect(PAID_TOOLS['MapsTravel.travelMinutes']!.unitUsd).toBe(TOOL_PRICES.travelTime);
    // WhatsApp: the line is priced at its dearest category; the utility price is the mock's template price.
    const wa = PAID_TOOLS['WhatsAppSend.send']!;
    expect(wa.unitUsdByCategory!.utility).toBe(TOOL_PRICES.whatsappTemplate);
    expect(wa.unitUsd).toBe(Math.max(...Object.values(wa.unitUsdByCategory!)));
    expect(PAID_TOOLS['PageExtract.fetch']!.maxUnitsPerRequest).toBe(MVP_LIMITS.pagesPerRequest);
  });

  it('lists the model adapters as network files', () => {
    for (const f of MODEL_ADAPTER_FILES) expect(networkFiles()).toContain(f);
  });
});

// ---------- the check runs when only scanned code outside the agents package changes ----------

/**
 * Packages outside `@tonightly/agents` whose code is scanned each carry `test/cost-map.test.ts`, which
 * runs `scripts/cost-map-check.mjs` (this file, in a child process). That way the lean command
 * (`turbo run ... --filter='...[origin/main]'`) runs the check when only that package changed.
 * Returns the scanned folders that have no such wiring.
 */
function unwiredFolders(folders: string[], has: (rel: string) => boolean, read: (rel: string) => string): string[] {
  const out: string[] = [];
  for (const dir of folders) {
    if (dir.startsWith(`${AGENTS}/`)) continue; // the agents package runs the check itself
    const pkg = dir.replace(/\/src$/, '');
    const wiring = `${pkg}/test/cost-map.test.ts`;
    const ok = has(`${pkg}/package.json`) && has(wiring) && read(wiring).includes('scripts/cost-map-check.mjs');
    if (!ok) out.push(dir);
  }
  return out;
}

/** The scanned folders that hold TypeScript (a Python-only service has a `src` folder but nothing to scan). */
function foldersWithCode(): string[] {
  return wiredFolders().filter((d) => code.some((f) => f.path.startsWith(`${d}/`)));
}

describe('cost map: the check runs for every scanned package under the lean command', { timeout: 60_000 }, () => {
  const has = (rel: string) => existsSync(join(ROOT, rel));
  const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

  it('has the wiring test in every scanned package outside agents', () => {
    const folders = foldersWithCode();
    expect(folders).toContain('apps/api/src');
    expect(folders).toContain('services/whatsapp/src');
    expect(folders).toContain('services/notify/src');
    expect(unwiredFolders(folders, has, read)).toEqual([]);
  });

  it('fails for a scanned service folder that has no wiring', () => {
    const folders = [...foldersWithCode(), 'services/made-up/src'];
    expect(unwiredFolders(folders, has, read)).toEqual(['services/made-up/src']);
    // A package whose test file exists but does not run the shared check also fails.
    expect(unwiredFolders(['services/notify/src'], has, () => 'it("x", () => {})')).toEqual(['services/notify/src']);
  });

  it('gives the agents task the scanned folders as inputs, so a cached pass is not replayed', () => {
    const turbo = JSON.parse(read('turbo.json')) as { tasks: Record<string, { inputs?: string[] }> };
    const inputs = turbo.tasks['@tonightly/agents#test']?.inputs ?? [];
    expect(inputs).toContain('$TURBO_DEFAULT$');
    // `services/*/src/**` covers every service folder, including one added later.
    for (const d of foldersWithCode()) {
      if (d.startsWith(`${AGENTS}/`)) continue;
      const glob = d.startsWith('services/') ? '$TURBO_ROOT$/services/*/src/**' : `$TURBO_ROOT$/${d}/**`;
      expect(inputs, d).toContain(glob);
    }
  });
});

describe('cost map: a call the map does not list fails the check', { timeout: 60_000 }, () => {
  const extra = (path: string, text: string): SourceFile[] => [...code, { path, text }];

  it('fails on a made-up model task', () => {
    const problems = checkCostMap(
      extra(
        A('src/finder/made-up.ts'),
        "const r = await model.complete({\n  task: 'finder.made_up',\n  tier: 'small',\n  system: 's',\n  prompt: 'p',\n  json: true,\n  maxOutputTokens: 10,\n  recordKey: 'k',\n});\n",
      ),
    );
    expect(problems).toContain(`${A('src/finder/made-up.ts')}: model task "finder.made_up" is not in the cost map`);
  });

  it('fails on a listed task called from a new file', () => {
    const problems = checkCostMap(
      extra(A('src/plan/second.ts'), "await d.model.complete({\n  task: 'plan.read_message',\n  tier: 'small',\n  maxOutputTokens: 60,\n  recordKey: 'k',\n});\n"),
    );
    expect(problems.some((p) => p.startsWith(`${A('src/plan/second.ts')}: calls "plan.read_message"`))).toBe(true);
  });

  it('fails when a call changes tier or output limit', () => {
    const changed = code.map((f) => (f.path === A('src/finder/classify.ts') ? { ...f, text: f.text.replace("tier: 'small'", "tier: 'large'").replace('maxOutputTokens: 300', 'maxOutputTokens: 900') } : f));
    const problems = checkCostMap(changed);
    expect(problems.some((p) => p.includes('"finder.classify" runs on tier large'))).toBe(true);
    expect(problems.some((p) => p.includes('"finder.classify" allows 900 output tokens'))).toBe(true);
  });

  it('fails on a call that hides its task or passes a request through from an unlisted file', () => {
    expect(checkCostMap(extra(A('src/x/hidden.ts'), 'await model.complete({ task: pick(), tier: "small", recordKey: "k" });\n')).some((p) => p.includes('does not name its task'))).toBe(true);
    expect(checkCostMap(extra(A('src/x/wrap.ts'), 'return inner.complete(req);\n')).some((p) => p.startsWith(`${A('src/x/wrap.ts')}: a model call passes a request`))).toBe(true);
  });

  it('fails when a task is dropped from the map', () => {
    const rest: Record<string, ModelTaskEntry> = { ...MODEL_TASKS };
    delete rest['finder.extract'];
    const problems = checkCostMap(code, { ...REAL_MAP, models: rest });
    expect(problems.some((p) => p.includes('model task "finder.extract" is not in the cost map'))).toBe(true);
  });

  it('fails when the map lists a task no code calls', () => {
    const models = { ...MODEL_TASKS, 'ghost.task': { ...MODEL_TASKS['finder.classify'], calledFrom: [A('src/finder/classify.ts')] } };
    expect(checkCostMap(code, { ...REAL_MAP, models })).toContain('cost map lists model task "ghost.task" but no code calls it');
  });

  it('fails on a new paid tool method with no map line', () => {
    const problems = checkCostMap(
      extra(A('src/tools/new-tool.ts'), 'export interface TranslateApi {\n  translate(q: { text: string }): Promise<Costed<string>>;\n}\n'),
    );
    expect(problems.some((p) => p.includes('TranslateApi.translate returns a cost and is in neither PAID_TOOLS nor FREE_TOOLS'))).toBe(true);
  });

  it('fails when a listed paid tool is called from a new file', () => {
    const problems = checkCostMap(extra(A('src/plan/search-more.ts'), 'const r = await this.d.tools.web.search({ query: "x", count: 5, country: "KE" });\n'));
    expect(problems.some((p) => p.startsWith(`${A('src/plan/search-more.ts')}: calls paid tool WebSearch.search`))).toBe(true);
  });

  it('fails on a new file that calls the network', () => {
    const problems = checkCostMap(extra(A('src/live/new-host.ts'), 'const res = await fetch("https://example.invalid");\n'));
    expect(problems).toContain(`${A('src/live/new-host.ts')}: makes outbound calls and is not a listed adapter in the cost map`);
  });

  it('fails when a line has no breaker and gives no reason', () => {
    const paid = { ...PAID_TOOLS, 'MapsTravel.travelMinutes': { ...PAID_TOOLS['MapsTravel.travelMinutes']!, noBreakerReason: undefined } };
    expect(checkCostMap(code, { ...REAL_MAP, paid })).toContain('MapsTravel.travelMinutes: no breaker service and no reason');
  });
});

describe('cost map: calls outside the agents package fail the check too', { timeout: 60_000 }, () => {
  const extra = (path: string, text: string): SourceFile[] => [...code, { path, text }];

  it('fails on an unlisted paid tool call in apps/api', () => {
    const problems = checkCostMap(extra('apps/api/src/modules/made-up/search.ts', 'const r = await rt.tilly.tools.web.search({ query: "x", count: 5, country: "KE" });\n'));
    expect(problems.some((p) => p.startsWith('apps/api/src/modules/made-up/search.ts: calls paid tool WebSearch.search'))).toBe(true);
  });

  it('fails on an unlisted model step in apps/api, direct or through a helper', () => {
    const direct = checkCostMap(extra('apps/api/src/modules/made-up/say.ts', "await model.complete({\n  task: 'api.made_up',\n  tier: 'small',\n  maxOutputTokens: 10,\n});\n"));
    expect(direct).toContain('apps/api/src/modules/made-up/say.ts: model task "api.made_up" is not in the cost map');
    const viaHelper = checkCostMap(extra('apps/api/src/modules/made-up/read.ts', 'const r = await extractFromText(model, "k", text, {});\n'));
    expect(viaHelper.some((p) => p.startsWith('apps/api/src/modules/made-up/read.ts: runs model step "finder.extract" through extractFromText'))).toBe(true);
  });

  it('fails on an unlisted outbound fetch in another service', () => {
    for (const path of ['services/notify/src/made-up.ts', 'services/payments/src/made-up.ts', 'apps/api/src/made-up.ts']) {
      expect(checkCostMap(extra(path, 'export const ping = () => fetch("https://example.invalid");\n')), path).toContain(`${path}: makes outbound calls and is not a listed adapter in the cost map`);
    }
    expect(checkCostMap(extra('services/whatsapp/src/made-up.ts', 'const res = await fetch("https://example.invalid");\n'))).toContain(
      'services/whatsapp/src/made-up.ts: makes outbound calls and is not a listed adapter in the cost map',
    );
  });

  it('does not read an address-checker-only import from node:net as an outbound call', () => {
    const path = 'apps/api/src/made-up-ip.ts';
    const cases = [
      'import { isIP } from "node:net";\nexport const ok = (s: string) => isIP(s) !== 0;\n',
      'import { BlockList, isIP } from "node:net";\nexport const list = new BlockList();\n',
      "import { isIPv4 } from 'net';\n",
      "import { isIPv6 } from 'node:net'\n",
      'import { isIP as checkIp, isIPv6 as checkV6 } from "node:net";\n',
      'import {\n  isIP,\n  isIPv4,\n  isIPv6,\n} from "node:net";\n',
    ];
    for (const text of cases) expect(checkCostMap(extra(path, text)), text).toEqual([]);
  });

  it('still reads real node:net use as an outbound call', () => {
    const path = 'apps/api/src/made-up-net.ts';
    const bad = `${path}: makes outbound calls and is not a listed adapter in the cost map`;
    const cases = [
      "import { connect } from 'node:net';\nconnect(80, 'example.invalid');\n",
      "import { createConnection } from 'node:net';\ncreateConnection(80);\n",
      "import { Socket } from 'node:net';\n",
      "import net from 'node:net';\nnet.connect(80);\n",
      "import * as net from 'node:net';\nnet.connect(80);\n",
      "import { isIP, createConnection } from 'node:net';\n",
      "import { isIP, connect } from 'node:net';\n",
      "export { connect } from 'node:net';\n",
      "import { isIP } from 'node:net';\nimport { connect } from 'node:net';\n",
    ];
    for (const text of cases) expect(checkCostMap(extra(path, text)), text).toContain(bad);
  });

  it('does not let an address-checker import hide a fetch in the same file', () => {
    const path = 'apps/api/src/made-up-fetch.ts';
    const text = 'import { isIP } from "node:net";\nexport const go = async (u: string) => { if (!isIP(u)) await fetch(u); };\n';
    expect(checkCostMap(extra(path, text))).toContain(`${path}: makes outbound calls and is not a listed adapter in the cost map`);
  });

  it('fails when the submission reader is removed from the map', () => {
    const paid = { ...PAID_TOOLS, 'PageExtract.fetch': { ...PAID_TOOLS['PageExtract.fetch']!, calledFrom: PAID_TOOLS['PageExtract.fetch']!.calledFrom.filter((f) => !f.endsWith('ask/reader.ts')) } };
    expect(checkCostMap(code, { ...REAL_MAP, paid }).some((p) => p.startsWith('apps/api/src/modules/ask/reader.ts: calls paid tool PageExtract.fetch'))).toBe(true);
    const models = { ...MODEL_TASKS, 'finder.extract': { ...MODEL_TASKS['finder.extract'], calledFrom: MODEL_TASKS['finder.extract'].calledFrom.filter((f) => !f.endsWith('ask/reader.ts')) } };
    expect(checkCostMap(code, { ...REAL_MAP, models }).some((p) => p.startsWith('apps/api/src/modules/ask/reader.ts: runs model step "finder.extract"'))).toBe(true);
  });

  it('fails when the voice-note stream is removed from the map', () => {
    const paid = { ...PAID_TOOLS, 'SpeechToText.transcribe': { ...PAID_TOOLS['SpeechToText.transcribe']!, calledFrom: PAID_TOOLS['SpeechToText.transcribe']!.calledFrom.filter((f) => !f.endsWith('ask/stream.ts')) } };
    expect(checkCostMap(code, { ...REAL_MAP, paid }).some((p) => p.startsWith('apps/api/src/modules/ask/stream.ts: calls paid tool SpeechToText.transcribe'))).toBe(true);
  });

  it('fails on an unlisted file that sends with sender.send(', () => {
    const path = 'services/whatsapp/src/flows/made-up.ts';
    const problems = checkCostMap(extra(path, "await ctx.sender.send(h, { type: 'template', name: 'x', vars: [] }, { purpose: 'x' });\n"));
    expect(problems.some((p) => p.startsWith(`${path}: calls paid tool WhatsAppSend.send`))).toBe(true);
  });

  it("fails on an unlisted transport.request({ method: 'POST' ...", () => {
    const path = 'services/whatsapp/src/send/second-sender.ts';
    const problems = checkCostMap(extra(path, "const res = await this.d.transport.request({ method: 'POST', path: 'x/messages', body });\n"));
    expect(problems.some((p) => p.startsWith(`${path}: calls paid tool WhatsAppSend.send`))).toBe(true);
  });

  it('fails on an unlisted file that builds the live FetchTransport', () => {
    const path = 'services/notify/src/made-up-wa.ts';
    const problems = checkCostMap(extra(path, 'const t = new FetchTransport(url, token);\n'));
    expect(problems.some((p) => p.startsWith(`${path}: calls paid tool WhatsAppSend.send`))).toBe(true);
  });

  it('still counts the old .whatsapp.send( call', () => {
    const path = 'services/notify/src/made-up-old.ts';
    expect(checkCostMap(extra(path, 'await this.opts.whatsapp.send(m);\n')).some((p) => p.startsWith(`${path}: calls paid tool WhatsAppSend.send`))).toBe(true);
  });

  it('does not count a test folder or test file', () => {
    const problems = checkCostMap(code);
    expect(problems.filter((p) => p.includes('/test/'))).toEqual([]);
    expect(code.some((f) => f.path.includes('/test/') || f.path.endsWith('.test.ts'))).toBe(false);
  });

  it('prices WhatsApp utility and marketing templates from rates.ts and does not under-price marketing', () => {
    const text = readFileSync(join(ROOT, 'services/whatsapp/src/cost/rates.ts'), 'utf8');
    const block = /export const REST_OF_AFRICA[\s\S]*?\n\};/.exec(text)?.[0] ?? '';
    const utility = Number(/\butility:\s*([\d.]+)/.exec(block)?.[1]);
    const marketing = Number(/\bmarketing:\s*([\d.]+)/.exec(block)?.[1]);
    expect(utility).toBeGreaterThan(0);
    expect(marketing).toBeGreaterThan(utility);
    const wa = PAID_TOOLS['WhatsAppSend.send']!;
    expect(wa.unitUsdByCategory).toEqual({ utility, marketing });
    expect(wa.unitUsd).toBeGreaterThanOrEqual(marketing);
  });

  it('lists the files that build the live FetchTransport', () => {
    const builders = code.filter((f) => /\bnew\s+FetchTransport\(/.test(f.text)).map((f) => f.path);
    expect(builders.sort()).toEqual(['apps/api/src/modules/whatsapp/runtime.ts', 'services/whatsapp/src/gateway.ts']);
    for (const b of builders) expect(PAID_TOOLS['WhatsAppSend.send']!.calledFrom).toContain(b);
  });

  it('fails when the WhatsApp transport is not a listed adapter', () => {
    const send = { ...PAID_TOOLS['WhatsAppSend.send']!, adapters: [] };
    const problems = checkCostMap(code, { ...REAL_MAP, paid: { ...PAID_TOOLS, 'WhatsAppSend.send': send } });
    expect(problems).toContain('services/whatsapp/src/send/transport.ts: makes outbound calls and is not a listed adapter in the cost map');
  });
});

// ---------- the discovery service (Python) ----------

/** Python files in `services/*`, without tests and environments, relative to the repo root. */
function pythonFiles(): SourceFile[] {
  const out: SourceFile[] = [];
  const skip = new Set(['node_modules', '.venv', 'venv', '__pycache__', 'tests', 'test', 'dist', 'build']);
  const go = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, e.name);
      if (e.isDirectory()) {
        if (!skip.has(e.name) && !e.name.endsWith('.egg-info')) go(full);
      } else if (e.name.endsWith('.py')) out.push({ path: relative(ROOT, full).split(sep).join('/'), text: readFileSync(full, 'utf8') });
    }
  };
  for (const s of subdirs('services')) go(join(ROOT, 'services', s));
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

const PY_NETWORK = /^\s*(?:import|from)\s+(?:urllib\.request|http\.client|requests|httpx|aiohttp|socket|smtplib|openai|anthropic)\b|\bimport\s+(?:urllib\.request|http\.client)\b/m;
const PY_PROVIDER = /^class\s+\w+Provider\b/m;

/** Every way the Python code and the discovery lines can disagree. */
function checkPython(files: SourceFile[], readers = DISCOVERY_READERS, listed = PYTHON_NETWORK_FILES): string[] {
  const problems: string[] = [];
  const get = (p: string) => files.find((f) => f.path === p)?.text;
  const extract = get('services/discovery/src/discovery/extract.py');
  const budget = get('services/discovery/src/discovery/budget.py');
  if (!extract || !budget) return ['the discovery readers: extract.py or budget.py was not found'];

  const local = readers['discovery.local_reader'];
  const batch = readers['discovery.batch_reader'];
  if (!local || !batch) return ['the cost map has no discovery.local_reader or discovery.batch_reader line'];
  if (!/^class LocalModelProvider\b/m.test(extract)) problems.push('extract.py has no LocalModelProvider, but the cost map lists the local reader');
  const est = /^ESTIMATE_MICRO_USD\s*=\s*\{\s*"S":\s*([\d_]+),\s*"L":\s*([\d_]+)\s*\}/m.exec(extract);
  const num = (s: string | undefined) => (s === undefined ? NaN : Number(s.replace(/_/g, '')));
  if (!est) problems.push('extract.py has no ESTIMATE_MICRO_USD with S and L');
  else if (num(est[1]) !== batch.estimateMicroUsd?.S || num(est[2]) !== batch.estimateMicroUsd?.L) {
    problems.push(`ESTIMATE_MICRO_USD is S ${num(est[1])} and L ${num(est[2])}, the cost map says S ${batch.estimateMicroUsd?.S} and L ${batch.estimateMicroUsd?.L}`);
  }
  const service = /^SERVICE\s*=\s*"([^"]+)"/m.exec(budget)?.[1];
  if (service !== batch.breaker) problems.push(`budget.py bills the batch reader to "${String(service)}", the cost map says ${batch.breaker}`);
  const pages = num(/^LOCAL_MAX_PAGES\s*=\s*([\d_]+)/m.exec(budget)?.[1]);
  if (pages !== local.maxPagesPerNight) problems.push(`LOCAL_MAX_PAGES is ${pages}, the cost map says ${local.maxPagesPerNight}`);
  const secs = num(/^LOCAL_MAX_PAGE_SECONDS\s*=\s*([\d_.]+)/m.exec(budget)?.[1]);
  if (secs !== local.maxSecondsPerPage) problems.push(`LOCAL_MAX_PAGE_SECONDS is ${secs}, the cost map says ${local.maxSecondsPerPage}`);

  // A provider class in the discovery code must be in a file a reader line names.
  const readerFiles = new Set(Object.values(readers).flatMap((r) => r.calledFrom));
  for (const f of files) {
    if (f.path.startsWith('services/discovery/') && PY_PROVIDER.test(f.text) && !readerFiles.has(f.path)) problems.push(`${f.path}: has a Provider class and is not named by a discovery line in the cost map`);
  }
  // Outbound connections in Python come only from the files the map lists.
  const net = files.filter((f) => PY_NETWORK.test(f.text)).map((f) => f.path);
  for (const p of net) if (!(p in listed)) problems.push(`${p}: opens an outbound connection and is not listed in PYTHON_NETWORK_FILES`);
  for (const p of Object.keys(listed)) if (!net.includes(p)) problems.push(`PYTHON_NETWORK_FILES lists ${p} but it opens no outbound connection`);
  return problems;
}

describe('cost map: the discovery readers and the Python code', { timeout: 60_000 }, () => {
  const py = pythonFiles();
  const extra = (path: string, text: string): SourceFile[] => [...py, { path, text }];

  it('matches the Python code on main', () => {
    expect(py.map((f) => f.path)).toContain('services/discovery/src/discovery/extract.py');
    expect(checkPython(py)).toEqual([]);
  });

  it('puts the local reader on rung c with a page cap and the batch reader on its breaker', () => {
    expect(DISCOVERY_READERS['discovery.local_reader']).toMatchObject({ rung: 'c', breaker: 'none', maxPagesPerNight: 500 });
    expect(DISCOVERY_READERS['discovery.local_reader']!.noBreakerReason).toBeTruthy();
    expect(DISCOVERY_READERS['discovery.batch_reader']).toMatchObject({ rung: 'd', breaker: 'discovery_extraction', estimateMicroUsd: { S: 300, L: 6000 } });
  });

  it('fails when an estimate, the breaker service or the page cap in the map is wrong', () => {
    const batch = { ...DISCOVERY_READERS['discovery.batch_reader']!, estimateMicroUsd: { S: 100, L: 6000 } };
    expect(checkPython(py, { ...DISCOVERY_READERS, 'discovery.batch_reader': batch }).some((p) => p.startsWith('ESTIMATE_MICRO_USD is S 300'))).toBe(true);
    const local = { ...DISCOVERY_READERS['discovery.local_reader']!, maxPagesPerNight: 900 };
    expect(checkPython(py, { ...DISCOVERY_READERS, 'discovery.local_reader': local }).some((p) => p.startsWith('LOCAL_MAX_PAGES is 500'))).toBe(true);
    const edited = py.map((f) => (f.path.endsWith('discovery/budget.py') ? { ...f, text: f.text.replace('SERVICE = "discovery_extraction"', 'SERVICE = "other"') } : f));
    expect(checkPython(edited).some((p) => p.includes('bills the batch reader to "other"'))).toBe(true);
  });

  it('fails on a new Python file that opens a connection, or a new Provider class', () => {
    expect(checkPython(extra('services/discovery/src/discovery/new_host.py', 'import urllib.request\n'))).toContain(
      'services/discovery/src/discovery/new_host.py: opens an outbound connection and is not listed in PYTHON_NETWORK_FILES',
    );
    expect(checkPython(extra('services/ingest/tonightly_ingest/api.py', 'import httpx\n')).some((p) => p.includes('tonightly_ingest/api.py: opens an outbound connection'))).toBe(true);
    expect(checkPython(extra('services/discovery/src/discovery/second.py', 'class HostedProvider:\n    pass\n')).some((p) => p.includes('has a Provider class'))).toBe(true);
  });
});

// ---------- the scan itself: edge cases ----------

describe('cost map: the scan reads what the findings say it missed', { timeout: 60_000 }, () => {
  const extra = (path: string, text: string): SourceFile[] => [...code, { path, text }];
  const bad = (path: string) => `${path}: makes outbound calls and is not a listed adapter in the cost map`;

  it('reads more folders and file kinds, and does not skip sets, fixtures, reports or recordings', () => {
    expect(CODE_FILE.test('a.tsx') && CODE_FILE.test('a.mjs') && CODE_FILE.test('a.cjs') && CODE_FILE.test('a.js')).toBe(true);
    expect(SKIP_DIRS.has('sets') || SKIP_DIRS.has('fixtures') || SKIP_DIRS.has('reports') || SKIP_DIRS.has('recordings')).toBe(false);
    const paths = code.map((f) => f.path);
    expect(paths.some((p) => p.startsWith('packages/'))).toBe(true);
    expect(paths.some((p) => p.startsWith('apps/mobile/') || p.startsWith('apps/web/'))).toBe(true);
    expect(extraFolders().length).toBeGreaterThan(0);
  });

  it('finds a model call or paid tool call in another app or a shared package', () => {
    const model = "await m.complete({\n  task: 'web.made_up',\n  tier: 'small',\n  maxOutputTokens: 5,\n});\n";
    expect(checkCostMap(extra('packages/core/src/made-up.ts', model))).toContain('packages/core/src/made-up.ts: model task "web.made_up" is not in the cost map');
    const tool = checkCostMap(extra('apps/web/app/made-up.tsx', 'const r = await t.web.search({ query: "x" });\n'));
    expect(tool.some((p) => p.startsWith('apps/web/app/made-up.tsx: calls paid tool WebSearch.search'))).toBe(true);
  });

  it('reads the outbound calls the old pattern missed', () => {
    const cases: Record<string, string> = {
      'void fetch(u)': 'export const go = (u: string) => {\n  void fetch(u);\n};\n',
      'fetch(u).then at a line start': 'export const go = (u: string) => {\n  fetch(u).then((r) => r.ok);\n};\n',
      'const send = fetch': 'export const send = fetch;\n',
      'default argument': 'export const make = (f: typeof fetch = fetch) => f;\n',
      "require('node:https')": "const https = require('node:https');\nhttps.get('x');\n",
      "require('node:http2')": "const h = require('node:http2');\n",
      "from 'node:http2'": "import { connect } from 'node:http2';\n",
      'dynamic import': "const m = await import('node:https');\n",
      'a provider SDK': "import OpenAI from 'openai';\nconst c = new OpenAI();\nawait c.chat.completions.create({});\n",
      'an HTTP library': "import axios from 'axios';\n",
    };
    for (const [name, text] of Object.entries(cases)) expect(checkCostMap(extra('apps/api/src/made-up-net.ts', text)), name).toContain(bad('apps/api/src/made-up-net.ts'));
  });

  it('does not read a method named fetch, or a word in a comment, as an outbound call', () => {
    const ok = [
      'export interface Reader {\n  fetch(url: string): Promise<string>;\n}\n',
      'export class R {\n  async fetch(url: string): Promise<string> {\n    return url;\n  }\n}\n',
      '// we never fetch(url) here\n/* fetch(u) and require(x) in a comment */\nexport const a = 1;\n',
      'export const b = obj.fetch(1);\nexport const c = refetch(2);\n',
    ];
    for (const text of ok) expect(checkCostMap(extra('apps/api/src/made-up-ok.ts', text)), text).toEqual([]);
  });

  it('reads outbound calls in .js, .mjs and .tsx files too', () => {
    // The scan reads these now, so the same text in them is found.
    expect(CODE_FILE.test('services/notify/src/x.mjs')).toBe(true);
    for (const ext of ['js', 'mjs', 'cjs', 'tsx']) {
      const path = `services/notify/src/made-up.${ext}`;
      expect(checkCostMap(extra(path, 'await fetch("https://example.invalid");\n'))).toContain(bad(path));
    }
  });

  it('ends a call window at its own closing brace', () => {
    // Two one-line calls: the first lists no `tier` or `maxOutputTokens`, the second does. The first must not borrow them.
    const text = "await a.complete({ task: 'plan.read_message', recordKey: 'k' });\nawait b.complete({ task: 'plan.read_message', tier: 'small', maxOutputTokens: 60 });\n";
    const { calls } = scanModelCalls([{ path: A('src/plan/two.ts'), text }]);
    expect(calls.map((c) => [c.tier, c.maxOutputTokens])).toEqual([
      [undefined, undefined],
      ['small', 60],
    ]);
    expect(callWindow("{ a: '}', b: { c: 1 } } tail", 0)).toBe("{ a: '}', b: { c: 1 } }");
    expect(callWindow('{ a: 1 ', 0)).toBeUndefined();
    expect(checkCostMap(extra(A('src/plan/broken.ts'), "await m.complete({ task: 'plan.read_message', tier: 'small'\n")).some((p) => p.includes('no closing brace'))).toBe(true);
  });

  it('finds a model step reached through a helper that calls a helper, and ignores a local function of the same name', () => {
    const helpers = modelHelpers(code).filter((h) => h.task === 'booking.read_reply').map((h) => h.name);
    expect(helpers).toContain('readReplyByModel');
    expect(helpers).toContain('readReply');
    const viaTop = checkCostMap(extra('apps/api/src/modules/made-up/booking.ts', 'const r = await readReply(model, text, "x");\n'));
    expect(viaTop.some((p) => p.includes('runs model step "booking.read_reply" through readReply'))).toBe(true);
    const local = checkCostMap(extra('apps/api/src/modules/made-up/own.ts', 'function readReply(a: string) {\n  return a;\n}\nexport const x = readReply("a");\n'));
    expect(local.filter((p) => p.startsWith('apps/api/src/modules/made-up/own.ts'))).toEqual([]);
  });

  it('finds a paid belt tool reached after destructuring', () => {
    const problems = checkCostMap(extra('apps/api/src/modules/made-up/destructure.ts', 'const { web } = tools;\nconst r = await web.search({ query: "x" });\n'));
    expect(problems.some((p) => p.startsWith('apps/api/src/modules/made-up/destructure.ts: calls paid tool WebSearch.search'))).toBe(true);
  });

  it('fails on a Promise<Costed<...>> that is not in a listed method', () => {
    const cases: Record<string, string> = {
      'a type alias': 'export type Lookup = {\n  geocode(q: string): Promise<Costed<string>>;\n};\n',
      'a class with no interface': 'export class Geo {\n  async geocode(q: string): Promise<Costed<string>> {\n    return q as never;\n  }\n}\n',
      'a plain function': 'export async function geocode(q: string): Promise<Costed<string>> {\n  return q as never;\n}\n',
      'an indented interface': '  interface Lookup2 {\n    geocode(q: string): Promise<Costed<string>>;\n  }\n',
    };
    for (const [name, text] of Object.entries(cases)) {
      const problems = checkCostMap(extra(A('src/tools/made-up-costed.ts'), text));
      expect(problems.some((p) => p.startsWith(`${A('src/tools/made-up-costed.ts')}: geocode returns a cost`)), name).toBe(true);
    }
  });

  it('finds the WhatsApp sends written a little differently', () => {
    const cases: Record<string, string> = {
      'method not first': "await this.d.transport.request({ path: 'x/messages', body, method: 'POST' });\n",
      'method in a variable': "const method = 'POST';\nawait t.transport.request({ method, path: 'x' });\n",
      'a renamed sender': 'await waSender.send(h, m, o);\n',
      'an optional sender': 'await ctx.sender?.send(h, m, o);\n',
      'sender and send on two lines': 'await ctx.sender\n  .send(h, m, o);\n',
      'an aliased FetchTransport': "import { FetchTransport as Live } from '../send/transport';\nconst t = new Live(url, token);\n",
      'a spaced FetchTransport': 'const t = new   FetchTransport (url, token);\n',
    };
    for (const [name, text] of Object.entries(cases)) {
      const path = 'services/notify/src/made-up-wa2.ts';
      const problems = checkCostMap(extra(path, text));
      expect(problems.some((p) => p.startsWith(`${path}: calls paid tool WhatsAppSend.send`)), name).toBe(true);
    }
  });

  it('counts the image in a vision call and the whole prompt of the reply reader', () => {
    const poster = MODEL_TASKS['discovery.read_poster'];
    const price = DEFAULT_PRICES.small;
    expect(poster.imageTokens).toBeGreaterThan(0);
    expect(maxModelCallUsd(poster, price)).toBeGreaterThan(maxModelCallUsd({ ...poster, imageTokens: undefined }, price));
    // 160 system + 250 (1,000 characters / 4) + 100 (a 400-character request summary) tokens.
    expect(MODEL_TASKS['booking.read_reply'].maxInputTokens).toBe(160 + 250 + 100);
  });

  it('reads the real code with no unattributed cost method', () => {
    expect(checkCostMap(code)).toEqual([]);
  });
});
