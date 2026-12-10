/**
 * Re-pick asks (plg3s2b): the parts that need no database. Grouping, the timer wiring, the contract
 * and the handler table. The rules that touch the database are in contract/plans-repick-asks.test.ts.
 */
import { CreateRepickAskBody, RepickAskList, routes, type RouteDef } from "@tonightly/contracts";
import { v2 } from "@tonightly/huddle-engine";
import { describe, expect, it } from "vitest";
import { allHandlers } from "../src/app";
import { askDueAt, groupAsks, planAskLapse } from "../src/modules/plans/repick";
import { LOOP_TIMER_KINDS } from "../src/modules/plans/timers";
import { jobHandlers, TIMER_JOBS } from "../src/worker/handlers";

const MIN = 60_000;
const at = (id: string, minutes: number) => ({ id, createdAt: Date.UTC(2026, 11, 5, 18, 0) + minutes * MIN });

describe("asks within 15 minutes show as one", () => {
  it("groups from the first ask of a group, in any order", () => {
    const groups = groupAsks([at("c", 16), at("a", 0), at("b", 15)]);
    expect(groups.map((g) => g.map((x) => x.id))).toEqual([["a", "b"], ["c"]]);
  });
  it("one ask is a group of one; none is none", () => {
    expect(groupAsks([at("a", 0)])).toHaveLength(1);
    expect(groupAsks([])).toEqual([]);
  });
  it("the window counts from the first ask, not the last (a chain does not stretch it)", () => {
    const groups = groupAsks([at("a", 0), at("b", 10), at("c", 20)]);
    expect(groups.map((g) => g.map((x) => x.id))).toEqual([["a", "b"], ["c"]]);
  });
});

describe("K17 timer wiring", () => {
  it("repick_ask_lapse is fired by the worker as plan.repick_ask_lapse, and that job has a handler", () => {
    expect(TIMER_JOBS.repick_ask_lapse).toBe("plan.repick_ask_lapse");
    expect(typeof jobHandlers["plan.repick_ask_lapse"]).toBe("function");
  });
  it("it is not one of the loop's timer kinds, so rescheduling the loop's timers cannot drop it", () => {
    expect(LOOP_TIMER_KINDS as readonly string[]).not.toContain("repick_ask_lapse");
  });
  it("K17 is 30 minutes, or K16 if sooner (the engine's rule, which the timer uses)", () => {
    expect(v2.K.K17.afterAskMs).toBe(30 * MIN);
    expect(v2.k17AskLapsesAt(1000, 1000 + 10 * MIN)).toBe(1000 + 10 * MIN);
    expect(v2.k17AskLapsesAt(1000, 1000 + 60 * MIN)).toBe(1000 + 30 * MIN);
  });
  it("K16 is 90 minutes before the table, 3 hours with a confirmed table, and never after a deposit", () => {
    const table = Date.UTC(2026, 11, 5, 16, 30);
    expect(v2.k16RepickCloseAt(table, { tableConfirmed: false })).toBe(table - 90 * MIN);
    expect(v2.k16RepickCloseAt(table, { tableConfirmed: true })).toBe(table - 180 * MIN);
    expect(v2.k16RepickCloseAt(table, { tableConfirmed: false, depositPaidAt: table - 600 * MIN })).toBe(table - 600 * MIN);
  });
});

describe("K17 due time and the worker's plan (fix1)", () => {
  const T0 = Date.UTC(2026, 11, 5, 13, 45); // an ask made at 4:45pm Nairobi
  const table = Date.UTC(2026, 11, 5, 17, 0); // 8pm Nairobi
  const stored = table - 90 * MIN; // set at the lock, before the table was confirmed
  const confirmedK16 = table - 180 * MIN;

  it("an ask is due 30 minutes after it, or at the soonest K16 known", () => {
    expect(askDueAt(T0, null, null)).toBe(T0 + 30 * MIN);
    expect(askDueAt(T0, T0 + 10 * MIN, stored)).toBe(T0 + 10 * MIN);
    expect(askDueAt(T0, undefined, T0 + 5 * MIN)).toBe(T0 + 5 * MIN);
    expect(askDueAt(T0)).toBe(T0 + 30 * MIN);
  });
  it("a table confirmed after the lock: the ask lapses at the live K16, not left open past the stored one", () => {
    // 3 hours before 8pm is 5pm Nairobi = T0 + 15 minutes; 90 minutes before is 6:30pm.
    const due = askDueAt(T0, confirmedK16, stored);
    expect(due).toBe(confirmedK16);
    // The worker run at K16 lapses it.
    expect(planAskLapse([{ id: "a", createdAt: T0 }], confirmedK16, [confirmedK16, stored])).toEqual({ lapseIds: ["a"], nextDueAt: null });
  });
  it("a confirmed booking cancelled before the timer: the ask lapses or has a next due time, never neither", () => {
    // Live K16 moves back to 90 minutes before (6:30pm); the stored one is the same. The timer fired at 5pm.
    const afterCancel = confirmedK16 + MIN;
    const r = planAskLapse([{ id: "a", createdAt: T0 }], afterCancel, [stored, stored]);
    // 30 minutes after the ask is 5:15pm Nairobi (due later than now): open, with a next due time to arm.
    expect(r.lapseIds).toEqual([]);
    expect(r.nextDueAt).toBe(T0 + 30 * MIN);
  });
  it("an ask not yet due stays open and reports its own due time; a second run changes nothing", () => {
    const asks = [{ id: "a", createdAt: T0 }, { id: "b", createdAt: T0 + 20 * MIN }];
    const now = T0 + 31 * MIN;
    const first = planAskLapse(asks, now, [stored]);
    expect(first).toEqual({ lapseIds: ["a"], nextDueAt: T0 + 50 * MIN });
    // The second run sees only the asks still open.
    const second = planAskLapse(asks.filter((a) => !first.lapseIds.includes(a.id)), now, [stored]);
    expect(second).toEqual({ lapseIds: [], nextDueAt: T0 + 50 * MIN });
  });
  it("the ordinary K17 cases hold: 30 minutes, or the stored K16 if sooner", () => {
    expect(planAskLapse([{ id: "a", createdAt: T0 }], T0 + 30 * MIN, [stored]).lapseIds).toEqual(["a"]);
    expect(planAskLapse([{ id: "a", createdAt: T0 }], T0 + 29 * MIN, [stored]).lapseIds).toEqual([]);
    expect(planAskLapse([{ id: "a", createdAt: T0 }], T0 + 10 * MIN, [T0 + 10 * MIN]).lapseIds).toEqual(["a"]);
  });
});

describe("contract and routes", () => {
  const table = routes as unknown as Record<string, RouteDef>;
  it("the three routes are in the contract for full accounts, and the app has a handler for each", () => {
    expect(table.createRepickAsk).toMatchObject({ method: "POST", path: "/plans/:planId/repick-asks", access: "member", status: 201 });
    expect(table.listRepickAsks).toMatchObject({ method: "GET", path: "/plans/:planId/repick-asks", access: "member" });
    expect(table.keepRepickAsk).toMatchObject({ method: "POST", path: "/plans/:planId/repick-asks/:askId/keep", access: "member" });
    for (const name of ["createRepickAsk", "listRepickAsks", "keepRepickAsk"]) expect(name in allHandlers, name).toBe(true);
  });
  it("an ask carries a reason chip and at most one place, and nothing else", () => {
    expect(CreateRepickAskBody.safeParse({ reason: "too_far" }).success).toBe(true);
    expect(CreateRepickAskBody.safeParse({ reason: "too_far", placeId: "3f1b8a52-6f1e-4c55-9a52-0a1d2d6f9c11" }).success).toBe(true);
    expect(CreateRepickAskBody.safeParse({ reason: "nonsense" }).success).toBe(false);
    expect(CreateRepickAskBody.safeParse({ reason: "other", note: "free text" }).success).toBe(false);
    expect(CreateRepickAskBody.safeParse({ reason: "other", placeIds: [] }).success).toBe(false);
  });
  it("the list reads back as the contract says", () => {
    expect(RepickAskList.safeParse({ asks: [], groups: [], closeAt: null, asksOn: true }).success).toBe(true);
  });
});
