import { describe, expect, it } from "vitest";
import { contrast, composite } from "../src/a11y/contrast";
import { checkPairs } from "../src/a11y/check";

describe("contrast maths", () => {
  it("matches the brand table", () => {
    expect(contrast("#221C2B", "#FAF7F2")).toBeCloseTo(15.49, 1);
    expect(contrast("#FFFFFF", "#5B2EDB")).toBeCloseTo(7.35, 1);
    expect(contrast("#FFFFFF", "#FF8A4C")).toBeCloseTo(2.34, 1);
  });
  it("composites translucent colours", () => {
    expect(composite("#00000080", "#FFFFFF")).toBe("#7F7F7F");
  });
});

describe("every colour pair the kit draws passes WCAG AA", () => {
  for (const r of checkPairs()) {
    it(`${r.theme}: ${r.use} (${r.fgHex} on ${r.bgHex})`, () => {
      expect(r.ratio, `${r.ratio.toFixed(2)} < ${r.need}`).toBeGreaterThanOrEqual(r.need);
    });
  }
});
