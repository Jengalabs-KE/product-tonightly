import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
// @ts-expect-error plain JS build script
import { loadTokens, resolveTokens, resolveExtra, renderTs } from "../scripts/sync-tokens.mjs";
import { tokens, extra } from "../src/tokens/generated";

const pkg = resolve(__dirname, "..");

describe("tokens come from brand/tokens.json, colours bridged to brand/v2", () => {
  it("generated.ts is up to date (run npm run tokens)", () => {
    const raw = loadTokens();
    const x = resolveExtra(raw, loadTokens(resolve(pkg, "src/tokens/extra.json")));
    expect(readFileSync(resolve(pkg, "src/tokens/generated.ts"), "utf8")).toBe(renderTs(resolveTokens(raw), x));
  });
  it("numbers are unitless (dp) for React Native", () => {
    expect(tokens.space[4]).toBe(16);
    expect(tokens.radius.lg).toBe(20);
    expect(tokens.typography.body.fontSize).toBe(15);
  });
  it("light and dark name the same colours", async () => {
    expect(Object.keys(tokens.theme.dark).sort()).toEqual(Object.keys(tokens.theme.light).sort());
    expect(Object.keys((await import("../src/tokens/generated")).extra.dark).length).toBeGreaterThan(0);
  });
  it("dark button reference fill: light keeps ink and white, dark lifts to grey-200 with grey-950 text", () => {
    expect(extra.light["button-dark"]).toBe("#17181C");
    expect(extra.light["on-button-dark"]).toBe("#FFFFFF");
    expect(extra.dark["button-dark"]).toBe("#D3D6DC");
    expect(extra.dark["on-button-dark"]).toBe("#17181C");
  });
});
