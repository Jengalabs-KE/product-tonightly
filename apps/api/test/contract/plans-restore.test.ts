/**
 * Contract tests for F17: Undo right after calling a Plan off, and "Bring it back" later (one route,
 * POST /plans/:planId/restore). Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
import { mountG4, ok } from "./bookings-self-helpers";
import { delivered } from "./notify-delivery";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
  mountG4(env);
});
afterAll(async () => env.close());

type Who = Awaited<ReturnType<typeof signIn>>;

/** A group-loop Plan for tomorrow evening with two places and one friend who joined by the link. */
async function loopPlan() {
  const places = await seedPlaces(env, 2);
  const org = await signIn(env);
  const t = tomorrowEvening();
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...t, preset: "simple", options: places } });
  const friend = await signIn(env);
  await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  await friend.client.call("castVote", { params: { planId: plan.id, pitchId: pitches[0]!.id }, body: { value: "in" } });
  return { org, friend, plan, planId: plan.id, places, pitches, slot: t.proposedWindow.start, linkCode: plan.linkCode! };
}

/** An older Plan with one friend, two pitches and a vote. */
async function oldPlan() {
  const places = await seedPlaces(env, 2);
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
  const friend = await signIn(env);
  await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  const ids: string[] = [];
  for (const placeId of places) ids.push((await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId, source: "search" } })).pitch.id);
  await friend.client.call("castVote", { params: { planId: plan.id, pitchId: ids[0]! }, body: { value: "in" } });
  return { org, friend, plan, planId: plan.id, pitchIds: ids, linkCode: plan.linkCode! };
}

const cancel = (who: Who, planId: string) => who.client.call("cancelPlan", { params: { planId } });
const restore = (who: Who, planId: string) => who.client.call("restorePlan", { params: { planId } });

const pending = (planId: string) => env.admin.sql<{ kind: string; due: Date; version: number | null }[]>`
  select kind, due_at as due, expected_version as version from public.job_timers
   where fired_at is null and (target_id = ${planId} or target_id in (select id from public.bookings where plan_id = ${planId}))
   order by kind`;

const counts = async (planId: string) => {
  const [r] = await env.admin.sql<{ votes: number; pitches: number; members: number }[]>`
    select (select count(*)::int from public.votes where plan_id = ${planId}) as votes,
           (select count(*)::int from public.pitches where plan_id = ${planId} and status = 'active') as pitches,
           (select count(*)::int from public.plan_members where plan_id = ${planId}) as members`;
  return r!;
};

async function expectTimersAhead(planId: string) {
  const t = await pending(planId);
  const [v] = await env.admin.sql<{ v: number }[]>`select state_version as v from public.plans where id = ${planId}`;
  for (const x of t) {
    expect(x.due.getTime()).toBeGreaterThan(Date.now() + 30_000);
    if (x.version !== null) expect(x.version).toBe(v!.v);
  }
  // Nothing doubled (an older plan has two nudges, at different times).
  expect(new Set(t.map((x) => `${x.kind}@${x.due.getTime()}`)).size).toBe(t.length);
  expect(t.filter((x) => x.kind !== "plan_nudge").length).toBe(new Set(t.filter((x) => x.kind !== "plan_nudge").map((x) => x.kind)).size);
  return [...new Set(t.map((x) => x.kind))];
}

describe("bring it back: group-loop plans", () => {
  it("open: back to voting with votes, places and members kept, fresh K1 and K2 timers, the friend told", async () => {
    const p = await loopPlan();
    const before = await counts(p.planId);
    await cancel(p.org, p.planId);
    expect(await pending(p.planId)).toEqual([]);
    const r = await restore(p.org, p.planId);
    expect(r.plan.status).toBe("voting");
    expect(r.restored).toEqual({ from: "voting", to: "voting", bookingStaysCancelled: false });
    expect(await counts(p.planId)).toEqual(before);
    expect((await expectTimersAhead(p.planId)).filter((k) => k !== "plan_nudge")).toEqual(["plan_deadline", "plan_lock_confirm"]);
    expect(await delivered(env, p.friend.userId, p.planId, "plan_restored")).toEqual(["send"]);
    const line = await env.admin.sql<{ body: string }[]>`select body from public.plan_messages where plan_id = ${p.planId} and kind = 'restored'`;
    expect(line[0]!.body).toMatch(/brought this Plan back/);
    // The share link works again.
    expect((await p.friend.client.call("planPreview", { params: { linkCode: p.linkCode } })).status).toBe("voting");
  });

  it("open with its cutoff passed while it was off: a new cutoff ahead, nothing fires at once", async () => {
    const p = await loopPlan();
    await cancel(p.org, p.planId);
    await env.admin.sql`update public.plans set deadline = now() - interval '30 minutes',
                          settings = settings || '{"custom_deadline": true}'::jsonb where id = ${p.planId}`;
    await restore(p.org, p.planId);
    await expectTimersAhead(p.planId);
    await env.worker.tick();
    expect((await p.org.client.call("getPlan", { params: { planId: p.planId } })).plan.status).toBe("voting");
  });

  it("locked: back to locked on the same place, with the night timers", async () => {
    const p = await loopPlan();
    await p.org.client.call("lockPlan", { params: { planId: p.planId } });
    const decided = (await p.org.client.call("getPlan", { params: { planId: p.planId } })).plan.loop!.decidedPitchId;
    await cancel(p.org, p.planId);
    const r = await restore(p.org, p.planId);
    expect(r.restored).toEqual({ from: "locked", to: "locked", bookingStaysCancelled: false });
    expect(r.plan.loop!.decidedPitchId).toBe(decided);
    expect(await expectTimersAhead(p.planId)).toEqual(["plan_expire", "reminder", "walkin_offer"]);
    expect(await delivered(env, p.friend.userId, p.planId, "plan_restored")).toEqual(["send"]);
  });

  it("booked: comes back decided, not booked, and says the venue booking stays cancelled", async () => {
    const p = await loopPlan();
    await p.org.client.call("lockPlan", { params: { planId: p.planId } });
    const b = (await ok(p.org, "POST", `/plans/${p.planId}/bookings/self`,
      { route: "call", placeId: p.places[0]!, slot: p.slot, partySize: 2, saidYes: true }, 201)).booking as { id: string };
    await cancel(p.org, p.planId);
    const r = await restore(p.org, p.planId);
    expect(r.plan.status).toBe("locked");
    expect(r.restored).toEqual({ from: "booked", to: "locked", bookingStaysCancelled: true });
    const [row] = await env.admin.sql<{ state: string }[]>`select state from public.bookings where id = ${b.id}`;
    expect(row!.state).toBe("cancelled_by_user");
    const line = await env.admin.sql<{ body: string }[]>`select body from public.plan_messages where plan_id = ${p.planId} and kind = 'restored'`;
    expect(line[0]!.body).toMatch(/venue booking stays cancelled/);
    // It can be booked again.
    await ok(p.org, "POST", `/plans/${p.planId}/bookings/self`, { route: "call", placeId: p.places[0]!, slot: p.slot, partySize: 2, saidYes: true }, 201);
  });
});

describe("bring it back: older plans", () => {
  it("voting: back with votes and pitches, and a deadline ahead even if it passed while off", async () => {
    const p = await oldPlan();
    const before = await counts(p.planId);
    await cancel(p.org, p.planId);
    await env.admin.sql`update public.plans set deadline = now() - interval '5 minutes', extended = true where id = ${p.planId}`;
    const r = await restore(p.org, p.planId);
    expect(r.plan.status).toBe("voting");
    expect(await counts(p.planId)).toEqual(before);
    expect(await expectTimersAhead(p.planId)).toContain("plan_deadline");
    await env.worker.tick();
    expect((await p.org.client.call("getPlan", { params: { planId: p.planId } })).plan.status).toBe("voting");
  });

  it("gathering: back to gathering, and the friend who said out is told too", async () => {
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    const friend = await signIn(env);
    await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await friend.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    await cancel(org, plan.id);
    const r = await restore(org, plan.id);
    expect(r.restored).toMatchObject({ from: "gathering", to: "gathering" });
    expect(await delivered(env, friend.userId, plan.id, "plan_restored")).toEqual(["send"]);
  });

  it("locked: back to locked, and the friend is told", async () => {
    const p = await oldPlan();
    for (const who of [p.org, p.friend])
      for (const pitchId of p.pitchIds) await who.client.call("castVote", { params: { planId: p.planId, pitchId }, body: { value: "in" } });
    await env.worker.tick();
    await cancel(p.org, p.planId);
    const r = await restore(p.org, p.planId);
    expect(r.restored).toEqual({ from: "locked", to: "locked", bookingStaysCancelled: false });
    expect(await delivered(env, p.friend.userId, p.planId, "plan_restored")).toEqual(["send"]);
  });

  it("a Plan called off before this change comes back to voting", async () => {
    const p = await oldPlan();
    await env.admin.sql`update public.plans set status = 'cancelled', settings = settings - 'called_off' where id = ${p.planId}`;
    const r = await restore(p.org, p.planId);
    expect(r.restored).toMatchObject({ from: "voting", to: "voting" });
  });
});

describe("who and when", () => {
  it("refuses a friend, a guest, and anyone on a Plan that is not called off", async () => {
    const p = await loopPlan();
    await expectApiError(restore(p.org, p.planId), 409, "plan_closed");
    await cancel(p.org, p.planId);
    await expectApiError(restore(p.friend, p.planId), 403);
    const guest = await signIn(env, { guest: "Testguest" });
    await expectApiError(restore(guest, p.planId), 404);
    for (const s of ["expired", "happened"]) {
      await env.admin.sql`update public.plans set status = ${s} where id = ${p.planId}`;
      await expectApiError(restore(p.org, p.planId), 409, "plan_closed");
    }
  });

  it("refuses once its time has passed", async () => {
    const p = await loopPlan();
    await cancel(p.org, p.planId);
    await env.admin.sql`update public.plans set proposed_window = tstzrange(now() - interval '1 hour', now() + interval '2 hours', '[)') where id = ${p.planId}`;
    const e = await expectApiError(restore(p.org, p.planId), 409, "plan_closed");
    expect(e.message).toMatch(/time has passed/);
  });

  it("refuses a Plan emptied by its last member leaving, and a party", async () => {
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await org.client.call("removeMember", { params: { planId: plan.id, userId: org.userId } });
    await expectApiError(restore(org, plan.id), 403);

    const host = await signIn(env);
    const d = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    const start = `${d}T16:30:00.000Z`;
    const party = await host.client.call("createParty", {
      body: { title: "Test party", type: "house_party", planDate: d, window: { start, end: new Date(Date.parse(start) + 4 * 3600_000).toISOString() } },
    });
    await host.client.call("cancelParty", { params: { planId: party.party.planId } });
    await expectApiError(restore(host, party.party.planId), 409, "conflict");
  });

  it("cancel and bring back twice, and a double tap: one state, one set of timers", async () => {
    const p = await loopPlan();
    for (let i = 0; i < 2; i++) {
      await cancel(p.org, p.planId);
      await restore(p.org, p.planId);
    }
    await cancel(p.org, p.planId);
    const both = await Promise.allSettled([restore(p.org, p.planId), restore(p.org, p.planId)]);
    expect(both.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((both.find((x) => x.status === "rejected") as PromiseRejectedResult).reason).toMatchObject({ status: 409, code: "plan_closed" });
    expect((await p.org.client.call("getPlan", { params: { planId: p.planId } })).plan.status).toBe("voting");
    expect((await expectTimersAhead(p.planId)).filter((k) => k !== "plan_nudge")).toEqual(["plan_deadline", "plan_lock_confirm"]);
    const [s] = await env.admin.sql<{ kept: boolean }[]>`select settings ? 'called_off' as kept from public.plans where id = ${p.planId}`;
    expect(s!.kept).toBe(false);
  });
});
