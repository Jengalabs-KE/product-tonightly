import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildCss, buildTs } from "../scripts/lib.mjs";
import { fontFamilies, radius, space, themes, tokens } from "../src/v2";

const root = resolve(import.meta.dirname, "../../..");
const brandV2 = JSON.parse(readFileSync(resolve(root, "brand/v2/tokens.json"), "utf8"));
const ts = readFileSync(resolve(import.meta.dirname, "../src/v2/generated.ts"), "utf8");
const css = readFileSync(resolve(import.meta.dirname, "../src/v2/tokens.css"), "utf8");

/** CSS custom properties of one block of a stylesheet, normalised (no spaces, upper-case hex). */
function vars(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of text.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) out.set(m[1]!, m[2]!.replace(/\s+/g, "").toUpperCase());
  return out;
}
function block(text: string, selector: string): string {
  const at = text.indexOf(selector);
  if (at < 0) throw new Error(`no ${selector} block`);
  return text.slice(at, text.indexOf("}", at));
}

describe("v2 tokens (Cobalt, prototype v2)", () => {
  it("generated files match brand/v2/tokens.json (run `pnpm tokens` if this fails)", () => {
    expect(ts).toBe(buildTs(brandV2, { source: "brand/v2/tokens.json", systemFont: true }));
    expect(css).toBe(buildCss(brandV2, "brand/v2/tokens.json"));
  });

  it("snapshot of the generated token file", () => {
    expect(ts).toMatchSnapshot();
  });

  it("uses the decision 34 colours", () => {
    expect(themes.light.primary).toBe("#2457F5");
    expect(themes.dark.primary).toBe("#93B2FF");
    expect(themes.light.accent).toBe("#9B3CD9");
    expect(themes.dark.bg).toBe("#17181C");
  });

  it("uses the prototype's radii, gutter and system fonts", () => {
    expect([radius.md, radius.lg, radius.xl, radius.pill]).toEqual([12, 16, 24, 999]);
    expect(space.gutter).toBe(16);
    expect(space["cell-min"]).toBe(44);
    expect(tokens.typography["large-title"]).toMatchObject({ fontSize: 34, lineHeight: 41, fontWeight: 700, fontFamily: null });
    expect(tokens.typography.display.fontFamily).toBe("Figtree");
    expect(fontFamilies.body).toBeNull();
  });

  // The prototype's own tokens.css is built from the same brand file by design/prototype-v2/build-tokens.py.
  // Every colour, radius, space and theme value it defines must be the same here.
  it("every colour, radius, space and theme value equals design/prototype-v2/tokens.css", () => {
    const proto = readFileSync(resolve(root, "design/prototype-v2/tokens.css"), "utf8");
    const protoRoot = vars(block(proto, ":root{"));
    const ours = vars(block(css, ":root {"));
    const keys = [...protoRoot.keys()].filter((k) => /^(color-|radius-|space-)/.test(k));
    expect(keys.length).toBeGreaterThan(80);
    for (const k of keys) expect({ k, v: ours.get(k) }).toEqual({ k, v: protoRoot.get(k)!.replace(/^0PX$/, "0") });

    const protoLight = vars(block(proto, ".theme-light{"));
    const protoDark = vars(block(proto, ".theme-dark{"));
    for (const [k, v] of protoLight) if (k !== "color-scheme") expect({ k, v: ours.get(k) }).toEqual({ k, v });
    const oursDark = vars(block(css, ':root[data-theme="dark"] {'));
    for (const [k, v] of protoDark) expect({ k, v: oursDark.get(k) }).toEqual({ k, v });
    expect(protoDark.size).toBeGreaterThan(15);
  });

  // The motion block follows the design fix spec of 4 Dec (pdes01), which replaced the prototype's
  // --dur-* and --ease-* values: one scale, one curve, two springs. Old names stay as aliases.
  it("the motion block matches the design fix spec table, and the old names resolve", () => {
    const m = tokens.motion;
    expect([m.duration.press, m.duration.state, m.duration.move, m.duration.reduced]).toEqual(["120ms", "180ms", "240ms", "150ms"]);
    expect(m.easing.standard).toEqual([0.32, 0.72, 0, 1]);
    expect(m.easing.exit).toEqual([0.32, 0.72, 0, 1]);
    expect(m.easing.pop).toEqual([0.34, 1.2, 0.64, 1]);
    expect(m.spring.gentle).toEqual({ damping: 42, stiffness: 440, mass: 1 });
    expect(m.spring.pop).toEqual({ damping: 31, stiffness: 440, mass: 1 });
    // aliases
    expect(m.duration.instant).toBe(m.duration.press);
    expect(m.duration.fast).toBe(m.duration.state);
    for (const k of ["base", "slow", "celebrate"] as const) expect(m.duration[k]).toBe(m.duration.move);
    expect(m.easing.enter).toEqual(m.easing.standard);
    expect(m.easing.bounce).toEqual(m.easing.pop);
    const ours = vars(block(css, ":root {"));
    expect(ours.get("motion-duration-press")).toBe("120MS");
    expect(ours.get("motion-duration-base")).toBe("240MS");
    expect(ours.get("motion-easing-standard")).toBe("CUBIC-BEZIER(0.32,0.72,0,1)");
    // every duration in the block is on the scale
    for (const v of Object.values(m.duration)) expect(["120ms", "150ms", "180ms", "240ms"]).toContain(v);
  });

  // The streak flame and confetti take their colours from status and brand tokens (styles-game.css); they must exist.
  it("has the colours the play screens use", () => {
    const ours = vars(block(css, ":root {"));
    for (const k of ["color-status-warning-300", "color-status-error-300", "color-brand-cobalt-300", "color-gradient-cobalt", "color-neutral-grey-950"]) {
      expect(ours.has(k)).toBe(true);
    }
  });
});
