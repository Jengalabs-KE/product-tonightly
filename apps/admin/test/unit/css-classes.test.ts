import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Guard: the bench's field table once lost its styles when its class was renamed and the rules
 * in globals.css were not. The classes the bench table needs must have rules.
 */
const ADMIN = new URL("../..", import.meta.url).pathname;
const read = (p: string) => readFileSync(join(ADMIN, p), "utf8");

const css = read("app/globals.css");
const hasRule = (cls: string) => new RegExp(`\\.${cls}(?![\\w-])`).test(css);

describe("queue bench field table styles", () => {
  const bench = read("src/components/QueueBench.tsx");

  it("uses the class the stylesheet styles", () => {
    expect(bench).toContain('<table className="fields" data-testid="fields">');
  });

  it("has a rule for the table and for its evidence and edited rows", () => {
    for (const cls of ["fields", "has-evidence", "edited"]) {
      expect(hasRule(cls), `.${cls} has no rule in globals.css`).toBe(true);
    }
    expect(css).toMatch(/\.fields tr\.has-evidence td:first-child::after\s*\{[^}]*●/);
    expect(css).toMatch(/\.fields tr\.edited td:last-child\s*\{[^}]*background/);
  });

  it("every class on the bench's table and rows has a rule", () => {
    const table = bench.slice(bench.indexOf('aria-label="Fields"'));
    const m = table.match(/<table className="([^"]+)"/);
    expect(m).not.toBeNull();
    for (const cls of m![1]!.split(/\s+/)) expect(hasRule(cls), `.${cls} has no rule`).toBe(true);
  });
});
