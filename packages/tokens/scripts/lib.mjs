// Turns W3C design tokens ($value / $type, {group.token} aliases) into
// plain values for React Native and CSS variables for the web.
import { noLinearCss, reducedMotionCss, springCssLines, springCurves } from "./spring.mjs";

/** Walk a token tree and return a map of dotted path -> token ({ $value, $type }). */
export function flatten(tree, prefix = [], inheritedType) {
  const out = {};
  const type = tree.$type ?? inheritedType;
  for (const [key, node] of Object.entries(tree)) {
    if (key.startsWith("$") || node === null || typeof node !== "object") continue;
    const path = [...prefix, key];
    if ("$value" in node) {
      out[path.join(".")] = { $value: node.$value, $type: node.$type ?? type };
    } else {
      Object.assign(out, flatten(node, path, type));
    }
  }
  return out;
}

const ALIAS = /^\{([^}]+)\}$/;

/** Resolve {group.token} aliases, recursively, inside any value shape. */
export function resolveValue(value, flat, seen = new Set()) {
  if (typeof value === "string") {
    const m = value.match(ALIAS);
    if (!m) return value;
    const ref = m[1];
    if (seen.has(ref)) throw new Error(`Alias loop at {${ref}}`);
    const target = flat[ref];
    if (!target) throw new Error(`Unknown token alias {${ref}}`);
    return resolveValue(target.$value, flat, new Set([...seen, ref]));
  }
  if (Array.isArray(value)) return value.map((v) => resolveValue(v, flat, seen));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveValue(v, flat, seen)]));
  }
  return value;
}

/** Resolved tokens as a nested plain object (no $value wrappers). */
export function resolveTree(tree) {
  const flat = flatten(tree);
  const out = {};
  for (const [path, token] of Object.entries(flat)) {
    const parts = path.split(".");
    let node = out;
    for (const p of parts.slice(0, -1)) node = node[p] ??= {};
    node[parts.at(-1)] = resolveValue(token.$value, flat);
  }
  return out;
}

const PX_TYPES = new Set(["dimension"]);

function cssFontList(list) {
  return list.map((f) => (/\s/.test(f) ? `"${f}"` : f)).join(", ");
}

/** CSS value for one resolved token. */
export function cssValue(value, type) {
  if (type === "fontFamily" && Array.isArray(value)) return cssFontList(value);
  if (PX_TYPES.has(type) && typeof value === "number") return value === 0 ? "0" : `${value}px`;
  if (type === "cubicBezier" && Array.isArray(value)) return `cubic-bezier(${value.join(", ")})`;
  if (type === "shadow" && value && typeof value === "object") {
    const { offsetX, offsetY, blur, spread, color } = value;
    return `${offsetX}px ${offsetY}px ${blur}px ${spread}px ${color}`;
  }
  if (type === "gradient" && Array.isArray(value)) {
    return `linear-gradient(180deg, ${value.map((s) => `${s.color} ${s.position * 100}%`).join(", ")})`;
  }
  if (typeof value === "object") return null; // typography etc: exported to TS only
  return String(value);
}

/** Build the CSS variables file. Themes become --bg, --text, ... with a dark override. */
export function buildCss(tree, source = "brand/tokens.json") {
  const flat = flatten(tree);
  const base = [];
  const light = [];
  const dark = [];
  for (const [path, token] of Object.entries(flat)) {
    const value = cssValue(resolveValue(token.$value, flat), token.$type);
    if (value === null) continue;
    const parts = path.split(".");
    if (parts[0] === "theme") {
      const line = `  --${parts.slice(2).join("-")}: ${value};`;
      (parts[1] === "dark" ? dark : light).push(line);
    } else {
      base.push(`  --${parts.join("-")}: ${value};`);
    }
  }
  const motion = resolveTree(tree).motion;
  if (motion?.spring) base.push(...springCssLines(motion.spring));
  return [
    `/* Generated from ${source} by packages/tokens/scripts/build.mjs. Do not edit. */`,
    ":root {",
    ...base,
    ...light,
    "  color-scheme: light dark;",
    "}",
    "@media (prefers-color-scheme: dark) {",
    '  :root:not([data-theme="light"]) {',
    ...dark.map((l) => `  ${l}`),
    "  }",
    "}",
    ':root[data-theme="dark"] {',
    ...dark,
    "}",
    ...(motion?.spring ? [...noLinearCss(motion), ...reducedMotionCss(motion)] : []),
    "",
  ].join("\n");
}

/** Build the TypeScript module used by React Native and shared code. */
export function buildTs(tree, { source = "brand/tokens.json", systemFont = false } = {}) {
  const r = resolveTree(tree);
  // A stack that starts with a system alias means "the phone's own font": React Native gets null
  // (leave fontFamily unset: San Francisco on iOS, Roboto on Android). Only used for v2.
  const SYSTEM = new Set(["-apple-system", "system-ui", "BlinkMacSystemFont"]);
  const first = (list) => {
    const name = Array.isArray(list) ? list[0] : list;
    return systemFont && SYSTEM.has(name) ? null : name;
  };
  // React Native wants one font name, not a CSS stack.
  const typography = Object.fromEntries(
    Object.entries(r.typography).map(([k, v]) => [k, { ...v, fontFamily: first(v.fontFamily) }]),
  );
  const data = {
    color: r.color,
    theme: r.theme,
    font: r.font,
    typography,
    space: r.space,
    radius: r.radius,
    shadow: r.shadow,
    motion: r.motion?.spring ? { ...r.motion, springCurve: springCurves(r.motion.spring) } : r.motion,
  };
  return [
    `// Generated from ${source} by packages/tokens/scripts/build.mjs. Do not edit.`,
    `export const tokens = ${JSON.stringify(data, null, 2)} as const;`,
    "",
  ].join("\n");
}
