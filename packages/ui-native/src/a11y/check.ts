import { contrast, AA } from "./contrast";
import { pairs, type Pair } from "./pairs";
import { themeColors, type ThemeName } from "../tokens/extra";

export type PairResult = Pair & { theme: ThemeName; fgHex: string; bgHex: string; ratio: number; need: number; pass: boolean };

const pick = (theme: ThemeName, v: string) => (v.startsWith("#") ? v : (themeColors[theme] as Record<string, string>)[v]!);

export function checkPairs(): PairResult[] {
  const out: PairResult[] = [];
  for (const theme of ["light", "dark"] as const) {
    for (const p of pairs) {
      const fgHex = pick(theme, p.fg);
      const bgHex = pick(theme, p.bg);
      if (!fgHex || !bgHex) throw new Error(`Unknown colour key in pair "${p.use}"`);
      const base = p.base ? pick(theme, p.base) : pick(theme, "bg");
      const ratio = contrast(fgHex, bgHex, base);
      const need = AA[p.level];
      out.push({ ...p, theme, fgHex, bgHex, ratio, need, pass: ratio >= need });
    }
  }
  return out;
}
