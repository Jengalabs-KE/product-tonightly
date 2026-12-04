/**
 * Keeps the suite in step with plan/12 section 4 and with README.md, and
 * checks the plan walk itself refuses what the state machine refuses.
 */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ROWS, WORKSTREAMS, coverageTable } from "./harness/rows.js";
import { HoldRegister, IllegalStep, PlanWalk } from "./harness/walk.js";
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

  it("a swap while a request is unanswered withdraws it: swap, then book again is legal (T20/T21 from booking)", () => {
    for (const swap of ["T20", "T21"] as const) {
      const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T2").go("T7").go(swap);
      expect(w.state).toBe("locked");
      expect(() => w.go("T7")).not.toThrow();
    }
  });

  it("every step that leaves booking clears the attempt (T9a, T9b, T10 is not from booking, T12, T25 after booked)", () => {
    const cancelled = new PlanWalk("pick_place", at("16:00")).go("T1").go("T2").go("T7").go("T12");
    expect(cancelled.state).toBe("cancelled");
    for (const [step] of [["T9a"], ["T9b"]] as const) {
      const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T2").go("T7").go(step).go("T7");
      expect(w.state).toBe("booking");
    }
    const lost = new PlanWalk("pick_place", at("16:00")).go("T1").go("T2").go("T7").go("T8").go("T25").go("T7");
    expect(lost.state).toBe("booking");
    const reopen = new PlanWalk("pick_place", at("16:00")).go("T1").go("T2").go("T7").go("T8").go("T10", "open").go("T2").go("T7");
    expect(reopen.state).toBe("booking");
  });

  it("T23 is refused with no hold armed, and a hold confirms to booked only from locked", () => {
    expect(() => new PlanWalk("pick_place", at("16:00")).go("T1").go("T23", "locked")).toThrow(/needs a hold/);
    const open = new PlanWalk("pick_place", at("16:00")).go("T1").go("T22");
    expect(() => open.go("T23", "booked")).toThrow(/only when the plan has locked/);
    const ok = new PlanWalk("pick_place", at("16:00")).go("T1").go("T22").go("T2").go("T23", "booked");
    expect(ok.state).toBe("booked");
  });

  it("a hold ends when the plan is cancelled, so a new plan may hold", () => {
    const holds = new HoldRegister();
    const a = new PlanWalk("pick_place", at("16:00"), { holds, crewNight: "n", planId: "a" }).go("T1").go("T22").go("T12");
    expect(a.state).toBe("cancelled");
    expect(() => new PlanWalk("pick_place", at("16:00"), { holds, crewNight: "n", planId: "b" }).go("T1").go("T22")).not.toThrow();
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

  it("a move ends the hold, and a new hold can be asked after it (plan/12 2.5)", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T22").go("T13");
    expect(() => w.go("T22")).not.toThrow();
  });

  it("a re-open ends the hold, and a new hold can be asked once the vote is open (T10, 2.3)", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T22").go("T2").go("T10", "open");
    expect(() => w.go("T22")).not.toThrow();
  });

  it("a swap or a quick re-pick ends the hold, so a stale hold cannot confirm (T20, T21)", () => {
    for (const swap of ["T20", "T21"] as const) {
      const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T22").go("T2").go(swap);
      expect(() => w.go("T23", "booked")).toThrow(/needs a hold/);
    }
  });

  it("a hold released by a move frees the crew-night register for another plan", () => {
    const holds = new HoldRegister();
    new PlanWalk("pick_place", at("16:00"), { holds, crewNight: "n", planId: "a" }).go("T1").go("T22").go("T13");
    expect(() => new PlanWalk("pick_place", at("16:00"), { holds, crewNight: "n", planId: "b" }).go("T1").go("T22")).not.toThrow();
  });

  it("the clock cannot pass a pending timer: fire or cancel it first", () => {
    const w = new PlanWalk("pick_place", at("10:00")).go("T1").go("T2").go("T7").go("T8").arm("K14", at("17:00"));
    expect(() => w.to(at("18:30"))).toThrow(/pending timers K14/);
    w.fire("K14");
    expect(() => w.to(at("18:30"))).not.toThrow();
    const c = new PlanWalk("pick_place", at("10:00")).go("T1").arm("K2", at("11:00")).cancel("K2");
    expect(() => c.to(at("18:30"))).not.toThrow();
  });
});
