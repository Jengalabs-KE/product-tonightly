/** pwalk15 N6, N17 and N19 on the staff routes: the reason a correction needs, the cap's words, an empty week. No database. */
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { consoleActions } from "../../src/modules/admin/console";
import { EMPTY_WEEK, fileText } from "../../src/modules/weekly/file";
import { summarise, weekOf } from "../../src/modules/weekly/summary";

const id = randomUUID();
const said = (r: { success: boolean; error?: { issues: { message: string }[] } }) => (r.success ? "" : r.error!.issues[0]!.message);

describe("the staff routes", () => {
  it("N6: a correction needs a reason", () => {
    const act = consoleActions["takedown.act"].input;
    expect(said(act.safeParse({ requestId: id, action: "correct" }))).toBe("Give a reason: all but Hide need one.");
    expect(act.safeParse({ requestId: id, action: "correct", reason: "Phone fixed" }).success).toBe(true);
    expect(act.safeParse({ requestId: id, action: "hide" }).success).toBe(true);
  });

  it("N17: the cap's limit is said in dollars", () => {
    const cap = consoleActions["budget.cap"].input;
    const call = (capMicroUsd: number) => said(cap.safeParse({ day: "2027-01-01", service: "search", capMicroUsd, reason: "Big night" }));
    expect(call(1_000_000_001)).toBe("$1,000 is the most for one day.");
    expect(call(0)).toBe("Enter an amount above $0.");
  });

  it("N19: the file of a week with no plan says there is nothing behind its held-back figures", () => {
    const now = new Date("2025-03-20T00:00:00Z");
    const summary = summarise([], weekOf("2025-03-05", now)!, now);
    expect(summary.started).toBe(0);
    expect(fileText(summary)).toContain(EMPTY_WEEK);
    expect(fileText({ ...summary, started: 26 })).not.toContain(EMPTY_WEEK);
  });
});
