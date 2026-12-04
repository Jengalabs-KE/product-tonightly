/**
 * Contract tests: the list rules of the open vote (plan/12 1.5, plg3l).
 *
 * 1. A 7th place: it replaces the lowest concierge pick with no In; with none, the person's own
 *    oldest; with none of those, the organiser is asked.
 * 2. One budget cap that hides more than half the places: that person is asked privately, the
 *    organiser sees a count and never a name. An allergy (or any other need) is never questioned.
 *
 * The first block tests the rules as plain functions and needs no database. The second block runs
 * through the API and needs the test database (not run where Docker is missing).
 * Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Member, Place } from "@tonightly/huddle-engine";
import { budgetHiding, chooseSwap, hidesMostOf, hidingLine, type SwapCandidate } from "../../src/modules/plans/list";
import { expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

// ---------------------------------------------------------------------------------------------
// The rules as functions (no database)
// ---------------------------------------------------------------------------------------------

const cand = (id: string, over: Partial<SwapCandidate> = {}): SwapCandidate => ({
  id, pitchedBy: "u-friend", byTilly: false, createdAt: 1000, fit: 0.5, ins: 0, ...over,
});

describe("list rules: the swap rule (pure)", () => {
  it("a 7th place replaces the lowest concierge pick with no In", () => {
    const pool = [
      cand("c-high", { byTilly: true, pitchedBy: null, fit: 0.9 }),
      cand("c-low", { byTilly: true, pitchedBy: null, fit: 0.2 }),
      cand("c-mid", { byTilly: true, pitchedBy: null, fit: 0.5 }),
      cand("own", { pitchedBy: "u-me", createdAt: 1 }),
      cand("other-a"), cand("other-b"),
    ];
    expect(chooseSwap(pool, "u-me")).toEqual({ how: "concierge", pitchId: "c-low" });
  });

  it("a concierge pick that has an In is kept, even when its fit is the lowest", () => {
    const pool = [
      cand("c-low-with-in", { byTilly: true, pitchedBy: null, fit: 0.1, ins: 2 }),
      cand("c-mid", { byTilly: true, pitchedBy: null, fit: 0.5 }),
      cand("c-high", { byTilly: true, pitchedBy: null, fit: 0.9 }),
    ];
    expect(chooseSwap(pool, "u-me")).toEqual({ how: "concierge", pitchId: "c-mid" });
  });

  it("a pick with no suggester counts as the concierge's", () => {
    const pool = [cand("orphan", { pitchedBy: null, byTilly: false, fit: 0.3 }), cand("friend", { fit: 0.1 })];
    expect(chooseSwap(pool, "u-me")).toEqual({ how: "concierge", pitchId: "orphan" });
  });

  it("with no concierge pick free, it replaces the person's own oldest", () => {
    const pool = [
      cand("c1", { byTilly: true, pitchedBy: null, ins: 1 }),
      cand("c2", { byTilly: true, pitchedBy: null, ins: 3 }),
      cand("own-new", { pitchedBy: "u-me", createdAt: 5000, ins: 2 }),
      cand("own-old", { pitchedBy: "u-me", createdAt: 2000, ins: 4 }),
      cand("other", { pitchedBy: "u-other", createdAt: 1 }),
    ];
    expect(chooseSwap(pool, "u-me")).toEqual({ how: "own", pitchId: "own-old" });
  });

  it("with neither, the organiser is asked and nothing is removed", () => {
    const pool = [
      cand("c1", { byTilly: true, pitchedBy: null, ins: 1 }),
      cand("a", { pitchedBy: "u-a" }), cand("b", { pitchedBy: "u-b" }),
    ];
    expect(chooseSwap(pool, "u-me")).toEqual({ how: "ask_organiser" });
  });

  it("two concierge picks with the same fit: the newer one goes first", () => {
    const pool = [
      cand("older", { byTilly: true, pitchedBy: null, fit: 0.4, createdAt: 100 }),
      cand("newer", { byTilly: true, pitchedBy: null, fit: 0.4, createdAt: 900 }),
    ];
    expect(chooseSwap(pool, "u-me")).toEqual({ how: "concierge", pitchId: "newer" });
  });
});

const WINDOW = { start: Date.UTC(2026, 11, 5, 16, 0), end: Date.UTC(2026, 11, 5, 19, 0) };
const place = (id: string, pricePerHead: number, over: Partial<Place> = {}): Place => ({
  id, name: id, tags: ["food"], bookability: "whatsapp_fast", travelMinutes: {}, pricePerHead, ...over,
});
const member = (id: string, over: Partial<Member> = {}): Member => ({
  id, joinedAt: 1, diets: [], allergies: [], taste: {}, is18Plus: true, ...over,
});
/** Six places at 1,500 to 2,000 a head. */
const SIX = [1500, 1600, 1700, 1800, 1900, 2000].map((p, i) => place(`p${i}`, p));

describe("list rules: a limit hiding the list (pure)", () => {
  it("one cap hiding 4 of 6 places is counted, with no name in the answer", () => {
    // A cap of 1,500 allows up to 1,650 (10% over): two places stay, four go.
    const r = budgetHiding(SIX, [member("u-a", { budget: { cap: 1500 } }), member("u-b", { budget: { cap: 5000 } }), member("u-c")], WINDOW);
    expect(r.of).toBe(6);
    expect(r.most).toBe(4);
    expect(hidesMostOf(r.most, r.of)).toBe(true);
    expect(r.byMember.get("u-a")).toBe(4);
    expect(r.byMember.get("u-b")).toBe(0);
    expect(r.byMember.has("u-c")).toBe(false); // no cap, nothing to ask
    expect(hidingLine(r.most)).toBe("One limit is hiding 4 places");
    expect(hidingLine(1)).toBe("One limit is hiding 1 place");
    expect(hidingLine(r.most)).not.toMatch(/u-a/);
  });

  it("exactly half is not more than half", () => {
    const r = budgetHiding(SIX, [member("u-a", { budget: { cap: 1600 } })], WINDOW); // up to 1,760: three stay, three go
    expect(r.most).toBe(3);
    expect(hidesMostOf(r.most, r.of)).toBe(false);
  });

  it("an allergy, a diet, a faith rule or a \"not tonight\" never counts as a budget limit", () => {
    // Four of the six places are not safe for a peanut allergy; the person has no budget cap.
    const unsafe = SIX.map((p, i) => (i < 4 ? { ...p, allergenSafe: { peanut: false } } : p));
    const r = budgetHiding(
      unsafe,
      [member("u-a", { allergies: ["peanut"], diets: ["halal"], notTonight: ["food"] })],
      WINDOW,
    );
    expect(r.byMember.size).toBe(0);
    expect(r.most).toBe(0);
    expect(hidesMostOf(r.most, r.of)).toBe(false);
  });

  it("a place with no price is not hidden by a cap", () => {
    const noPrice = SIX.map((p) => ({ ...p }));
    for (const p of noPrice) delete p.pricePerHead;
    expect(budgetHiding(noPrice, [member("u-a", { budget: { cap: 100 } })], WINDOW).most).toBe(0);
  });
});

// ---------------------------------------------------------------------------------------------
// Through the API (needs the test database: not run where Docker is missing)
// ---------------------------------------------------------------------------------------------

describe("list rules: through the API (needs the database)", () => {
  let env: TestEnv;
  beforeAll(async () => {
    env = await testEnv();
  });
  afterAll(async () => env.close());

  type Who = Awaited<ReturnType<typeof signIn>>;

  /** An organiser and friends in an open-vote Plan. `own` places are the organiser's. */
  async function openPlan(opts: { friends?: number; own?: number } = {}) {
    // No fixed price: seeded places start at 150,000 minor units and rise by 10,000 each.
    const places = await seedPlaces(env, 12);
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", {
      body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", mode: "open", options: places.slice(0, opts.own ?? 3) },
    });
    const friends: Who[] = [];
    for (let i = 0; i < (opts.friends ?? 2); i++) {
      const f = await signIn(env);
      await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
      friends.push(f);
    }
    return { org, friends, plan, spare: places.slice(opts.own ?? 3) };
  }

  /** A concierge pick the way the concierge adds it: no suggester. */
  async function conciergePick(planId: string, placeId: string): Promise<string> {
    const [r] = await env.admin.sql<{ id: string }[]>`
      insert into public.pitches (plan_id, place_id, pitched_by, by_tilly, source, reason)
      values (${planId}, ${placeId}, null, true, 'tilly', 'fits the group') returning id`;
    return r!.id;
  }
  const active = async (planId: string) =>
    (await env.admin.sql<{ id: string }[]>`select id from public.pitches where plan_id = ${planId} and status = 'active' order by created_at, id`).map((r) => r.id);
  const statusOf = async (id: string) => (await env.admin.sql<{ status: string }[]>`select status from public.pitches where id = ${id}`)[0]!.status;
  const castIn = (who: Who, planId: string, pitchId: string) =>
    who.client.call("castVote", { params: { planId, pitchId }, body: { value: "in" } });

  it("a 7th place replaces a concierge pick that has no In", async () => {
    const { org, friends, plan, spare } = await openPlan({ own: 3 });
    const [f] = friends;
    const picks = [await conciergePick(plan.id, spare[0]!), await conciergePick(plan.id, spare[1]!), await conciergePick(plan.id, spare[2]!)];
    await castIn(f!, plan.id, picks[0]!); // this pick has an In
    expect(await active(plan.id)).toHaveLength(6);

    const added = await f!.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: spare[3]! } });
    const left = await active(plan.id);
    expect(left).toHaveLength(6);
    expect(left).toContain(added.pitch.id);
    expect(left).toContain(picks[0]!); // the one with an In stays
    const gone = (await Promise.all(picks.map(async (p) => ((await statusOf(p)) === "replaced" ? p : null)))).filter(Boolean);
    expect(gone).toHaveLength(1); // exactly one concierge pick went
    expect(picks.slice(1)).toContain(gone[0]);
    // The API names the swapped card so the app can drop it (and it is "replaced", not "taken back").
    expect(added.replacedPitchId).toBe(gone[0]);
    // The organiser's own places are untouched.
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    expect(pitches).toHaveLength(6);
  });

  it("with no concierge pick free, the person's own oldest goes", async () => {
    const { org, friends, plan, spare } = await openPlan({ own: 3 });
    const [f] = friends;
    const picks = [await conciergePick(plan.id, spare[0]!), await conciergePick(plan.id, spare[1]!), await conciergePick(plan.id, spare[2]!)];
    for (const p of picks) await castIn(f!, plan.id, p); // every concierge pick has an In
    const before = await active(plan.id);
    const ownOldest = before[0]!; // the organiser's first place (created first)
    const added = await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: spare[3]! } });
    expect(await statusOf(ownOldest)).toBe("replaced");
    expect(added.replacedPitchId).toBe(ownOldest);
    for (const p of picks) expect(await statusOf(p)).toBe("active");
    const left = await active(plan.id);
    expect(left).toHaveLength(6);
    expect(left).toContain(added.pitch.id);
    expect(added.allowance).toEqual({ limit: 6, used: 6, left: 0 });
  });

  it("with neither, the suggester is told the list is full and nothing is removed", async () => {
    const { friends, plan, spare } = await openPlan({ own: 3 });
    const [f] = friends;
    const picks = [await conciergePick(plan.id, spare[0]!), await conciergePick(plan.id, spare[1]!), await conciergePick(plan.id, spare[2]!)];
    for (const p of picks) await castIn(f!, plan.id, p);
    const before = await active(plan.id);
    // A friend with no place of their own: no concierge pick is free, they have nothing of their own.
    const err = await expectApiError(f!.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: spare[3]! } }), 409, "pool_full");
    expect(err.message).toMatch(/organiser/i); // the suggester is told to ask the organiser
    expect(await active(plan.id)).toEqual(before);
    for (const p of picks) expect(await statusOf(p)).toBe("active");
  });

  it("a place added with room on the list replaces nothing", async () => {
    const { org, plan, spare } = await openPlan({ own: 3 });
    const added = await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: spare[0]! } });
    expect(added.replacedPitchId).toBeNull();
    expect(await active(plan.id)).toHaveLength(4);
  });

  it("a duplicate place on a full list withdraws nothing", async () => {
    const { friends, plan, spare } = await openPlan({ own: 3 });
    const picks = [await conciergePick(plan.id, spare[0]!), await conciergePick(plan.id, spare[1]!), await conciergePick(plan.id, spare[2]!)];
    const before = await active(plan.id);
    await expectApiError(friends[0]!.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: spare[0]! } }), 409, "already_pitched");
    expect(await active(plan.id)).toEqual(before);
    for (const p of picks) expect(await statusOf(p)).toBe("active");
  });

  it("Simple mode keeps its limit of 3: no swap there", async () => {
    const places = await seedPlaces(env, 5);
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", options: places.slice(0, 3) } });
    await expectApiError(org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[3]! } }), 409, "pool_full");
    expect(await active(plan.id)).toHaveLength(3);
  });

  // 150,000 to 200,000 minor units: a cap of 150,000 allows up to 165,000, so 2 of 6 places stay.
  async function sixPlacePlan() {
    const base = await openPlan({ own: 6, friends: 2 });
    return base;
  }
  const loopLine = async (planId: string, viewerId: string) => {
    const { loopView } = await import("../../src/modules/plans/loop");
    return env.deps.db.service(viewerId, (tx) => loopView(tx, planId, viewerId));
  };
  const asks = (planId: string) => env.admin.sql<{ userId: string; payload: Record<string, unknown> }[]>`
    select user_id, payload from public.notifications where type = 'plan_limit_check' and payload->>'planId' = ${planId}`;

  it("one cap hiding 4 of 6 places asks that person privately and gives the organiser the count, not the name", async () => {
    const { askLimitChecks } = await import("../../src/modules/plans/list");
    const { org, friends, plan } = await sixPlacePlan();
    const [capped, other] = friends;
    await capped!.client.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: 150000, currency: "KES" } });
    await env.deps.db.service(org.userId, (tx) => askLimitChecks(tx, plan.id));

    const rows = await asks(plan.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.userId).toBe(capped!.userId); // only the person whose cap it is
    expect(rows[0]!.payload).toEqual({ planId: plan.id, hidden: 4, of: 6 });

    const orgView = await loopLine(plan.id, org.userId);
    expect(orgView.limitHiding).toEqual({ places: 4, of: 6, line: "One limit is hiding 4 places" });
    // The count is all the organiser gets: no name, no id, no amount.
    const text = JSON.stringify(orgView) + JSON.stringify(rows);
    expect(text).not.toContain(other!.userId);
    expect(JSON.stringify(orgView)).not.toContain(capped!.userId);
    expect(JSON.stringify(orgView)).not.toContain("150000");
    // Nobody else sees the line.
    expect((await loopLine(plan.id, capped!.userId)).limitHiding).toBeNull();
    expect((await loopLine(plan.id, other!.userId)).limitHiding).toBeNull();
    // Asked once: a second pass does not ask again.
    await env.deps.db.service(org.userId, (tx) => askLimitChecks(tx, plan.id));
    expect(await asks(plan.id)).toHaveLength(1);
  });

  it("through getPlan only the organiser gets the count: not the co-organiser, not a friend, and no name or amount", async () => {
    const { org, friends, plan } = await openPlan({ own: 6, friends: 3 });
    const [capped, co, friend] = friends;
    await env.admin.sql`update public.plans set co_organiser_id = ${co!.userId} where id = ${plan.id}`;
    await capped!.client.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: 150000, currency: "KES" } });

    const asOrganiser = (await org.client.call("getPlan", { params: { planId: plan.id } })).plan;
    expect(asOrganiser.loop?.limitHiding).toEqual({ places: 4, of: 6, line: "One limit is hiding 4 places" });
    const text = JSON.stringify(asOrganiser.loop?.limitHiding);
    expect(text).not.toContain(capped!.userId);
    expect(text).not.toContain("150000");
    for (const who of [co!, friend!, capped!]) {
      const seen = (await who.client.call("getPlan", { params: { planId: plan.id } })).plan;
      expect(seen.loop?.limitHiding ?? null).toBeNull();
    }
  });

  it("a cap set on an already full list through putNeeds writes exactly one ask, to that person, once", async () => {
    const { friends, plan } = await sixPlacePlan();
    const [capped, other] = friends;
    expect(await asks(plan.id)).toHaveLength(0);
    await capped!.client.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: 150000, currency: "KES" } });
    const rows = await asks(plan.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.userId).toBe(capped!.userId);
    expect(rows[0]!.payload).toEqual({ planId: plan.id, hidden: 4, of: 6 });
    // Saying the same cap again, or another person's needs, writes no second ask.
    await capped!.client.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: 150000, currency: "KES" } });
    await other!.client.call("putNeeds", { params: { planId: plan.id }, body: { notTonight: [] } });
    expect(await asks(plan.id)).toHaveLength(1);
  });

  it("a cap set through putNeeds that hides half or less writes no ask", async () => {
    const { friends, plan } = await sixPlacePlan();
    await friends[0]!.client.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: 160000, currency: "KES" } }); // 3 stay, 3 go
    expect(await asks(plan.id)).toHaveLength(0);
  });

  it("adding a place asks the person whose cap now hides most of the list", async () => {
    const { org, friends, plan, spare } = await openPlan({ own: 2, friends: 1 });
    const [capped] = friends;
    await capped!.client.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: 150000, currency: "KES" } });
    // Own places are 150,000 and 160,000 (both fit). Spare places cost 170,000 and up.
    expect(await asks(plan.id)).toHaveLength(0);
    for (const id of spare.slice(0, 3)) await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: id } });
    const rows = await asks(plan.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.userId).toBe(capped!.userId);
    expect(rows[0]!.payload).toMatchObject({ planId: plan.id, of: 5 });
  });

  it("a cap that hides half or less asks nobody", async () => {
    const { askLimitChecks } = await import("../../src/modules/plans/list");
    const { org, friends, plan } = await sixPlacePlan();
    await friends[0]!.client.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: 160000, currency: "KES" } }); // up to 176,000: 3 stay, 3 go
    await env.deps.db.service(org.userId, (tx) => askLimitChecks(tx, plan.id));
    expect(await asks(plan.id)).toHaveLength(0);
    expect((await loopLine(plan.id, org.userId)).limitHiding).toBeNull();
  });

  it("an allergy or a \"not tonight\" is never questioned, whatever it hides", async () => {
    const { askLimitChecks } = await import("../../src/modules/plans/list");
    const { org, friends, plan } = await sixPlacePlan();
    const [f] = friends;
    await f!.client.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: "v1", surface: "onboarding" } });
    await f!.client.call("putMySensitive", { body: { allergies: ["peanut"], diet: ["vegetarian"] } });
    // "Not tonight: food" rules out every place (all are food places): the biggest possible hiding, and still no question.
    await f!.client.call("putNeeds", { params: { planId: plan.id }, body: { notTonight: ["food"] } });
    await env.deps.db.service(org.userId, (tx) => askLimitChecks(tx, plan.id));
    expect(await asks(plan.id)).toHaveLength(0);
    expect((await loopLine(plan.id, org.userId)).limitHiding).toBeNull();
  });
});
