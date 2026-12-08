/**
 * Contract tests: time slots on "when?" plans (plan/12 1.5, shapes B and C, part plg3s1).
 * Members and guests tap the slots that work; the lock stores the winning slot as the agreed
 * window; editing the slots keeps the answers on the slots that stay.
 * Needs the database: run with `pnpm --filter api test:db`. Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type Caller, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Who = Awaited<ReturnType<typeof signIn>>;

const t = tomorrowEvening();
/** An hour offset from the start of the proposed window, as ISO time. */
const at = (h: number) => new Date(Date.parse(t.proposedWindow.start) + h * 3600_000).toISOString();

/**
 * A "when?" plan: shape B (one place, slots decided) or shape C (places and slots). The organiser
 * offers `slots` (default: three, an hour apart); `friends` join by the link and are in.
 */
async function slotPlan(opts: { shape?: "pick_time" | "pick_both"; friends?: number; slots?: string[] } = {}) {
  const shape = opts.shape ?? "pick_time";
  const places = await seedPlaces(env, shape === "pick_time" ? 1 : 2);
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...t, mode: "open", shape, options: places, slots: opts.slots ?? [at(0), at(1), at(2)] },
  });
  const friends: Who[] = [];
  for (let i = 0; i < (opts.friends ?? 3); i++) {
    const f = await signIn(env);
    await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    friends.push(f);
  }
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  const slots = plan.loop!.slots;
  return { org, friends, plan, places, pitches, slots, s: slots.map((x) => x.id) };
}

/** "These times work for me", as a member. */
const tap = (who: Who, planId: string, slotIds: string[]) =>
  who.client.call("putAvailability", { params: { planId }, body: { answer: "works", slotIds } });

const view = async (who: Who, planId: string) => (await who.client.call("getPlan", { params: { planId } })).plan;

/** A browser holding a guest token. */
const withToken = (token: string): Caller => caller(env, { headers: { "x-guest-token": token } });

async function joinAsGuest(linkCode: string, firstName = "Amani") {
  const r = await caller(env).client.call("joinGuestPlan", { params: { linkCode }, body: { firstName } });
  return { ...r, who: withToken(r.token) };
}

const guestTap = (who: Caller, linkCode: string, slotIds: string[]) =>
  who.client.call("answerGuestSlots", { params: { linkCode }, body: { slotIds } });

const answerRows = (planId: string) =>
  env.admin.sql<{ slotId: string; userId: string | null; guestId: string | null }[]>`
    select slot_id, user_id, guest_id from public.plan_slot_answers where plan_id = ${planId}`;

describe("the lock picks the slot", () => {
  it("most people in wins, and the lock sets the agreed window", async () => {
    const { org, friends, plan, s } = await slotPlan({ friends: 3 });
    const [b, c, d] = friends;
    // Four people are in. s1: the organiser, b and c. s2: the organiser and d. s0: nobody.
    await tap(org, plan.id, [s[1]!, s[2]!]);
    await tap(b!, plan.id, [s[1]!]);
    await tap(c!, plan.id, [s[1]!]);
    const mine = await tap(d!, plan.id, [s[2]!]);
    expect(mine.availability.slotIds).toEqual([s[2]]);

    // Counts per slot are group-level: a number, never who.
    const before = await view(org, plan.id);
    expect(before.loop!.slots.map((x) => x.works)).toEqual([0, 3, 2]);
    expect(before.agreedWindow).toBeNull();

    await org.client.call("lockPlan", { params: { planId: plan.id } });
    const after = await view(org, plan.id);
    expect(after.status).toBe("locked");
    // The agreed window starts at the winning slot and runs as long as the proposed window (2.5 hours).
    expect(Date.parse(after.agreedWindow!.start)).toBe(Date.parse(at(1)));
    expect(Date.parse(after.agreedWindow!.end) - Date.parse(after.agreedWindow!.start)).toBe(150 * 60_000);

    const [msg] = await env.admin.sql<{ body: string }[]>`
      select body from public.plan_messages where plan_id = ${plan.id} and kind = 'locked'`;
    expect(msg!.body).toContain("3 of 4 said it works");
    const [res] = await env.admin.sql<{ why: { slot?: { code: string } }; counts: { slots?: { works: number }[] } }[]>`
      select why, counts from public.plan_results where plan_id = ${plan.id}`;
    expect(res!.why.slot?.code).toBe("slot_most_in");
    expect(res!.counts.slots?.map((x) => x.works)).toEqual([3, 2, 0]);
    const [change] = await env.admin.sql<{ summary: string }[]>`
      select summary from public.plan_changes where plan_id = ${plan.id} and what = 'lock'`;
    expect(change!.summary).toContain("said it works");
  });

  it("a tie goes to the earlier slot, and the line says so", async () => {
    const { org, friends, plan, s } = await slotPlan({ friends: 2 });
    const [b, c] = friends;
    // s1 and s2 each get one; the earlier one (s1) wins.
    await tap(b!, plan.id, [s[2]!]);
    await tap(c!, plan.id, [s[1]!]);
    await org.client.call("lockPlan", { params: { planId: plan.id } });
    const p = await view(org, plan.id);
    expect(Date.parse(p.agreedWindow!.start)).toBe(Date.parse(at(1)));
    const [msg] = await env.admin.sql<{ body: string }[]>`select body from public.plan_messages where plan_id = ${plan.id} and kind = 'locked'`;
    expect(msg!.body).toContain("A tie, 1 each");
    const [res] = await env.admin.sql<{ why: { slot?: { code: string } } }[]>`select why from public.plan_results where plan_id = ${plan.id}`;
    expect(res!.why.slot?.code).toBe("slot_tie_earlier");
  });

  it("with no answers at all the earliest slot wins (everything ties)", async () => {
    const { org, plan } = await slotPlan({ friends: 1 });
    await org.client.call("lockPlan", { params: { planId: plan.id } });
    const p = await view(org, plan.id);
    expect(Date.parse(p.agreedWindow!.start)).toBe(Date.parse(at(0)));
  });

  it("shape C: the vote picks the place and the slots pick the time, in one lock", async () => {
    const { org, friends, plan, pitches, s } = await slotPlan({ shape: "pick_both", friends: 2 });
    const [b, c] = friends;
    const [A] = pitches;
    for (const who of [org, b!, c!]) await who.client.call("castVote", { params: { planId: plan.id, pitchId: A!.id }, body: { value: "in" } });
    await tap(b!, plan.id, [s[2]!]);
    await tap(c!, plan.id, [s[2]!, s[0]!]);
    await org.client.call("lockPlan", { params: { planId: plan.id } });
    const p = await view(org, plan.id);
    expect(p.loop!.decidedPitchId).toBe(A!.id);
    expect(Date.parse(p.agreedWindow!.start)).toBe(Date.parse(at(2)));
  });

  it("a place on a shape A plan locks without touching the agreed window", async () => {
    const places = await seedPlaces(env, 2);
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...t, preset: "simple", options: places } });
    await org.client.call("lockPlan", { params: { planId: plan.id } });
    const p = await view(org, plan.id);
    expect(p.status).toBe("locked");
    expect(p.agreedWindow).toBeNull();
  });

  it("a re-pick after the lock moves the place only: the agreed time stays", async () => {
    const { org, friends, plan, pitches, s } = await slotPlan({ shape: "pick_both", friends: 1 });
    const [b] = friends;
    const [A, B] = pitches;
    await org.client.call("castVote", { params: { planId: plan.id, pitchId: A!.id }, body: { value: "in" } });
    await tap(b!, plan.id, [s[1]!]);
    await org.client.call("lockPlan", { params: { planId: plan.id } });
    const locked = await view(org, plan.id);
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { repick: { pitchId: B!.id } } });
    const moved = await view(org, plan.id);
    expect(moved.loop!.decidedPitchId).toBe(B!.id);
    expect(moved.agreedWindow).toEqual(locked.agreedWindow);
  });
});

describe("answers: members", () => {
  it("a tap replaces the earlier ones; an empty list clears them; the answer is the caller's own", async () => {
    const { org, friends, plan, s } = await slotPlan({ friends: 2 });
    const [b, c] = friends;
    await tap(b!, plan.id, [s[0]!, s[1]!]);
    await tap(c!, plan.id, [s[0]!]);
    const own = await b!.client.call("listAvailability", { params: { planId: plan.id } });
    expect(own.mySlotIds).toEqual([s[0], s[1]]);
    // Nobody else's taps are in the answer list.
    expect(JSON.stringify(own.answers)).not.toContain(s[1]!);
    expect((await tap(b!, plan.id, [s[2]!])).availability.slotIds).toEqual([s[2]]);
    expect((await b!.client.call("listAvailability", { params: { planId: plan.id } })).mySlotIds).toEqual([s[2]]);
    expect((await tap(b!, plan.id, [])).availability.slotIds).toEqual([]);
    expect((await view(org, plan.id)).loop!.slots.map((x) => x.works)).toEqual([1, 0, 0]);
    // Tapping the same slot twice is one tap.
    await tap(c!, plan.id, [s[0]!, s[0]!]);
    expect((await view(org, plan.id)).loop!.slots.map((x) => x.works)).toEqual([1, 0, 0]);
  });

  it("a tap brings an invited or out member in; 'can't make it' clears their taps", async () => {
    const { org, friends, plan, s } = await slotPlan({ friends: 1 });
    const [b] = friends;
    await b!.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    await tap(b!, plan.id, [s[1]!]);
    expect((await view(b!, plan.id)).myState).toBe("in");
    expect((await view(org, plan.id)).loop!.slots.map((x) => x.works)).toEqual([0, 1, 0]);
    await b!.client.call("putAvailability", { params: { planId: plan.id }, body: { answer: "cant" } });
    expect((await view(b!, plan.id)).myState).toBe("out");
    expect(await answerRows(plan.id)).toHaveLength(0);
    // 'cant' takes no slots.
    await expectApiError(b!.client.call("putAvailability", { params: { planId: plan.id }, body: { answer: "cant", slotIds: [s[0]!] } }), 400);
  });

  it("a person who is out does not count, a maybe does not count, and a stranger cannot answer", async () => {
    const { org, friends, plan, s } = await slotPlan({ friends: 2 });
    const [b, c] = friends;
    await tap(b!, plan.id, [s[2]!]);
    await tap(c!, plan.id, [s[2]!]);
    await c!.client.call("setMyState", { params: { planId: plan.id }, body: { state: "maybe" } });
    await b!.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    expect((await view(org, plan.id)).loop!.slots.map((x) => x.works)).toEqual([0, 0, 0]);
    const stranger = await signIn(env);
    await expectApiError(tap(stranger, plan.id, [s[0]!]), 404);
  });

  it("a slot of another plan is refused, and so is any answer once the plan is locked", async () => {
    const one = await slotPlan({ friends: 1 });
    const two = await slotPlan({ friends: 0 });
    const [b] = one.friends;
    await expectApiError(tap(b!, one.plan.id, [two.s[0]!]), 400);
    await expectApiError(tap(b!, one.plan.id, [one.s[0]!, two.s[1]!]), 400);
    expect(await answerRows(one.plan.id)).toHaveLength(0);
    await one.org.client.call("lockPlan", { params: { planId: one.plan.id } });
    await expectApiError(tap(b!, one.plan.id, [one.s[0]!]), 409, "plan_closed");
  });

  it("shape A refuses slot answers, with the member's other answers still working", async () => {
    const places = await seedPlaces(env, 2);
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...t, preset: "simple", options: places } });
    const f = await signIn(env);
    await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    const anySlot = "00000000-0000-4000-8000-000000000001";
    await expectApiError(tap(f, plan.id, [anySlot]), 409, "conflict");
    await expectApiError(tap(f, plan.id, []), 409, "conflict");
    expect(await answerRows(plan.id)).toHaveLength(0);
    const ok = await f.client.call("putAvailability", { params: { planId: plan.id }, body: { answer: "works" } });
    expect(ok.availability.slotIds).toBeUndefined();
    expect((await f.client.call("listAvailability", { params: { planId: plan.id } })).mySlotIds).toBeUndefined();
  });
});

describe("editing the slots keeps the answers that stay", () => {
  it("replacing one of three slots keeps the answers on the other two", async () => {
    const { org, friends, plan, s } = await slotPlan({ friends: 2 });
    const [b, c] = friends;
    await tap(b!, plan.id, [s[0]!, s[1]!]);
    await tap(c!, plan.id, [s[1]!, s[2]!]);
    await tap(org, plan.id, [s[0]!]);

    // Replace the third slot (at 2) with a new one (at 3).
    const up = await org.client.call("updatePlan", { params: { planId: plan.id }, body: { slots: [at(0), at(1), at(3)] } });
    const now = up.plan.loop!.slots;
    expect(now.map((x) => [x.position, x.startsAt])).toEqual([[1, at(0)], [2, at(1)], [3, at(3)]]);
    // The two slots that stayed are the same rows (same ids); the new one is new.
    expect(now[0]!.id).toBe(s[0]);
    expect(now[1]!.id).toBe(s[1]);
    expect(now[2]!.id).not.toBe(s[2]);

    // Their answers are still there: b has both, c has the one that stayed, the organiser has hers.
    expect((await b!.client.call("listAvailability", { params: { planId: plan.id } })).mySlotIds).toEqual([s[0], s[1]]);
    expect((await c!.client.call("listAvailability", { params: { planId: plan.id } })).mySlotIds).toEqual([s[1]]);
    expect((await org.client.call("listAvailability", { params: { planId: plan.id } })).mySlotIds).toEqual([s[0]]);
    expect(up.plan.loop!.slots.map((x) => x.works)).toEqual([2, 2, 0]);
    expect(await answerRows(plan.id)).toHaveLength(4);
  });

  it("slots that move place keep their answers: one added before, one dropped before", async () => {
    const { org, friends, plan, slots, s } = await slotPlan({ friends: 1, slots: [at(1), at(2)] });
    const [b] = friends;
    await tap(b!, plan.id, [s[0]!, s[1]!]);

    // A slot added before both: they move down to positions 2 and 3.
    const added = await org.client.call("updatePlan", { params: { planId: plan.id }, body: { slots: [at(0), at(1), at(2)] } });
    expect(added.plan.loop!.slots.map((x) => [x.position, x.startsAt, x.id])).toEqual([
      [1, at(0), expect.any(String)], [2, at(1), slots[0]!.id], [3, at(2), slots[1]!.id],
    ]);
    expect((await b!.client.call("listAvailability", { params: { planId: plan.id } })).mySlotIds).toEqual([slots[0]!.id, slots[1]!.id]);

    // The first dropped: the other two move back up to positions 1 and 2.
    const dropped = await org.client.call("updatePlan", { params: { planId: plan.id }, body: { slots: [at(1), at(2)] } });
    expect(dropped.plan.loop!.slots.map((x) => [x.position, x.id])).toEqual([[1, slots[0]!.id], [2, slots[1]!.id]]);
    expect((await b!.client.call("listAvailability", { params: { planId: plan.id } })).mySlotIds).toEqual([slots[0]!.id, slots[1]!.id]);
  });

  it("sending the same slots again changes nothing, and a removed slot takes its answers with it", async () => {
    const { org, friends, plan, s } = await slotPlan({ friends: 1 });
    const [b] = friends;
    await tap(b!, plan.id, [s[0]!, s[2]!]);
    const same = await org.client.call("updatePlan", { params: { planId: plan.id }, body: { slots: [at(2), at(0), at(1)] } });
    expect(same.plan.loop!.slots.map((x) => x.id)).toEqual(s);
    expect(await answerRows(plan.id)).toHaveLength(2);
    const fewer = await org.client.call("updatePlan", { params: { planId: plan.id }, body: { slots: [at(0)] } });
    expect(fewer.plan.loop!.slots.map((x) => x.id)).toEqual([s[0]]);
    expect(await answerRows(plan.id)).toEqual([expect.objectContaining({ slotId: s[0] })]);
  });
});

describe("answers: guests", () => {
  it("a guest's answer counts: it breaks the tie the members left", async () => {
    const { org, friends, plan, s } = await slotPlan({ friends: 1 });
    const [b] = friends;
    // Members: the organiser says s1, b says s2. A tie, and the earlier slot (s1) would win.
    await tap(org, plan.id, [s[1]!]);
    await tap(b!, plan.id, [s[2]!]);
    const code = plan.linkCode!;
    const g = await joinAsGuest(code);
    // Before their own tap a guest sees the slots but not the counts.
    expect(g.card.slots!.map((x) => [x.startsAt, x.works, x.mine])).toEqual([[at(0), null, false], [at(1), null, false], [at(2), null, false]]);
    const card = await guestTap(g.who, code, [s[2]!]);
    expect(card.slots!.map((x) => [x.works, x.mine])).toEqual([[0, false], [1, false], [2, true]]);
    expect(card.you).toEqual({ firstName: "Amani", state: "in" });
    expect((await view(org, plan.id)).loop!.slots.map((x) => x.works)).toEqual([0, 1, 2]);

    await org.client.call("lockPlan", { params: { planId: plan.id } });
    const locked = await view(org, plan.id);
    expect(Date.parse(locked.agreedWindow!.start)).toBe(Date.parse(at(2)));
    const [msg] = await env.admin.sql<{ body: string }[]>`select body from public.plan_messages where plan_id = ${plan.id} and kind = 'locked'`;
    expect(msg!.body).toContain("2 of 3 said it works");
    // The guest's page now shows the agreed time as the window.
    const done = await caller(env).client.call("getGuestPlan", { params: { linkCode: code } });
    expect(Date.parse(done.window!.start)).toBe(Date.parse(at(2)));
  });

  it("a tap replaces the guest's earlier ones, an empty list clears them, and 'out' clears them too", async () => {
    const { plan, s } = await slotPlan({ friends: 0 });
    const code = plan.linkCode!;
    const g = await joinAsGuest(code);
    await guestTap(g.who, code, [s[0]!, s[1]!]);
    expect((await guestTap(g.who, code, [s[2]!])).slots!.map((x) => x.mine)).toEqual([false, false, true]);
    expect((await guestTap(g.who, code, [])).slots!.map((x) => x.mine)).toEqual([false, false, false]);
    await guestTap(g.who, code, [s[1]!]);
    const out = await g.who.client.call("answerGuestPlan", { params: { linkCode: code }, body: { state: "out" } });
    expect(out.slots!.map((x) => [x.works, x.mine])).toEqual([[null, false], [null, false], [null, false]]);
    expect(await answerRows(plan.id)).toHaveLength(0);
    // Saying in again keeps no old tap; a tap brings an out guest back in.
    const back = await guestTap(g.who, code, [s[0]!]);
    expect(back.you).toEqual({ firstName: "Amani", state: "in" });
    expect(back.slots!.map((x) => x.mine)).toEqual([true, false, false]);
  });

  it("a guest's tap survives a slot edit that keeps its slot", async () => {
    const { org, plan, s } = await slotPlan({ friends: 0 });
    const code = plan.linkCode!;
    const g = await joinAsGuest(code);
    await guestTap(g.who, code, [s[0]!, s[1]!]);
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { slots: [at(1), at(2), at(3)] } });
    const card = await caller(env, { headers: { "x-guest-token": g.token } }).client.call("getGuestPlan", { params: { linkCode: code } });
    expect(card.slots!.map((x) => [x.startsAt, x.mine])).toEqual([[at(1), true], [at(2), false], [at(3), false]]);
  });

  it("refuses: shape A, another plan's slot, a missing or foreign token, and a decided plan", async () => {
    // Shape A.
    const places = await seedPlaces(env, 2);
    const o = await signIn(env);
    const { plan: a } = await o.client.call("createPlan", { body: { occasion: "dinner", ...t, preset: "simple", options: places } });
    const ga = await joinAsGuest(a.linkCode!);
    await expectApiError(guestTap(ga.who, a.linkCode!, []), 409, "conflict");
    expect(ga.card.slots).toBeUndefined();

    // A "when?" plan.
    const { org, plan, s } = await slotPlan({ friends: 0 });
    const other = await slotPlan({ friends: 0 });
    const code = plan.linkCode!;
    const g = await joinAsGuest(code);
    await expectApiError(guestTap(g.who, code, [other.s[0]!]), 400);
    await expectApiError(guestTap(caller(env), code, [s[0]!]), 401, "guest_token_invalid");
    const foreign = await joinAsGuest(other.plan.linkCode!);
    await expectApiError(guestTap(foreign.who, code, [s[0]!]), 401, "guest_token_invalid");
    // More than 3 is a bad request.
    await expectApiError(guestTap(g.who, code, [s[0]!, s[1]!, s[2]!, s[0]!]), 400);
    expect(await answerRows(plan.id)).toHaveLength(0);

    // Decided: the guest's answer is refused, with nothing written.
    await org.client.call("lockPlan", { params: { planId: plan.id } });
    await expectApiError(guestTap(g.who, code, [s[0]!]), 409, "plan_closed");
    expect(await answerRows(plan.id)).toHaveLength(0);
  });

  it("a link that is switched off is gone for the slots route too", async () => {
    const { org, plan, s } = await slotPlan({ friends: 0 });
    const code = plan.linkCode!;
    const g = await joinAsGuest(code);
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { settings: { anyoneWithLink: false } } });
    await expectApiError(guestTap(g.who, code, [s[0]!]), 404, "link_gone");
  });
});
