import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildCss, buildTs, flatten, resolveValue } from "../scripts/lib.mjs";
import { themes, tokens } from "../src";

const brand = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../brand/tokens.json"), "utf8"));

describe("tokens", () => {
  it("resolves aliases to hex colours", () => {
    expect(themes.light.primary).toBe("#5B2EDB");
    expect(themes.dark.bg).toBe("#1C1A21");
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
    expect(css).toContain("--primary: #5B2EDB;");
    expect(css).toContain("--space-4: 16px;");
    expect(css).toContain('[data-theme="dark"]');
  });
});
