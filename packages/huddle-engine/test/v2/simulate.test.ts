// Made-up test data only. No real people, phone numbers or locations.
import { describe, expect, it } from "vitest";
import { makeGroup, reportLines, simulate } from "../../src/simulate-v2.js";

describe("the decision-rule simulation (F21)", () => {
  const report = simulate({ seed: "ps34", runs: 6000 });

  it("runs from a fixed seed: the same seed gives the same report", () => {
    expect(simulate({ seed: "ps34", runs: 600 })).toEqual(simulate({ seed: "ps34", runs: 600 }));
    expect(makeGroup("ps34", 7, 5)).toEqual(makeGroup("ps34", 7, 5));
    expect(simulate({ seed: "other", runs: 600 })).not.toEqual(simulate({ seed: "ps34", runs: 600 }));
  });

  it("covers every size from 1 to 12, both modes, and the hard cases", () => {
    for (let n = 1; n <= 12; n++) expect(report.bySize[n]).toBe(500);
    expect(report.byMode.simple).toBeGreaterThan(2000);
    expect(report.byMode.open).toBeGreaterThan(2000);
    for (const k of ["guests", "lateJoiners", "noVotes", "ties", "limits"] as const) expect(report.cases[k]).toBeGreaterThan(100);
    expect(report.secondBest).toBeGreaterThan(50);
    expect(report.byWhy.coin_flip).toBeGreaterThan(0);
    expect(report.byWhy.guard).toBeGreaterThan(0);
    expect(report.byStatus.nothing_passes).toBeGreaterThan(0);
    expect(report.byStatus["simply:no_second_best"]).toBeGreaterThan(0);
  });

  it("no run breaks a hard limit or ends without a next action", () => {
    expect(report.problems).toEqual([]);
    const results = Object.values(report.byStatus).reduce((a, b) => a + b, 0);
    const nexts = Object.values(report.byNext).reduce((a, b) => a + b, 0);
    expect(nexts).toBe(results);
  });

  it("the report has the lines the product doc carries", () => {
    const lines = reportLines(report);
    expect(lines[0]).toBe("Seed `ps34`, 6000 made-up groups.");
    expect(lines.at(-1)).toBe("Hard limits broken: 0.");
  });
});
