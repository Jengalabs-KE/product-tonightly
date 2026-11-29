/** WCAG 2.1 contrast helpers. Colours are #RGB, #RRGGBB or #RRGGBBAA. */
export type Rgba = { r: number; g: number; b: number; a: number };

export function parseHex(hex: string): Rgba {
  let h = hex.replace("#", "").trim();
  if (h.length === 3 || h.length === 4) h = h.split("").map((x) => x + x).join("");
  if (!/^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(h)) throw new Error(`Not a hex colour: ${hex}`);
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
  return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) / 255 : 1 };
}

/** Lay a translucent colour over an opaque one. */
export function composite(fg: string, bg: string): string {
  const f = parseHex(fg);
  const b = parseHex(bg);
  const mix = (x: number, y: number) => Math.round(x * f.a + y * (1 - f.a));
  const hex = (n: number) => n.toString(16).padStart(2, "0");
  return `#${hex(mix(f.r, b.r))}${hex(mix(f.g, b.g))}${hex(mix(f.b, b.b))}`.toUpperCase();
}

export function luminance(hex: string): number {
  const { r, g, b } = parseHex(hex);
  const ch = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

/** Contrast ratio of text `fg` on `bg`. A translucent fg or bg is laid over `base` (default white) first. */
export function contrast(fg: string, bg: string, base = "#FFFFFF"): number {
  const solidBg = parseHex(bg).a < 1 ? composite(bg, base) : bg;
  const solidFg = parseHex(fg).a < 1 ? composite(fg, solidBg) : fg;
  const l1 = luminance(solidFg);
  const l2 = luminance(solidBg);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

/** AA: 4.5 for body text, 3 for large text (18.66px bold / 24px regular) and for non-text parts (icons, borders, focus rings). */
export type Level = "text" | "large" | "ui";
export const AA: Record<Level, number> = { text: 4.5, large: 3, ui: 3 };

export const passesAA = (fg: string, bg: string, level: Level = "text", base?: string) =>
  contrast(fg, bg, base) >= AA[level];
