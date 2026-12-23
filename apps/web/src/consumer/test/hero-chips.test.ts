// The white-on-night chips belong to the dark banner only. The same row class is used below it, on the pale page
// (Area and When), where the chips must keep the kit's own colours.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = readFileSync(new URL("../consumer.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

it("every colour rule for the hero chips is scoped to the banner", () => {
  const selectors = [...css.matchAll(/([^{}]*\.c-hero-chips a[^{}]*)\{/g)].map((m) => m[1]!.trim());
  expect(selectors.length).toBeGreaterThan(0);
  for (const s of selectors) expect(s).toMatch(/^\.c-hero \.c-hero-chips a/);
});
