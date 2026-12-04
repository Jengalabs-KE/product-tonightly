import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildCss, buildTs, flatten, resolveValue } from "../scripts/lib.mjs";
import { themes, tokens } from "../src";

const read = (p: string) => JSON.parse(readFileSync(resolve(import.meta.dirname, "../../..", p), "utf8"));
// The v1 -> v2 bridge (design fix spec 4 Dec, decision 3): v1 names, type and spacing; v2 colours and motion.
const v2 = read("brand/v2/tokens.json");
const brand = { ...read("brand/tokens.json"), color: v2.color, theme: v2.theme, motion: v2.motion };

describe("tokens", () => {
  it("resolves aliases to hex colours (bridged to v2 Cobalt)", () => {
    expect(themes.light.primary).toBe("#2457F5");
    expect(themes.light["primary-fill"]).toBe("#2457F5");
    expect(themes.dark["primary-fill"]).toBe("#2457F5");
    expect(themes.dark["on-primary-fill"]).toBe("#FFFFFF");
    expect(themes.dark.bg).toBe("#17181C");
    expect(tokens.typography.display.fontFamily).toBe("Bricolage Grotesque");
  });

  it("fails loudly on an unknown alias", () => {
    const flat = flatten({ a: { $value: "{b.c}" } });
    expect(() => resolveValue("{b.c}", flat)).toThrow(/Unknown token alias/);
  });

  it("generated files match brand/tokens.json (run `pnpm tokens` if this fails)", () => {
    const ts = readFileSync(resolve(import.meta.dirname, "../src/generated.ts"), "utf8");
    const css = readFileSync(resolve(import.meta.dirname, "../src/tokens.css"), "utf8");
    expect(ts).toBe(buildTs(brand));
    expect(css).toBe(buildCss(brand));
  });

  it("writes CSS variables for themes and spacing", () => {
    const css = buildCss(brand);
    expect(css).toContain("--primary: #2457F5;");
    expect(css).toContain("--space-4: 16px;");
    expect(css).toContain('[data-theme="dark"]');
  });
});
