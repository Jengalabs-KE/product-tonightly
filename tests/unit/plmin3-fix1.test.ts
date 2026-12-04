import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Source checks for plmin3-fix1 (the files are named in each test).
const web = (path: string) => readFileSync(new URL(`../../apps/web/${path}`, import.meta.url), "utf8");

describe("plmin3-fix1", () => {
  it("the plan invite card for a link that cannot be read has a neutral title, not the site words", () => {
    const src = web("app/(guest)/p/[code]/opengraph-image.tsx");
    const failed = src.slice(src.indexOf("if (!r.ok)"), src.indexOf("const p = r.preview"));
    expect(failed).toContain('title: "A plan on Plansy"');
    expect(failed).not.toContain("siteCard");
  });

  it("the get-the-app heading says Plansy", () => {
    const src = web("app/(consumer)/get-the-app/page.tsx");
    expect(src).toContain("Plansy for your phone");
    expect(src).not.toMatch(/Tonightly for your phone/);
  });
});
