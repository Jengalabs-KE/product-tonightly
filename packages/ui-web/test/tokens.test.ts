import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
// @ts-expect-error plain JS build script
import { loadTokens, resolveTokens, resolveExtra, renderTs, renderCss } from "../scripts/sync-tokens.mjs";
import { tokens } from "../src/tokens/generated";

const pkg = resolve(__dirname, "..");

describe("tokens come from brand/tokens.json, colours bridged to brand/v2", () => {
  const raw = loadTokens();
  const t = resolveTokens(raw);
  const x = resolveExtra(raw, loadTokens(resolve(pkg, "src/tokens/extra.json")));
  it("generated.ts is up to date (run npm run tokens)", () => {
    expect(readFileSync(resolve(pkg, "src/tokens/generated.ts"), "utf8")).toBe(renderTs(t, x));
  });
  it("tokens.css is up to date (run npm run tokens)", () => {
    expect(readFileSync(resolve(pkg, "src/styles/tokens.css"), "utf8")).toBe(renderCss(t, x));
  });
  it("aliases are resolved", () => {
    expect(tokens.theme.light.primary).toBe("#2457F5");
    expect(tokens.theme.dark.bg).toBe("#17181C");
    expect(JSON.stringify(tokens)).not.toMatch(/\{[a-z]+\.[a-z]/);
  });
  it("light and dark name the same colours", () => {
    expect(Object.keys(tokens.theme.dark).sort()).toEqual(Object.keys(tokens.theme.light).sort());
  });
});
