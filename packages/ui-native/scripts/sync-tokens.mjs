// Reads brand/v2/tokens.json (and the kit extras in src/tokens/extra.json) and writes src/tokens/generated.ts.
// Same logic as packages/ui-web/scripts/sync-tokens.mjs, without the CSS output.
// Run with --check to fail (exit 1) when the generated files are out of date.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const pkg = resolve(here, "..");
const source = resolve(pkg, "../../brand/v2/tokens.json");
const outTs = resolve(pkg, "src/tokens/generated.ts");
const extraSource = resolve(pkg, "src/tokens/extra.json");

/**
 * Read a token file. Reading the brand tokens (the default) also applies the kit's role maps from
 * src/tokens/extra.json ("roles"): a few v1 colour roles whose text pairing breaks AA on the v2 value.
 */
export function loadTokens(path = source) {
  const raw = JSON.parse(readFileSync(path, "utf8"));
  return path === source ? applyRoles(raw, JSON.parse(readFileSync(extraSource, "utf8")).roles ?? {}) : raw;
}

/** Replace the value of named tokens ("color.brand.flare": "{color.brand.jacaranda-300}") before aliases resolve. */
export function applyRoles(raw, roles) {
  const out = structuredClone(raw);
  for (const [path, value] of Object.entries(roles)) {
    let node = out;
    for (const part of path.split(".")) {
      if (node == null || !(part in node)) throw new Error(`Role map names an unknown token ${path}`);
      node = node[part];
    }
    if (!node || typeof node !== "object" || !("$value" in node)) throw new Error(`Role map ${path} is not a token`);
    node.$value = value;
  }
  return out;
}

/** Drop $type/$description, keep $value, resolve {a.b.c} aliases. */
export function resolveTokens(raw) {
  const lookup = (path) => {
    let node = raw;
    for (const part of path.split(".")) {
      if (node == null || !(part in node)) throw new Error(`Unknown token alias {${path}}`);
      node = node[part];
    }
    return node && typeof node === "object" && "$value" in node ? node.$value : node;
  };
  const resolveValue = (v, depth = 0) => {
    if (depth > 10) throw new Error("Alias loop in tokens");
    if (typeof v === "string") {
      const m = /^\{([^}]+)\}$/.exec(v);
      return m ? resolveValue(lookup(m[1]), depth + 1) : v;
    }
    if (Array.isArray(v)) return v.map((x) => resolveValue(x, depth + 1));
    if (v && typeof v === "object") {
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolveValue(x, depth + 1)]));
    }
    return v;
  };
  const walk = (node) => {
    if (node && typeof node === "object" && "$value" in node) return resolveValue(node.$value);
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      if (k.startsWith("$")) continue;
      if (v && typeof v === "object") out[k] = walk(v);
    }
    return out;
  };
  return walk(raw);
}

const camel = (s) => s.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());


/** Resolve the kit extras (src/tokens/extra.json) against the brand tokens. */
export function resolveExtra(raw, extraRaw) {
  const wrapped = { ...raw, __extra: Object.fromEntries(["light", "dark"].map((th) => [th, Object.fromEntries(Object.entries(extraRaw[th]).map(([k, v]) => [k, { $value: v }]))])) };
  return resolveTokens(wrapped).__extra;
}

export function renderTs(t, x) {
  return `/* Generated from brand/v2/tokens.json and src/tokens/extra.json by scripts/sync-tokens.mjs. Do not edit; run npm run tokens. */
export const tokens = ${JSON.stringify(t, null, 2)} as const;

export const extra = ${JSON.stringify(x, null, 2)} as const;
`;
}

function main() {
  const raw = loadTokens();
  const t = resolveTokens(raw);
  const x = resolveExtra(raw, loadTokens(extraSource));
  const files = [
    [outTs, renderTs(t, x)],
  ];
  const check = process.argv.includes("--check");
  let stale = false;
  for (const [path, body] of files) {
    const current = existsSync(path) ? readFileSync(path, "utf8") : "";
    if (current === body) continue;
    if (check) {
      console.error(`Out of date: ${path}. Run npm run tokens.`);
      stale = true;
    } else {
      writeFileSync(path, body);
      console.log(`Wrote ${path}`);
    }
  }
  if (stale) process.exit(1);
  if (check) console.log("Tokens are up to date.");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
export { camel };
