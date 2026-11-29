// Reads brand/tokens.json and writes src/tokens/generated.ts and src/styles/tokens.css.
// Run with --check to fail (exit 1) when the generated files are out of date.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const pkg = resolve(here, "..");
const source = resolve(pkg, "../../brand/tokens.json");
const outTs = resolve(pkg, "src/tokens/generated.ts");
const outCss = resolve(pkg, "src/styles/tokens.css");

export function loadTokens(path = source) {
  return JSON.parse(readFileSync(path, "utf8"));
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

function px(n) {
  return n === 0 ? "0" : `${n}px`;
}
function fontStack(list) {
  return list.map((f) => (/\s/.test(f) || /^[A-Z]/.test(f) ? `"${f}"` : f)).join(", ");
}

export function renderTs(t) {
  const json = JSON.stringify(t, null, 2);
  return `/* Generated from brand/tokens.json by scripts/sync-tokens.mjs. Do not edit; run npm run tokens. */
export const tokens = ${json} as const;
`;
}

export function renderCss(t) {
  const lines = [];
  const theme = (name) =>
    Object.entries(t.theme[name])
      .map(([k, v]) => `  --${k}: ${v};`)
      .join("\n");
  lines.push("/* Generated from brand/tokens.json by scripts/sync-tokens.mjs. Do not edit; run npm run tokens. */");
  lines.push("/* Variable names match packages/tokens (B01) so the two can be swapped after merge. */");
  lines.push(":root {");
  for (const [group, vals] of Object.entries(t.color)) {
    if (group === "gradient") continue;
    for (const [k, v] of Object.entries(vals)) lines.push(`  --color-${group}-${k}: ${v};`);
  }
  for (const [k, stops] of Object.entries(t.color.gradient)) {
    const angle = k === "night" ? "135deg" : "180deg";
    lines.push(`  --gradient-${k}: linear-gradient(${angle}, ${stops.map((s) => `${s.color} ${s.position * 100}%`).join(", ")});`);
  }
  for (const [k, v] of Object.entries(t.font.family)) lines.push(`  --font-${k}: ${fontStack(v)};`);
  for (const [k, v] of Object.entries(t.space)) lines.push(`  --space-${k}: ${px(v)};`);
  for (const [k, v] of Object.entries(t.radius)) lines.push(`  --radius-${k}: ${px(v)};`);
  for (const [k, v] of Object.entries(t.motion.duration)) lines.push(`  --duration-${k}: ${v};`);
  for (const [k, v] of Object.entries(t.motion.easing)) lines.push(`  --ease-${k}: cubic-bezier(${v.join(", ")});`);
  for (const [k, v] of Object.entries(t.typography)) {
    const fam = JSON.stringify(v.fontFamily) === JSON.stringify(t.font.family.display) ? "var(--font-display)" : "var(--font-body)";
    const lh = Math.round((v.lineHeight / v.fontSize) * 1000) / 1000;
    lines.push(`  --type-${k}: ${v.fontWeight} ${v.fontSize / 16}rem/${lh} ${fam};`);
    lines.push(`  --tracking-${k}: ${v.letterSpacing}px;`);
  }
  lines.push("}");
  lines.push(":root, .tn-light {");
  lines.push(theme("light"));
  lines.push("  color-scheme: light;");
  lines.push("}");
  lines.push("@media (prefers-color-scheme: dark) {");
  lines.push('  :root:not([data-theme="light"]) {');
  lines.push(theme("dark").replace(/^/gm, "  "));
  lines.push("    color-scheme: dark;");
  lines.push("  }");
  lines.push("}");
  lines.push(':root[data-theme="dark"], .tn-dark {');
  lines.push(theme("dark"));
  lines.push("  color-scheme: dark;");
  lines.push("}");
  lines.push(".tn-light {");
  lines.push(theme("light"));
  lines.push("  color-scheme: light;");
  lines.push("}");
  return lines.join("\n") + "\n";
}

function main() {
  const t = resolveTokens(loadTokens());
  const files = [
    [outTs, renderTs(t)],
    [outCss, renderCss(t)],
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
