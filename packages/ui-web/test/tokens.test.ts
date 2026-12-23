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
  it("the old --duration-* and --ease-* names point at the --motion-* names", () => {
    const css = readFileSync(resolve(pkg, "src/styles/tokens.css"), "utf8");
    for (const k of Object.keys(tokens.motion.duration)) {
      expect(css).toContain(`  --duration-${k}: var(--motion-duration-${k});`);
      expect(css).toMatch(new RegExp(`--motion-duration-${k}: \\d+ms;`));
    }
    for (const k of Object.keys(tokens.motion.easing)) {
      expect(css).toContain(`  --ease-${k}: var(--motion-easing-${k});`);
      expect(css).toMatch(new RegExp(`--motion-easing-${k}: cubic-bezier\\(`));
    }
    // No old name carries a value of its own.
    expect(css).not.toMatch(/--(duration|ease)-[\w-]+:(?! var\(--motion-)/);
  });
  it("has the spring curves, and switches them off under Reduce Motion", () => {
    const css = readFileSync(resolve(pkg, "src/styles/tokens.css"), "utf8");
    for (const k of Object.keys(tokens.motion.spring)) {
      expect(css).toContain(`  --motion-spring-${k}: linear(0, `);
      expect(css).toMatch(new RegExp(`--motion-spring-${k}-duration: \\d+ms;`));
    }
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toContain("--motion-spring-snappy: var(--motion-easing-standard);");
    expect(reduced).toContain("--motion-spring-pop-duration: var(--motion-duration-reduced);");
  });
  it.each([
    ["src/styles/tokens.css", ":root"],
    ["src/v2/tokens.css", ".p2"],
    ["../tokens/src/tokens.css", ":root"],
    ["../tokens/src/v2/tokens.css", ":root"],
  ])("%s gives a browser without linear() a plain curve for every spring, so the line is not lost", (file, root) => {
    const css = readFileSync(resolve(pkg, file), "utf8");
    const at = css.indexOf("@supports not (transition-timing-function: linear(0, 1)) {");
    expect(at).toBeGreaterThan(css.lastIndexOf("--motion-spring-pop: linear("));
    // Before the Reduce Motion block, so that block still wins.
    expect(at).toBeLessThan(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    const block = css.slice(at, css.indexOf("\n}", at));
    expect(block).toContain(`\n  ${root} {`);
    for (const k of Object.keys(tokens.motion.spring)) {
      expect(block).toContain(`--motion-spring-${k}: var(--motion-easing-${k === "pop" ? "pop" : "standard"});`);
    }
  });
  it("the v2 kit's copy keeps the Reduce Motion block on its own root, not :root", () => {
    const css = readFileSync(resolve(pkg, "src/v2/tokens.css"), "utf8");
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.p2 \{\s*--motion-spring-/);
    expect(css).not.toMatch(/^\s*:root/m);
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
