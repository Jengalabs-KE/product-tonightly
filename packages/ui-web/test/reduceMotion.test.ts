// Under Reduce Motion nothing moves, but a short fade stays (design/MOTION.md). The kit sits on <body>
// (.tn-root), so what its blanket rule switches off, and what outranks it, is what people see.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(resolve(import.meta.dirname, "../src", p), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const reduceBlocks = (css: string) => [...css.matchAll(/@media \(prefers-reduced-motion: reduce\) \{\n([\s\S]*?)\n\}/g)].map((m) => m[1]).join("\n");
const kit = reduceBlocks(read("styles/kit.css"));
const v2 = reduceBlocks(read("v2/v2.css"));
/** The declarations of the reduce rule whose selector list names `selector`. */
const rule = (css: string, selector: string) =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => m[1]!.split(",").some((s) => s.trim() === selector))?.[2] ?? "";

describe("Reduce Motion on the web: only fades", () => {
  it("transitions are cut to the 150 ms fade of opacity and fill, not switched off", () => {
    const all = rule(kit, ".tn-root *");
    expect(all).not.toMatch(/transition: none/);
    expect(all).toContain("transition-property: opacity, background-color !important;");
    expect(all).toContain("transition-duration: var(--motion-duration-reduced, 150ms) !important;");
    expect(all).toContain("transition-delay: 0s !important;");
  });
  it("animations stay off unless a rule asks for a fade by name", () => {
    expect(rule(kit, ".tn-root *")).toContain("animation: none !important;");
  });
  it.each([".p2 .pl-fade", ".p2 .pl-bounce", ".p2 .pl-rise", ".p2 .pl-roll", ".p2 .pl-grow", ".p2 .pl-land", ".p2 .pl-stamp-stage.land", ".p2 .tl-panel > *"])(
    "%s fades, and outranks the blanket rule",
    (selector) => {
      expect(rule(v2, selector)).toContain("animation: pl-fade var(--motion-duration-reduced) var(--motion-easing-standard) both !important;");
    },
  );
  it("the newer kit's button spinner still appears, as a still ring", () => {
    expect(rule(v2, ".p2 .btn .spinner")).toContain("animation: p2-show 0s linear 300ms forwards !important;");
  });
});
