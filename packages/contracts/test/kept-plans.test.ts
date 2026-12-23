import { describe, expect, it, vi } from "vitest";
import {
  CreatePlanBody, keptPlanBody, keptPlanPassed, keptPlanTitle, moveKeptPlans, needsYou, parseKeptPlan, splitActivity, tileFor,
  type KeptPlan,
} from "../src/index";

/** A plan kept by someone with no account, and the Activity rules both apps share. Made-up ids. */
const PLACE = "00000000-0000-4000-8000-0000000d0001";
const NOW = new Date("2026-12-22T10:00:00Z");
const plan = (over: Partial<KeptPlan> = {}): KeptPlan => ({
  id: "k-1111",
  occasion: "dinner",
  mode: "open",
  tillyPicks: false,
  planDate: "2026-12-26",
  window: { start: "2026-12-26T16:00:00Z", end: "2026-12-26T19:00:00Z" },
  cards: [],
  savedAt: NOW.toISOString(),
  ...over,
});
const fail = (status: number) => Object.assign(new Error(`status ${status}`), { status });

describe("a kept plan", () => {
  it("reads only the fields it knows, and nothing broken", () => {
    expect(parseKeptPlan(plan())).toEqual(plan());
    expect(parseKeptPlan({ ...plan(), phone: "0700000000" })).toBeNull();
    expect(parseKeptPlan({ ...plan(), id: "../x" })).toBeNull();
    expect(parseKeptPlan({ ...plan(), cards: [{ placeId: PLACE }, { placeId: PLACE }, { placeId: PLACE }, { placeId: PLACE }] })).toBeNull();
    expect(parseKeptPlan(null)).toBeNull();
  });

  it("is named by what was typed, else what it starts from, else the occasion", () => {
    expect(keptPlanTitle(plan({ title: "Friday" , targetName: "Rooftop A" }), "Dinner")).toBe("Friday");
    expect(keptPlanTitle(plan({ targetName: "Rooftop A" }), "Dinner")).toBe("Plan with Rooftop A");
    expect(keptPlanTitle(plan(), "Dinner")).toBe("Dinner");
  });

  it("has passed once its start time has gone", () => {
    expect(keptPlanPassed(plan(), NOW)).toBe(false);
    expect(keptPlanPassed(plan(), new Date("2026-12-26T16:00:00Z"))).toBe(true);
  });

  it("becomes a createPlan body the API takes, and never sends the target's name", () => {
    const bare = keptPlanBody(plan({ targetName: "Rooftop A" }));
    expect(bare).toEqual({ occasion: "dinner", mode: "open", planDate: "2026-12-26", proposedWindow: plan().window, settings: { tillyPicks: false } });
    expect(CreatePlanBody.safeParse(bare).success).toBe(true);
    const picked = keptPlanBody(plan({ title: "Friday", cards: [{ placeId: PLACE }] }));
    expect(picked).toMatchObject({ title: "Friday", request: { planDate: "2026-12-26", window: plan().window, cards: [{ placeId: PLACE }] } });
    expect(picked).not.toHaveProperty("proposedWindow");
    expect(CreatePlanBody.safeParse(picked).success).toBe(true);
  });
});

describe("moving kept plans into an account", () => {
  const run = (plans: KeptPlan[], create: Parameters<typeof moveKeptPlans>[0]["create"]) => {
    const forgotten: string[] = [];
    return moveKeptPlans({ plans, create, onMoved: (id) => void forgotten.push(id), now: NOW }).then((r) => ({ ...r, forgotten }));
  };

  it("makes each plan once and tells the device to forget it", async () => {
    let n = 0;
    const r = await run([plan(), plan({ id: "k-2222" })], async () => ({ plan: { id: `p${++n}` } }));
    expect(r.moved.map((m) => [m.plan.id, m.planId, m.pitchMissing])).toEqual([["k-1111", "p1", false], ["k-2222", "p2", false]]);
    expect(r.forgotten).toEqual(["k-1111", "k-2222"]);
    expect(r.left).toEqual([]);
  });

  it("keeps a plan whose time has passed, without sending it", async () => {
    const create = vi.fn(async () => ({ plan: { id: "p" } }));
    const old = plan({ window: { start: "2026-12-20T16:00:00Z", end: "2026-12-20T19:00:00Z" } });
    const r = await run([old], create);
    expect(create).not.toHaveBeenCalled();
    expect(r.left).toEqual([old]);
    expect(r.forgotten).toEqual([]);
  });

  it("makes the plan without its first pick when the pick is no longer listed", async () => {
    const create = vi.fn(async (body: { request?: unknown }) => {
      if (body.request) throw fail(404);
      return { plan: { id: "p1" } };
    });
    const r = await run([plan({ cards: [{ placeId: PLACE }] })], create);
    expect(create).toHaveBeenCalledTimes(2);
    expect(r.moved).toMatchObject([{ planId: "p1", pitchMissing: true }]);
  });

  it.each([0, 429, 503])("stops at status %i and keeps the rest for another try", async (status) => {
    const create = vi.fn(async () => { throw fail(status); });
    const r = await run([plan(), plan({ id: "k-2222" })], create);
    expect(create).toHaveBeenCalledTimes(1);
    expect(r.left.map((p) => p.id)).toEqual(["k-1111", "k-2222"]);
    expect(r.forgotten).toEqual([]);
  });

  it("keeps one refused plan and goes on with the next", async () => {
    let n = 0;
    const r = await run([plan(), plan({ id: "k-2222" })], async () => {
      if (++n === 1) throw fail(400);
      return { plan: { id: "p2" } };
    });
    expect(r.left.map((p) => p.id)).toEqual(["k-1111"]);
    expect(r.forgotten).toEqual(["k-2222"]);
  });
});

describe("Activity rows, the same on the phone and the web", () => {
  const item = (type: string, opened = false, at = "2026-12-22T09:00:00Z") => ({ type, opened, at });
  it("puts what asks for an action first, each part in the feed's own order", () => {
    expect(needsYou(item("vote_opened"))).toBe(true);
    expect(needsYou(item("vote_opened", true))).toBe(false);
    const { needs, earlier } = splitActivity([item("vote_opened", false, "2026-12-22T09:00:00Z"), item("take_like", false, "2026-12-22T08:00:00Z"), item("vote_opened", false, "2026-12-21T08:00:00Z")]);
    expect(needs.map((i) => i.at)).toEqual(["2026-12-22T09:00:00Z", "2026-12-21T08:00:00Z"]);
    expect(earlier.map((i) => i.type)).toEqual(["take_like"]);
  });
  it("has a tile for any type, known or not", () => {
    expect(tileFor("vote_opened").icon).toBeTruthy();
    expect(tileFor("something_new").icon).toBeTruthy();
  });
});
