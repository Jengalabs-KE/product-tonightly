/**
 * Contract tests for F19 ("A plan is stuck with no one else in it"): an organiser who is alone can
 * always decide, book or invite later, on the older plans (today's apps) and on group-loop plans.
 * Groups of two or more keep the quorum rules. Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, passDeadline, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
import { ok } from "./bookings-self-helpers";
import { delivered } from "./notify-delivery";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Who = Awaited<ReturnType<typeof signIn>>;

const status = async (planId: string) =>
  (await env.admin.sql<{ status: string }[]>`select status from public.plans where id = ${planId}`)[0]!.status;

/** An older (non-loop) Plan made by one organiser, with `n` places pitched by them. */
async function oldPlan(n: number) {
  const org = await signIn(env);
  const t = tomorrowEvening();
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...t } });
  expect(plan.loop).toBeNull();
  const places = await seedPlaces(env, Math.max(n, 3));
  const pitchIds: string[] = [];
  for (const placeId of places.slice(0, n)) {
    const r = await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId, source: "search" } });
    pitchIds.push(r.pitch.id);
  }
  return { org, plan, planId: plan.id, places, pitchIds, slot: t.proposedWindow.start };
}

/** A group-loop Plan by one organiser, with these places offered (none: shape only). */
async function loopPlan(n: number) {
  const org = await signIn(env);
  const t = tomorrowEvening();
  const places = await seedPlaces(env, 3);
  const body = n > 0
    ? { occasion: "dinner" as const, ...t, preset: "simple" as const, options: places.slice(0, n) }
    : { occasion: "dinner" as const, ...t, shape: "pick_place" as const };
  const { plan } = await org.client.call("createPlan", { body });
  expect(plan.loop).not.toBeNull();
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  return { org, plan, planId: plan.id, places, pitchIds: pitches.map((p) => p.id), slot: t.proposedWindow.start };
}

const lock = (who: Who, planId: string) => who.client.call("lockPlan", { params: { planId } });

/** The organiser records a table they booked themselves; the Plan is then `booked`. */
async function book(who: Who, planId: string, placeId: string, slot: string) {
  await ok(who, "POST", `/plans/${planId}/bookings/self`, { route: "call", placeId, slot, partySize: 2, saidYes: true }, 201);
  expect(await status(planId)).toBe("booked");
}

const winnerPlace = async (planId: string) =>
  (await env.admin.sql<{ placeId: string }[]>`
    select x.place_id from public.plans p join public.pitches x on x.id = p.decided_pitch_id where p.id = ${planId}`)[0]!.placeId;

async function join(planId: string): Promise<Who> {
  const [p] = await env.admin.sql<{ code: string }[]>`select link_code as code from public.plans where id = ${planId}`;
  const f = await signIn(env);
  await f.client.call("joinPlan", { body: { linkCode: p!.code } });
  return f;
}

/** The organiser invites someone from the app; they never answer. */
async function invite(org: Who, planId: string): Promise<Who> {
  const c = await signIn(env);
  await c.client.call("follow", { params: { userId: org.userId } });
  await org.client.call("addPlanMembers", { params: { planId }, body: { userIds: [c.userId] } });
  return c;
}

/** The deadline passes (extended once), then the extension passes too. */
async function passBoth(planId: string) {
  await passDeadline(env, planId);
  await env.worker.tick();
  await env.admin.sql`update public.plans set deadline = now() - interval '31 minutes' where id = ${planId}`;
  await env.admin.sql`update public.job_timers set due_at = now() - interval '1 minute' where target_id = ${planId} and fired_at is null and kind = 'plan_deadline'`;
  await env.worker.tick();
}

const isStillOpen = async (planId: string) => expect(["gathering", "voting"]).toContain(await status(planId));

describe("older plans: invites nobody answered", () => {
  it("one unanswered invite and a place: the organiser locks early", async () => {
    const p = await oldPlan(1);
    await invite(p.org, p.planId);
    const r = await lock(p.org, p.planId);
    expect(r.result).toMatchObject({ winningPitchId: p.pitchIds[0], needsOrganiserConfirm: false });
    expect(await status(p.planId)).toBe("locked");
  });

  it("no place: never locks, says what to do once, then a place can be added and locked", async () => {
    const p = await oldPlan(0);
    await invite(p.org, p.planId);
    expect((await expectApiError(lock(p.org, p.planId), 409, "conflict")).message).toMatch(/no place yet/i);
    await passBoth(p.planId);
    await isStillOpen(p.planId);
    const lines = await env.admin.sql`select 1 from public.plan_messages where plan_id = ${p.planId} and kind = 'no_place'`;
    expect(lines).toHaveLength(1);
    await p.org.client.call("createPitch", { params: { planId: p.planId }, body: { placeId: p.places[0]!, source: "search" } });
    await lock(p.org, p.planId);
    expect(await status(p.planId)).toBe("locked");
  });

  it("no place with a friend who joined: waits; a first vote does not lock it, the organiser does", async () => {
    const p = await oldPlan(0);
    const friend = await join(p.planId);
    await passBoth(p.planId);
    await isStillOpen(p.planId);
    const ids: string[] = [];
    for (const placeId of p.places.slice(0, 2))
      ids.push((await p.org.client.call("createPitch", { params: { planId: p.planId }, body: { placeId, source: "search" } })).pitch.id);
    await friend.client.call("castVote", { params: { planId: p.planId, pitchId: ids[0]! }, body: { value: "in" } });
    await env.worker.tick();
    await isStillOpen(p.planId);
    // The time is up, so the organiser decides, and is asked to check the pick as at any late lock.
    const r = await lock(p.org, p.planId);
    expect(r.result.needsOrganiserConfirm).toBe(true);
    expect(await status(p.planId)).toBe("locked");
  });
});

describe("group-loop plans: invites nobody answered", () => {
  it("no place at the cutoff: stays open; with a place the organiser locks", async () => {
    const p = await loopPlan(0);
    await invite(p.org, p.planId);
    await env.admin.sql`update public.plans set deadline = now() - interval '20 minutes',
                          settings = settings || '{"custom_deadline": true}'::jsonb where id = ${p.planId}`;
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 minute' where target_id = ${p.planId} and fired_at is null`;
    await env.worker.tick();
    await isStillOpen(p.planId);
    await expectApiError(lock(p.org, p.planId), 409, "conflict");
    await p.org.client.call("createPitch", { params: { planId: p.planId }, body: { placeId: p.places[0]!, source: "search" } });
    await lock(p.org, p.planId);
    expect(await status(p.planId)).toBe("locked");
  });
});

describe("older plans: an organiser alone", () => {
  it("no places: is told to add one, adds one, decides and books", async () => {
    const p = await oldPlan(0);
    const e = await expectApiError(lock(p.org, p.planId), 409, "conflict");
    expect(e.message).toMatch(/just you.*Add a place/);
    const r = await p.org.client.call("createPitch", { params: { planId: p.planId }, body: { placeId: p.places[0]!, source: "search" } });
    const res = await lock(p.org, p.planId);
    expect(res.result).toMatchObject({ winningPitchId: r.pitch.id, needsOrganiserConfirm: false });
    expect(await status(p.planId)).toBe("locked");
    await book(p.org, p.planId, p.places[0]!, p.slot);
  });

  it("one place and no votes, or votes on fewer than 3 places: can lock early (was quorum_not_met)", async () => {
    const one = await oldPlan(1);
    expect((await lock(one.org, one.planId)).result.winningPitchId).toBe(one.pitchIds[0]);

    const three = await oldPlan(3);
    await three.org.client.call("castVote", { params: { planId: three.planId, pitchId: three.pitchIds[1]! }, body: { value: "love" } });
    const r = await lock(three.org, three.planId);
    expect(r.result.status).not.toBe("no_pitches");
    expect(await status(three.planId)).toBe("locked");
    await book(three.org, three.planId, await winnerPlace(three.planId), three.slot);
  });

  it("deadline passed with places: locks at once, no 30-minute extension, no confirm needed", async () => {
    const p = await oldPlan(2);
    await passDeadline(env, p.planId);
    await env.worker.tick();
    expect(await status(p.planId)).toBe("locked");
    const [x] = await env.admin.sql<{ extended: boolean }[]>`select extended from public.plans where id = ${p.planId}`;
    expect(x!.extended).toBe(false);
    expect((await p.org.client.call("getResult", { params: { planId: p.planId } })).result.needsOrganiserConfirm).toBe(false);
  });

  it("deadline passed with no places: stays open and says what to do; a new place waits for the organiser's tap", async () => {
    const p = await oldPlan(0);
    await passDeadline(env, p.planId);
    await env.worker.tick();
    await env.worker.tick();
    expect(["gathering", "voting"]).toContain(await status(p.planId));
    const lines = await env.admin.sql<{ body: string }[]>`select body from public.plan_messages where plan_id = ${p.planId} and kind = 'alone_no_place'`;
    expect(lines).toHaveLength(1);
    expect(lines[0]!.body).toMatch(/Add a place, then lock it/);
    for (const placeId of p.places.slice(0, 2))
      await p.org.client.call("createPitch", { params: { planId: p.planId }, body: { placeId, source: "search" } });
    await env.worker.tick();
    expect(["gathering", "voting"]).toContain(await status(p.planId));
    await lock(p.org, p.planId);
    expect(await status(p.planId)).toBe("locked");
  });

  it("everyone else said they can't make it, or left: the organiser decides alone", async () => {
    const p = await oldPlan(3);
    const out = await join(p.planId);
    const gone = await join(p.planId);
    await expectApiError(lock(p.org, p.planId), 409, "quorum_not_met");
    await out.client.call("setMyState", { params: { planId: p.planId }, body: { state: "out" } });
    await gone.client.call("removeMember", { params: { planId: p.planId, userId: gone.userId } });
    await lock(p.org, p.planId);
    expect(await status(p.planId)).toBe("locked");
  });

  it("invites later: a joiner counts under the normal quorum rules", async () => {
    const q = await oldPlan(3);
    await q.org.client.call("castVote", { params: { planId: q.planId, pitchId: q.pitchIds[0]! }, body: { value: "in" } });
    const friend = await join(q.planId);
    // Two people in: at least 2 must vote on 3 places. The organiser alone no longer decides.
    await expectApiError(lock(q.org, q.planId), 409, "quorum_not_met");
    for (const pitchId of q.pitchIds.slice(1)) await q.org.client.call("castVote", { params: { planId: q.planId, pitchId }, body: { value: "in" } });
    await expectApiError(lock(q.org, q.planId), 409, "quorum_not_met");
    for (const pitchId of q.pitchIds.slice(0, 2)) await friend.client.call("castVote", { params: { planId: q.planId, pitchId }, body: { value: "maybe" } });
    // Three of three would lock at once; two of three keeps it open for the organiser's tap.
    await lock(q.org, q.planId).catch(() => undefined);
    expect(await status(q.planId)).toBe("voting");
    await friend.client.call("castVote", { params: { planId: q.planId, pitchId: q.pitchIds[2]! }, body: { value: "pass" } });
    await env.worker.tick();
    expect(await status(q.planId)).toBe("locked");
  });

  it("invites later, also once it is decided", async () => {
    const p = await oldPlan(1);
    await lock(p.org, p.planId);
    const c = await signIn(env);
    await c.client.call("follow", { params: { userId: p.org.userId } });
    const v = await p.org.client.call("addPlanMembers", { params: { planId: p.planId }, body: { userIds: [c.userId] } });
    expect(v.plan.members.find((m) => m.userId === c.userId)).toMatchObject({ state: "invited" });
    expect(await delivered(env, c.userId, p.planId, "plan_invite")).toEqual(["send"]);
  });
});

describe("group-loop plans: an organiser alone", () => {
  it("with places and no votes: locks on the leader and books", async () => {
    const p = await loopPlan(2);
    await lock(p.org, p.planId);
    expect(await status(p.planId)).toBe("locked");
    await book(p.org, p.planId, await winnerPlace(p.planId), p.slot);
  });

  it("with no places: is told to add one, adds one, decides", async () => {
    const p = await loopPlan(0);
    const e = await expectApiError(lock(p.org, p.planId), 409, "conflict");
    expect(e.message).toBe("There is no place on the list yet. Add one, then lock it.");
    await p.org.client.call("createPitch", { params: { planId: p.planId }, body: { placeId: p.places[0]!, source: "search" } });
    await lock(p.org, p.planId);
    expect(await status(p.planId)).toBe("locked");
  });

  it("past the cutoff (K2): the timer locks on the leader", async () => {
    const p = await loopPlan(2);
    await env.admin.sql`update public.plans set deadline = now() - interval '20 minutes',
                          settings = settings || '{"custom_deadline": true}'::jsonb where id = ${p.planId}`;
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 minute' where target_id = ${p.planId} and fired_at is null`;
    await env.worker.tick();
    expect(await status(p.planId)).toBe("locked");
  });

  it("everyone else said they can't make it: the organiser still decides", async () => {
    const p = await loopPlan(2);
    const f = await join(p.planId);
    await f.client.call("castVote", { params: { planId: p.planId, pitchId: p.pitchIds[1]! }, body: { value: "in" } });
    await f.client.call("setMyState", { params: { planId: p.planId }, body: { state: "out" } });
    await lock(p.org, p.planId);
    expect(await status(p.planId)).toBe("locked");
  });

  it("invites later, also once it is decided (was refused)", async () => {
    const p = await loopPlan(2);
    await lock(p.org, p.planId);
    const c = await signIn(env);
    await c.client.call("follow", { params: { userId: p.org.userId } });
    const v = await p.org.client.call("addPlanMembers", { params: { planId: p.planId }, body: { userIds: [c.userId] } });
    expect(v.plan.members.some((m) => m.userId === c.userId)).toBe(true);
    expect(await delivered(env, c.userId, p.planId, "plan_invite")).toEqual(["send"]);
  });
});

describe("groups of 3 and 12 keep quorum on older plans", () => {
  it("the organiser can't lock early until half have voted on 3 places", async () => {
    for (const n of [3, 12]) {
      const p = await oldPlan(3);
      const friends: Who[] = [];
      for (let i = 1; i < n; i++) friends.push(await join(p.planId));
      await expectApiError(lock(p.org, p.planId), 409, "quorum_not_met");
      const need = Math.max(Math.ceil(n / 2), 2);
      const voters = [p.org, ...friends].slice(0, need);
      for (const v of voters) for (const pitchId of p.pitchIds)
        await v.client.call("castVote", { params: { planId: p.planId, pitchId }, body: { value: "in" } });
      await lock(p.org, p.planId);
      expect(await status(p.planId)).toBe("locked");
      await book(p.org, p.planId, await winnerPlace(p.planId), p.slot);
    }
  });
});
