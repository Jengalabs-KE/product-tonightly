// Kit v3 roles and the Nairobi art set, from prototype v3 (approved by Nilay on 13 Dec 2026).
// Source: design/prototype-v3/tokens.css (made by its build-tokens.py from brand/v2/tokens.json)
// and design/prototype-v3/art/*.svg. Brand v2 colours, type and spacing stay in brand/v2/tokens.json;
// v3 adds the kit roles only (card, sheet, fills, hairline, glass, skeleton, map, elevation, art palette).
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export const PROTO = "design/prototype-v3";
const MARK = "/* v3 kit roles";

/** `color-mix(in srgb, #RRGGBB p%, transparent)` is the colour at p% alpha: #RRGGBBAA. Other values pass through. */
export function resolveMix(value) {
  const m = value.replace(/\s+/g, " ").match(/^color-mix\(in srgb, ?(#[0-9A-Fa-f]{6}) (\d+(?:\.\d+)?)%, ?transparent\)$/);
  if (!m) return value.trim();
  const alpha = Math.round((Number(m[2]) / 100) * 255).toString(16).padStart(2, "0").toUpperCase();
  return `${m[1].toUpperCase()}${alpha}`;
}

/** The kit role blocks of prototype v3's tokens.css: { root, light, dark }. */
export function parseKitRoles(css) {
  const at = css.indexOf(MARK);
  if (at < 0) throw new Error(`${PROTO}/tokens.css has no "${MARK}" block`);
  const out = { root: {}, light: {}, dark: {} };
  for (const m of css.slice(at).matchAll(/(:root|\.theme-light|\.theme-dark)\{([^}]*)\}/g)) {
    const key = m[1] === ":root" ? "root" : m[1] === ".theme-light" ? "light" : "dark";
    for (const d of m[2].matchAll(/--([\w-]+):([^;]+);/g)) out[key][d[1]] = resolveMix(d[2]);
  }
  if (!Object.keys(out.light).length || !Object.keys(out.dark).length) throw new Error("kit roles: light or dark block missing");
  return out;
}

/** `600 13px/18px var(--font-body)` as a text style object. */
function typeOf(v) {
  const m = v.match(/^(\d+) (\d+)px\/(\d+)px var\(--font-([\w-]+)\)$/);
  if (!m) throw new Error(`kit roles: cannot read type "${v}"`);
  return { fontWeight: Number(m[1]), fontSize: Number(m[2]), lineHeight: Number(m[3]), family: m[4] };
}

/** `linear-gradient(180deg,#17181C00 0%,...)` as { angle, stops: [[offset, colour]] }. */
function gradientOf(v) {
  const m = v.match(/^linear-gradient\((\d+)deg,(.*)\)$/);
  if (!m) throw new Error(`kit roles: cannot read gradient "${v}"`);
  const stops = m[2].split(",").map((s) => {
    const [c, p] = s.trim().split(/\s+/);
    return [Number(p.replace("%", "")) / 100, c.toUpperCase()];
  });
  return { angle: Number(m[1]), stops };
}

const fontList = (v) => v.split(",").map((f) => f.trim().replace(/^'|'$/g, ""));

/** The structured v3 kit object, for TypeScript (both kits) and the CSS block. */
export function kitV3(roles) {
  const r = roles.root;
  const theme = (t) => Object.fromEntries(Object.entries(t));
  const lsOf = (name) => Number(String(r[`ls-${name}`] ?? "0px").replace("px", ""));
  return {
    font: { body: fontList(r["font-body"]), "ui-title": fontList(r["font-ui-title"]), display: fontList(r["font-display"]) },
    typography: Object.fromEntries(
      Object.keys(r).filter((k) => k.startsWith("t-")).map((k) => {
        const name = k.slice(2);
        return [name, { ...typeOf(r[k]), letterSpacing: lsOf(name) }];
      }),
    ),
    space: { "0-5": Number(r["space-0-5"].replace("px", "")) },
    hit: Number(r.hit.replace("px", "")),
    radius: { bubble: Number(r["radius-bubble"].replace("px", "")) },
    shadow: { knob: r["shadow-knob"] },
    scrim: gradientOf(r.scrim),
    "scrim-top": gradientOf(r["scrim-top"]),
    art: Object.fromEntries(Object.keys(r).filter((k) => k.startsWith("art-")).map((k) => [k.slice(4), r[k].toUpperCase()])),
    theme: { light: theme(roles.light), dark: theme(roles.dark) },
  };
}

export function buildKitTs(kit) {
  return [
    `// Generated from ${PROTO}/tokens.css by packages/tokens/scripts/build.mjs. Do not edit.`,
    "// Kit v3 roles (prototype v3, approved 13 Dec 2026). Brand colours, type and spacing are in ../v2.",
    "// Mixed colours are written as #RRGGBBAA: color-mix(in srgb, X p%, transparent) is X at p% alpha.",
    `export const kitV3 = ${JSON.stringify(kit, null, 2)} as const;`,
    "",
  ].join("\n");
}

/**
 * The kit roles as CSS custom properties. `scope` is the selector set to write under:
 * { root, light, dark, system } where `system` goes inside a prefers-color-scheme: dark query.
 */
export function buildKitCss(roles, scope, header) {
  const decl = (obj, pad) => Object.entries(obj).map(([k, v]) => `${pad}--${k}: ${v};`).join("\n");
  // The prototype names its families --font-body; the brand tokens call them --font-family-body.
  const root = { ...roles.root };
  for (const f of ["body", "ui-title", "display"]) root[`font-family-${f}`] = root[`font-${f}`];
  const out = [header, `${scope.root} {`, decl(root, "  "), "}", `${scope.light} {`, decl(roles.light, "  "), "}", `${scope.dark} {`, decl(roles.dark, "  "), "}"];
  if (scope.system) out.push("@media (prefers-color-scheme: dark) {", `  ${scope.system} {`, decl(roles.dark, "    "), "  }", "}");
  return `${out.join("\n")}\n`;
}

/** The art set as a TS module of SVG strings (each file under 4 KB). */
export function buildArtTs(artDir) {
  const files = readdirSync(artDir).filter((f) => f.endsWith(".svg")).sort();
  const entries = files.map((f) => {
    const svg = readFileSync(resolve(artDir, f), "utf8").trim().replace(/\s*\n\s*/g, " ");
    return `  ${JSON.stringify(f.replace(/\.svg$/, ""))}: ${JSON.stringify(svg)},`;
  });
  return [
    `// Generated from ${PROTO}/art/*.svg by packages/tokens/scripts/build.mjs. Do not edit.`,
    "// The Nairobi art set: original flat SVG, no faces, no brands, no copied artwork (prototype v3, F6).",
    "export const ART_SVG = {",
    ...entries,
    "} as const;",
    "export type ArtName = keyof typeof ART_SVG;",
    "",
  ].join("\n");
}

/** Everything the v3 build writes, from the repo root. */
export function buildV3(repoRoot) {
  const roles = parseKitRoles(readFileSync(resolve(repoRoot, PROTO, "tokens.css"), "utf8"));
  const kit = kitV3(roles);
  return {
    roles,
    kit,
    ts: buildKitTs(kit),
    css: buildKitCss(
      roles,
      { root: ":root", light: ":root", dark: ':root[data-theme="dark"]', system: ':root:not([data-theme="light"])' },
      `/* Generated from ${PROTO}/tokens.css by packages/tokens/scripts/build.mjs. Do not edit. Load after ../v2/tokens.css. */`,
    ),
    art: buildArtTs(resolve(repoRoot, PROTO, "art")),
  };
}
