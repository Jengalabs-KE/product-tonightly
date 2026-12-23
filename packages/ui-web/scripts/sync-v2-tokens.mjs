// Brand v2 tokens for the web kit, from packages/tokens (built from brand/v2/tokens.json):
// - src/v2/tokens.ts: a copy of packages/tokens/src/v2/generated.ts;
// - src/v2/tokens.css: packages/tokens/src/v2/tokens.css scoped to the kit's .p2 root, plus one class per text style.
// - kit v3 (prototype v3, approved 13 Dec 2026): src/v2/kitV3.ts and src/v2/art.ts are copies of packages/tokens/src/v3,
//   and the kit v3 roles are appended to src/v2/tokens.css under the same .p2 scope (they win over v2's own roles).
// --check fails when any file is stale.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildKitCss, parseKitRoles, PROTO } from "../../tokens/scripts/v3.mjs";

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tokensDir = resolve(pkg, "../tokens/src/v2");
const ts = `// Copy of packages/tokens/src/v2/generated.ts (run \`pnpm tokens:v2\`). Do not edit.\n${readFileSync(resolve(tokensDir, "generated.ts"), "utf8")}`;

const FAMILY = { display: "var(--font-family-display)", "ui-title": "var(--font-family-ui-title)", body: "var(--font-family-body)" };
// Which family each text style uses in brand/v2/tokens.json (the TS copy keeps only "Figtree" or null).
const brand = JSON.parse(readFileSync(resolve(pkg, "../../brand/v2/tokens.json"), "utf8"));
const typeRules = Object.entries(brand.typography)
  .filter(([, v]) => v && typeof v === "object" && "$value" in v)
  .map(([name, v]) => {
    const t = v.$value;
    const fam = FAMILY[String(t.fontFamily).replace(/^\{font\.family\.|\}$/g, "")];
    if (!fam) throw new Error(`Unknown font family for ${name}: ${t.fontFamily}`);
    // rem, so text follows the browser's text size setting (16px = 1rem).
    return `.p2 .t-${name} { font: ${t.fontWeight} ${t.fontSize / 16}rem/${t.lineHeight / 16}rem ${fam}; letter-spacing: ${t.letterSpacing}px; }`;
  });

const scoped = readFileSync(resolve(tokensDir, "tokens.css"), "utf8")
  .replace("/* Generated from", "/* Scoped copy, made by packages/ui-web/scripts/sync-v2-tokens.mjs. Source: generated from")
  .replace(":root {", ".p2 {")
  .replace(':root:not([data-theme="light"]) {', ".p2.p2-system {")
  .replace(':root[data-theme="dark"] {', ".p2.p2-dark {")
  .replace(/(@supports not \(transition-timing-function: linear\(0, 1\)\) \{\s*):root \{/, "$1.p2 {")
  .replace(/(@media \(prefers-reduced-motion: reduce\) \{\s*):root \{/, "$1.p2 {");
if (!scoped.includes(".p2.p2-dark {") || !scoped.includes(".p2.p2-system {") || scoped.includes(":root")) throw new Error("tokens.css changed shape; update sync-v2-tokens.mjs");
// Kit v3 roles, scoped like the brand tokens above, plus a class for each text style v3 adds.
const v3Dir = resolve(pkg, "../tokens/src/v3");
const roles = parseKitRoles(readFileSync(resolve(pkg, "../..", PROTO, "tokens.css"), "utf8"));
const kitCss = buildKitCss(roles, { root: ".p2", light: ".p2", dark: ".p2.p2-dark", system: ".p2.p2-system" }, `/* Kit v3 roles (prototype v3), from ${PROTO}/tokens.css. */`);
const kitTypes = Object.keys(roles.root).filter((k) => k.startsWith("t-")).map((k) => {
  const [, w, size, lh, fam] = roles.root[k].match(/^(\d+) (\d+)px\/(\d+)px var\(--font-([\w-]+)\)$/);
  const ls = roles.root[`ls-${k.slice(2)}`] ?? "0px";
  return `.p2 .${k} { font: ${w} ${size / 16}rem/${lh / 16}rem var(--font-family-${fam}); letter-spacing: ${ls}; }`;
});
const css = `${scoped}\n/* Text styles (Apple text styles; Figtree only for display) */\n${typeRules.join("\n")}\n${kitCss}${kitTypes.join("\n")}\n`;
const copied = (f) => `// Copy of packages/tokens/src/v3/${f} (run \`pnpm tokens:v2\`). Do not edit.\n${readFileSync(resolve(v3Dir, f), "utf8")}`;
const outKit = resolve(pkg, "src/v2/kitV3.ts");
const outArt = resolve(pkg, "src/v2/art.ts");

const outTs = resolve(pkg, "src/v2/tokens.ts");
const outCss = resolve(pkg, "src/v2/tokens.css");
if (process.argv.includes("--check")) {
  const stale = [[outTs, ts], [outCss, css], [outKit, copied("generated.ts")], [outArt, copied("art.ts")]].filter(([p, want]) => {
    try { return readFileSync(p, "utf8") !== want; } catch { return true; }
  });
  if (stale.length) {
    console.error(`Out of date: ${stale.map(([p]) => p).join(", ")}. Run pnpm tokens:v2`);
    process.exit(1);
  }
} else {
  writeFileSync(outTs, ts);
  writeFileSync(outCss, css);
  writeFileSync(outKit, copied("generated.ts"));
  writeFileSync(outArt, copied("art.ts"));
  console.log("Wrote src/v2/tokens.ts, src/v2/tokens.css, src/v2/kitV3.ts and src/v2/art.ts");
}
