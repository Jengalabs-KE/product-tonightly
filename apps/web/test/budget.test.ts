/** The first-screen budget check (T50): it counts bytes and fails when a screen goes over 300 KB. */
import { describe, expect, it } from "vitest";
// @ts-expect-error plain script, no types
import { assetsOf, checkBudget, DEFAULT_BUDGET_BYTES, formatReport } from "../scripts/budget-lib.mjs";

const parts = (...sizes: number[]) => sizes.map((bytes, i) => ({ url: `/_next/static/chunks/${i}.js`, bytes }));

describe("first-screen budget", () => {
  it("is 300 KB", () => expect(DEFAULT_BUDGET_BYTES).toBe(300_000));

  it("passes a first screen under the budget", () => {
    const r = checkBudget([{ route: "/", parts: parts(120_000, 90_000) }]);
    expect(r.ok).toBe(true);
    expect(r.results[0].total).toBe(210_000);
  });

  it("fails an oversized first screen, and names the route", () => {
    const r = checkBudget([{ route: "/", parts: parts(100_000) }, { route: "/p/abc", parts: parts(200_000, 150_000) }]);
    expect(r.ok).toBe(false);
    expect(r.results.map((x: { over: boolean }) => x.over)).toEqual([false, true]);
    const text = formatReport(r);
    expect(text).toContain("OVER /p/abc");
    expect(text).toContain("Budget broken");
  });

  it("a screen of exactly 300 KB is kept; one byte more is over", () => {
    expect(checkBudget([{ route: "/", parts: parts(300_000) }]).ok).toBe(true);
    expect(checkBudget([{ route: "/", parts: parts(300_000, 1) }]).ok).toBe(false);
  });

  it("finds the scripts, styles and preloaded fonts a page names, same site only", () => {
    const html = `<head><link rel="stylesheet" href="/_next/static/css/a.css"/><link rel="preload" href="/_next/static/media/f.woff2" as="font" type="font/woff2"/>
      <link rel="preload" href="https://other.test/x.js" as="script"/><script src="/_next/static/chunks/m.js" async></script><link rel="icon" href="/icon.svg"/></head>`;
    expect(assetsOf(html).sort()).toEqual(["/_next/static/chunks/m.js", "/_next/static/css/a.css", "/_next/static/media/f.woff2"]);
  });
});
