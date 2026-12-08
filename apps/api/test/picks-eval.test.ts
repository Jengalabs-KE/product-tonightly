/**
 * The 50-ask runner (plan/19 3b.2, T8, T48): Tilly's data-only path (rules parse, then the one
 * engine) over the fixed made-up catalogue, judged against each ask's written rubric.
 *
 * Must pass: at least 40 of 50. Prints pass or fail per ask, the total and the Swahili/Sheng
 * failure rate. With PICKS_REPORT=1 it also writes the report and the hand-score sheet into
 * services/agents/eval/reports/.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { askPicks } from "../src/modules/ask/engine";
import { ADVISORIES, CATALOGUE, handScoreSheet, printLines, reportMarkdown, runPickSet } from "../../../services/agents/eval/picks/run";
import { CENTRES, NEIGHBOURS } from "../../../services/agents/eval/picks/catalogue";
import type { EngineItem } from "../../../packages/ranking/src/engine/index";

const ITEMS = CATALOGUE as EngineItem[];

export function runSet() {
  return runPickSet((a) => {
    const r = askPicks(a.text, { surface: "explore", at: new Date(a.at), near: a.near, tastes: a.tastes, centres: CENTRES }, ITEMS, {
      advisories: ADVISORIES,
      neighbours: NEIGHBOURS,
      centres: CENTRES,
    });
    return { picks: r.picks, advisories: r.advisories };
  });
}

describe("the 50-ask set", () => {
  const r = runSet();

  it("prints every ask, the total and the Swahili/Sheng failure rate", () => {
    // eslint-disable-next-line no-console
    console.log(printLines(r).join("\n"));
    if (process.env.PICKS_REPORT === "1") {
      const dir = join(__dirname, "../../../services/agents/eval/reports");
      const date = process.env.PICKS_REPORT_DATE ?? new Date().toISOString().slice(0, 10);
      writeFileSync(join(dir, `picks-50-${date}.md`), reportMarkdown(r, { date }));
      writeFileSync(join(dir, `picks-50-${date}-hand-score.csv`), handScoreSheet(r));
    }
    expect(r.total).toBe(50);
    expect(r.local.total).toBe(15);
  });

  it("at least 40 of the 50 asks pass their rubric", () => {
    expect(r.passed).toBeGreaterThanOrEqual(40);
  });

  it("the protest-day ask never picks in the hidden area and shows the advisory", () => {
    const v = r.verdicts.find((x) => x.id === "S15")!;
    expect(v.top.length).toBeGreaterThan(0);
    expect(v.top.every((t) => !t.misses.some((m) => m.startsWith("never")))).toBe(true);
    expect(v.why).not.toBe("no advisory shown");
  });
});
