// Shared by goodFor.test.tsx and buzzV2.test.tsx. The phone kit renders through react-native-web in jsdom,
// so the tests read the styles each element was given (jsdom does no layout).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { themeColors } from "../src/v2";
import { parseHex } from "../src/a11y/contrast";

export const pkg = resolve(import.meta.dirname, "..");
export const web = resolve(pkg, "../ui-web");
export const read = (...parts: string[]) => readFileSync(resolve(...parts), "utf8");

export type ThemeName = "light" | "dark";
export const THEMES: ThemeName[] = ["light", "dark"];
export const colors = themeColors;

/** A colour as the browser prints it in a style: "rgb(23, 24, 28)" or "rgba(23, 24, 28, 0.06)". */
function parsePrinted(value: string) {
  const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/.exec(value.trim());
  if (!m) throw new Error(`not a printed colour: "${value}"`);
  return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
}

/** True when a style's colour is this token colour (alpha to two places, as the browser prints it). */
export function sameColour(printed: string, hex: string): boolean {
  const p = parsePrinted(printed);
  const t = parseHex(hex);
  return p.r === t.r && p.g === t.g && p.b === t.b && Math.abs(p.a - t.a) < 0.006;
}

/** A token colour in both forms it can show up in the rendered page (lower case). */
export function forms(hex: string): string[] {
  const t = parseHex(hex);
  return [hex.toLowerCase(), `rgb(${t.r}, ${t.g}, ${t.b})`];
}

export const px = (value: string) => (/^-?[\d.]+px$/.test(value) ? parseFloat(value) : Number.NaN);

/** What must never be typed in a part file: a hex colour, a raw palette token, a px font size, a px radius. */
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
