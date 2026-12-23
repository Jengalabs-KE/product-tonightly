// The fonts load late on purpose (T50), so what stands in for them has to be the same width or lines move.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

const read = (p: string) => readFileSync(resolve(__dirname, "../../../app", p), "utf8");
const css = read("globals.css");
const layout = read("layout.tsx");

it("every weight we load has a sized stand-in for Arial and for Roboto", () => {
  for (const [family, weights] of [["Display", ["700", "800"]], ["Body", ["400", "500", "600", "700"]]] as const) {
    expect(layout).toContain(`weight: [${weights.map((w) => `"${w}"`).join(", ")}]`);
    for (const w of weights) for (const near of ["Arial", "Roboto"]) {
      const face = css.split("\n").find((l) => l.startsWith(`@font-face { font-family: "${family} near ${near}"; font-weight: ${w};`));
      expect(face, `${family} ${w} ${near}`).toMatch(/size-adjust: [\d.]+%; ascent-override: [\d.]+%; descent-override: [\d.]+%/);
      expect(face).not.toContain("url(");
    }
  }
});
it("the stand-ins come after our fonts and before the plain system font, and next/font adds none of its own", () => {
  expect(css).toMatch(/--font-display: var\(--nf-display\), [^;]*"Display near Arial", "Display near Roboto", system-ui/);
  expect(css).toMatch(/--font-body: var\(--nf-body\), [^;]*"Body near Arial", "Body near Roboto", system-ui/);
  expect(layout.match(/adjustFontFallback: false/g)).toHaveLength(2);
});
