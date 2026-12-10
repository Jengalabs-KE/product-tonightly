import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(`../../apps/web/${p}`, import.meta.url), "utf8");

describe("plmn07 fix1 (minor review findings)", () => {
  it("the web optimistic hook fades a reverted value for REVERT_FADE_MS", () => {
    const src = read("src/consumer/lib/optimistic.ts");
    expect(src).toContain("beforeRevert: () => {");
    expect(src).toContain("setReverting(true)");
    expect(src).toMatch(/setTimeout\(\(\) => setReverting\(false\), REVERT_FADE_MS\)/);
    expect(src).toMatch(/return \{ run, toast, toastProps, dismissToast, reverting \}/);
  });

  it("the plan sheet's Close button is 44 by 44", () => {
    const css = read("src/consumer/plan/plan.css");
    expect(css).toMatch(/\.p2 \.plw-sheet \.gb\.sm \{ min-width: 44px; min-height: 44px; \}/);
  });

  it("a tinted button and a grouped list on a card have their own fill in dark", () => {
    const css = read("src/consumer/plan/plan.css");
    expect(css).toMatch(/\.p2 \.plw-card \.btn\.tinted, \.p2 \.plw-itson \.btn\.tinted, \.p2 \.grp \.btn\.tinted \{ background: var\(--fill-2\); \}/);
    expect(css).toMatch(/\.p2 \.plw-card \.grp \{ background: var\(--fill\);/);
  });

  it("web search marks a picked area's centre as an area point", () => {
    const src = read("app/(consumer)/search/model.ts");
    expect(src).toContain('pointFrom: area ? "area" : undefined');
  });
});
