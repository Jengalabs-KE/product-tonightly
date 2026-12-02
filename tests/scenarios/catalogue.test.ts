/**
 * Keeps the suite in step with plan/12 section 4 and with README.md, and
 * checks the plan walk itself refuses what the state machine refuses.
 */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ROWS, WORKSTREAMS, coverageTable } from "./harness/rows.js";
import { IllegalStep, PlanWalk } from "./harness/walk.js";
import { at } from "./harness/world.js";

const here = fileURLToPath(new URL(".", import.meta.url));
const repo = fileURLToPath(new URL("../../", import.meta.url));

/** The rows of plan/12 section 4: number and outcome. */
function planRows(): { n: number; outcome: string }[] {
  const text = readFileSync(`${repo}plan/12-group-loop-build-out.md`, "utf8");
  const start = text.indexOf("## 4. Every outcome");
  const end = text.indexOf("\n## ", start + 5);
  return text
    .slice(start, end)
    .split("\n")
    .map((l) => /^\| (\d+) \| (.+?) \|/.exec(l))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => ({ n: Number(m[1]), outcome: m[2]!.replace(/\*\*/g, "").replace(/"/g, "").trim() }));
}

describe("the scenario catalogue", () => {
  it("has the 45 rows of plan/12 section 4, in order, with the same outcomes", () => {
    const fromPlan = planRows();
    expect(fromPlan).toHaveLength(45);
    expect(ROWS.map((r) => r.n)).toEqual(fromPlan.map((r) => r.n));
    for (const r of ROWS) {
      const p = fromPlan.find((x) => x.n === r.n)!;
      expect(p.outcome.toLowerCase(), `row ${r.n}`).toBe(r.outcome.replace(/"/g, "").toLowerCase());
    }
  });

  it("marks exactly rows 2, 3, 18, 26, 27 and 42 as open vote only", () => {
    expect(ROWS.filter((r) => r.openVoteOnly).map((r) => r.n)).toEqual([2, 3, 18, 26, 27, 42]);
  });

  it("has exactly one SC-<n> test per row across the test files", () => {
    const files = readdirSync(here).filter((f) => /^sc-.*\.test\.ts$/.test(f));
    const seen = files.flatMap((f) => [...readFileSync(`${here}${f}`, "utf8").matchAll(/^row\((\d+),/gm)].map((m) => Number(m[1])));
    expect([...seen].sort((a, b) => a - b)).toEqual(ROWS.map((r) => r.n));
  });

  it("names a known workstream for every pending row", () => {
    for (const r of ROWS) {
      for (const w of r.waitsFor) expect(Object.keys(WORKSTREAMS), `row ${r.n}`).toContain(w);
    }
  });

  it("README.md carries the coverage table built from the catalogue", () => {
    const readme = readFileSync(`${here}README.md`, "utf8");
    expect(readme).toContain(coverageTable());
  });
});

describe("the plan walk", () => {
  it("refuses a transition from the wrong state", () => {
    const w = new PlanWalk("pick_place", at("16:00"));
    expect(() => w.go("T7")).toThrow(IllegalStep);
    w.go("T1");
    expect(() => w.go("T8")).toThrow(IllegalStep);
    expect(() => w.go("T25")).toThrow(IllegalStep);
  });

  it("refuses a second hold on one plan, and a hold on a locked plan unless shape D", () => {
    const a = new PlanWalk("pick_place", at("16:00")).go("T1").go("T22");
    expect(() => a.go("T22")).toThrow(IllegalStep);
    const b = new PlanWalk("pick_place", at("16:00")).go("T1").go("T2");
    expect(() => b.go("T22")).toThrow(IllegalStep);
    expect(() => new PlanWalk("rsvp", at("16:00")).go("T1").go("T22")).not.toThrow();
  });

  it("fails the pass line on a live plan or a pending timer", () => {
    const live = new PlanWalk("pick_place", at("16:00")).go("T1");
    expect(() => live.end()).toThrow(/not an end state/);
    const timer = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K2", at("17:45")).go("T12");
    expect(() => timer.end()).toThrow(/K2/);
  });

  it("never moves the clock back and never arms a timer on an ended plan", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").to(at("17:00"));
    expect(() => w.to(at("16:30"))).toThrow(IllegalStep);
    w.go("T12");
    expect(() => w.arm("K2", at("17:45"))).toThrow(IllegalStep);
  });
});
