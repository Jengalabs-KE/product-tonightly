// Shared by goodFor.test.tsx and buzzV2.test.tsx: reads the kit stylesheet and the tokens, so the tests can
// check sizes and colours from the rules the browser will apply (jsdom does no layout).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { kitV3, tokens } from "../src/v2";

export const pkg = resolve(import.meta.dirname, "..");
export const native = resolve(pkg, "../ui-native");
export const read = (...parts: string[]) => readFileSync(resolve(...parts), "utf8");

export const css = read(pkg, "src/v2/v2.css");
const tokensCss = read(pkg, "src/v2/tokens.css");

/** The one block this part added to v2.css: from its heading to the next section heading, or to the end of the file. */
export const BLOCK_MARK = "/* ---------- good-for chips and buzz parts";
const blockStart = css.indexOf(BLOCK_MARK);
const nextSection = css.indexOf("\n/* ----------", blockStart + BLOCK_MARK.length);
export const block = blockStart < 0 ? "" : css.slice(blockStart, nextSection < 0 ? css.length : nextSection);
/** The stylesheet without that block. */
export const cssWithoutBlock = css.replace(block, "");

export type Rule = { selectors: string[]; decl: Record<string, string> };

export function parseRules(source: string): Rule[] {
  const out: Rule[] = [];
  for (const m of source.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const decl: Record<string, string> = {};
    for (const d of m[2]!.split(";")) {
      const i = d.indexOf(":");
      if (i > 0) decl[d.slice(0, i).trim()] = d.slice(i + 1).trim();
    }
    out.push({ selectors: m[1]!.split(",").map((s) => s.trim().replace(/^\.p2\s+/, "")), decl });
  }
  return out;
}

export const blockRules = parseRules(block);
export const allRules = parseRules(css);

/** The declarations of the rule with exactly this selector (written without the leading ".p2 "). */
export function decl(selector: string, rules: Rule[] = blockRules): Record<string, string> {
  const found = rules.filter((r) => r.selectors.includes(selector));
  if (!found.length) throw new Error(`no rule for ${selector}`);
  return Object.assign({}, ...found.map((r) => r.decl));
}

/** A length in px: "44px", or a token variable such as var(--space-cell-min). */
export function px(value: string | undefined): number {
  if (!value) return Number.NaN;
  const v = /^var\((--[a-z0-9-]+)\)$/.exec(value.trim());
  const raw = v ? new RegExp(`${v[1]}:\\s*([^;]+);`).exec(tokensCss)?.[1] ?? "" : value;
  return /^-?[\d.]+px$/.test(raw.trim()) ? parseFloat(raw) : Number.NaN;
}

export type ThemeName = "light" | "dark";
export const THEMES: ThemeName[] = ["light", "dark"];

/** Hex colour with an alpha byte, as the kit's color-mix(… N%, transparent) gives. */
const alpha = (hex: string, a: number) => `${hex}${Math.round(a * 255).toString(16).padStart(2, "0").toUpperCase()}`;

/** The colour a role has in a theme: the kit v3 roles (prototype v3), the brand token roles, and the roles v2.css derives. */
export function role(theme: ThemeName, name: string): string {
  const t = tokens.theme[theme] as Record<string, string>;
  const k = kitV3.theme[theme] as Record<string, string>;
  const n = tokens.color.neutral;
  if (name in k && !name.startsWith("elev")) return k[name]!;
  if (name === "sheet-row") return theme === "dark" ? n["grey-800"] : t.surface!;
  if (name === "grouped-sheet") return theme === "dark" ? n["grey-900"] : t.bg!;
  if (name === "on-photo") return n.white;
  if (name === "photo-glass") return alpha(n["grey-950"], 0.45);
  const v = t[name];
  if (!v) throw new Error(`no role ${name}`);
  return v;
}

/** The role a declaration points at: "var(--text-muted)" gives "text-muted". */
export function roleOf(value: string | undefined): string {
  const m = /^var\(--([a-z0-9-]+)\)$/.exec((value ?? "").trim());
  if (!m) throw new Error(`not a token variable: ${value}`);
  return m[1]!;
}

/** What must never be typed in a part file or in the new style block: a hex colour, a raw palette token, a px font size, a px radius. */
export const NOT_TOKENS = /#[0-9a-fA-F]{3,8}\b|--color-(?:neutral|status|brand|vote)|tokens\.color|font-size|fontSize|font:\s*[\d.]|border-radius:\s*[\d.]|borderRadius:\s*[\d.]/;

/** The prop names of an exported props type, read from the source. */
export function propNames(source: string, type: string): string[] {
  const body = new RegExp(`export type ${type} = \\{([\\s\\S]*?)\\n\\};`).exec(source)?.[1];
  if (!body) throw new Error(`no type ${type}`);
  return [...body.matchAll(/^\s{2}([A-Za-z]+)\??:/gm)].map((m) => m[1]!).sort();
}

/** The export lines this part added to a kit's v2/index.ts (the lines that export from its three new files). */
export function newExports(indexSource: string): string[] {
  const lines = indexSource.split("\n").filter((l) => /from "\.\/(goodFor|buzz|goodForBuzzStories)";/.test(l));
  if (lines.length !== 3) throw new Error("expected three pui04 export lines");
  return lines;
}
