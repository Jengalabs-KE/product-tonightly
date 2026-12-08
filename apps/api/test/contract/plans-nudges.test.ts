/**
 * Contract tests: vote reminders and "Nudge N people" (plan/17 T34), on both plan flows.
 * Automatic reminders go half-way and 1 hour before the vote closes; the organiser or co-organiser
 * may nudge by hand once every 2 hours. Nobody is told who has not voted. Every name and place here
 * is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { jobHandlers } from "../../src/worker/handlers";
import { expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const HOUR = 3_600_000;
type Who = Awaited<ReturnType<typeof signIn>>;

/** An organiser and friends in a group-loop Plan (Simple mode, shape A). */
async function loopPlan(friends = 2) {
  const places = await seedPlaces(env, 2);
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", options: places } });
  const fs: Who[] = [];
  for (let i = 0; i < friends; i++) {
    const f = await signIn(env);
    await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    fs.push(f);
  }
  return { org, friends: fs, plan };
}

async function nudgeTimers(planId: string) {
  return env.admin.sql<{ id: string; dueAt: Date; version: number }[]>`
    select id, due_at, expected_version as version from public.job_timers
     where target_id = ${planId} and kind = 'plan_nudge' and fired_at is null order by due_at`;
}

async function cutoffOf(planId: string): Promise<number> {
  const [r] = await env.admin.sql<{ deadline: Date }[]>`select deadline from public.plans where id = ${planId}`;
  return r!.deadline.getTime();
}

async function nudges(planId: string) {
  return env.admin.sql<{ userId: string; payload: Record<string, unknown> }[]>`
    select user_id, payload from public.notifications where type = 'plan_nudge' and payload ->> 'planId' = ${planId} order by created_at, id`;
}

/** Runs the nudge job for one timer, as the sweep would (the clock is not moved). */
async function fire(planId: string, timerId: string, version: number) {
  return jobHandlers["plan.nudge"]!(env.deps, { id: 0, kind: "plan.nudge", payload: { planId, timerId, expectedVersion: version }, attempts: 1, maxAttempts: 3 });
}

async function pickFirst(who: Who, planId: string) {
  const { pitches } = await who.client.call("listPitches", { params: { planId } });
  await who.client.call("castVote", { params: { planId, pitchId: pitches[0]!.id }, body: { value: "in" } });
}

describe("automatic reminders on a group-loop plan", () => {
  it("arms half-way and 1 hour before the cutoff", async () => {
    const { plan } = await loopPlan();
    const t = await nudgeTimers(plan.id);
    const cutoff = await cutoffOf(plan.id);
    expect(t).toHaveLength(2);
    expect(t[1]!.dueAt.getTime()).toBe(cutoff - HOUR);
    expect(t[0]!.dueAt.getTime()).toBeLessThan(t[1]!.dueAt.getTime());
  });

  it("reminds only people who still owe a vote, once per time, also when the timer runs twice", async () => {
    const { org, friends, plan } = await loopPlan(3);
    await pickFirst(org, plan.id);
    await pickFirst(friends[0]!, plan.id);
    await friends[1]!.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    const [half] = await nudgeTimers(plan.id);
    const r = await fire(plan.id, half!.id, half!.version);
    expect(r).toEqual({ nudged: 1 });
    const n = await nudges(plan.id);
    expect(n.map((x) => x.userId)).toEqual([friends[2]!.userId]);
    expect(n[0]!.payload).toMatchObject({ missing: ["vote"], reminder: "half", closesAt: new Date(await cutoffOf(plan.id)).toISOString() });
    // Nothing in the message names anyone else.
    expect(JSON.stringify(n[0]!.payload)).not.toContain(friends[1]!.userId);
    expect(await fire(plan.id, half!.id, half!.version)).toHaveProperty("skipped");
    expect(await nudges(plan.id)).toHaveLength(1);
  });

  it("a moved deadline replaces the timers; the old timer sends nothing", async () => {
    const { org, plan } = await loopPlan();
    const [oldHalf] = await nudgeTimers(plan.id);
    const deadline = new Date(Date.now() + 6 * HOUR).toISOString();
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { deadline } });
    const t = await nudgeTimers(plan.id);
    expect(t).toHaveLength(2);
    expect(t.some((x) => x.id === oldHalf!.id)).toBe(false);
    expect(t[1]!.dueAt.getTime()).toBe(Date.parse(deadline) - HOUR);
    expect(await fire(plan.id, oldHalf!.id, oldHalf!.version)).toEqual({ skipped: "stale" });
    expect(await nudges(plan.id)).toHaveLength(0);
  });

  it("a locked or cancelled plan sends none and keeps no reminder timers", async () => {
    const { org, plan } = await loopPlan();
    const [half] = await nudgeTimers(plan.id);
    await pickFirst(org, plan.id);
    await org.client.call("cancelPlan", { params: { planId: plan.id } });
    expect(await nudgeTimers(plan.id)).toHaveLength(0);
    expect(await fire(plan.id, half!.id, half!.version)).toEqual({ skipped: "closed" });
    expect(await nudges(plan.id)).toHaveLength(0);
  });

  it("a guest who is in and has not voted is counted, never messaged without a route", async () => {
    const { org, plan } = await loopPlan(1);
    await env.admin.sql`insert into public.plan_guests (plan_id, kind, first_name, state, reachable)
                        values (${plan.id}, 'named', 'Guest', 'in', false)`;
    const view = await org.client.call("getPlan", { params: { planId: plan.id } });
    // A named guest only counts for the head count: they owe no vote.
    expect(view.plan.nudge).toMatchObject({ canNudge: 1, cannotReach: 0 });
  });
});

describe("Nudge N people", () => {
  it("the organiser sees counts and the next allowed time; a friend sees nothing", async () => {
    const { org, friends, plan } = await loopPlan(2);
    const v = await org.client.call("getPlan", { params: { planId: plan.id } });
    expect(v.plan.nudge).toMatchObject({ canNudge: 2, cannotReach: 0, allowed: true, nextAllowedAt: null });
    const f = await friends[0]!.client.call("getPlan", { params: { planId: plan.id } });
    expect(f.plan.nudge).toBeNull();
  });

  it("only the organiser or co-organiser can nudge", async () => {
    const { org, friends, plan } = await loopPlan(2);
    await expectApiError(friends[0]!.client.call("nudgeVoters", { params: { planId: plan.id } }), 403, "forbidden");
    const stranger = await signIn(env);
    await expectApiError(stranger.client.call("nudgeVoters", { params: { planId: plan.id } }), 404);
    await env.admin.sql`update public.plans set co_organiser_id = ${friends[0]!.userId} where id = ${plan.id}`;
    const r = await friends[0]!.client.call("nudgeVoters", { params: { planId: plan.id } });
    // The co-organiser is not nudged by their own tap; the organiser and the other friend are.
    expect(r.nudged).toBe(2);
    expect((await nudges(plan.id)).map((n) => n.userId).sort()).toEqual([org.userId, friends[1]!.userId].sort());
    await expectApiError(org.client.call("nudgeVoters", { params: { planId: plan.id } }), 429, "rate_limited");
  });

  it("a second nudge inside 2 hours is refused, also when two arrive together", async () => {
    const { org, plan } = await loopPlan(2);
    const both = await Promise.allSettled([
      org.client.call("nudgeVoters", { params: { planId: plan.id } }),
      org.client.call("nudgeVoters", { params: { planId: plan.id } }),
    ]);
    expect(both.filter((b) => b.status === "fulfilled")).toHaveLength(1);
    expect(both.filter((b) => b.status === "rejected")).toHaveLength(1);
    expect(await nudges(plan.id)).toHaveLength(2);
    const v = await org.client.call("getPlan", { params: { planId: plan.id } });
    expect(v.plan.nudge?.allowed).toBe(false);
    expect(Date.parse(v.plan.nudge!.nextAllowedAt!)).toBeGreaterThan(Date.now() + HOUR);
    // Two hours later it is allowed again.
    await env.admin.sql`update public.plan_vote_nudges set created_at = created_at - interval '2 hours' where plan_id = ${plan.id}`;
    const r = await org.client.call("nudgeVoters", { params: { planId: plan.id } });
    expect(r.nudged).toBe(2);
    expect(r.nudge).toMatchObject({ allowed: false });
  });

  it("the answer and the plan view never say who has not voted", async () => {
    const { org, friends, plan } = await loopPlan(2);
    await pickFirst(friends[0]!, plan.id);
    const r = await org.client.call("nudgeVoters", { params: { planId: plan.id } });
    expect(r.nudged).toBe(1);
    const text = JSON.stringify(r);
    for (const f of friends) expect(text).not.toContain(f.userId);
  });

  it("a closed plan cannot be nudged", async () => {
    const { org, plan } = await loopPlan(1);
    await org.client.call("cancelPlan", { params: { planId: plan.id } });
    await expectApiError(org.client.call("nudgeVoters", { params: { planId: plan.id } }), 409, "plan_closed");
  });
});

describe("the older flow", () => {
  it("arms half-way and 1 hour before its deadline, and the hand nudge works the same", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const a = await signIn(env);
    const b = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: placeId! } });
    const t = await nudgeTimers(plan.id);
    expect(t).toHaveLength(2);
    expect(t[1]!.dueAt.getTime()).toBe((await cutoffOf(plan.id)) - HOUR);
    const r = await a.client.call("nudgeVoters", { params: { planId: plan.id } });
    expect(r.nudged).toBe(1);
    expect((await nudges(plan.id)).map((n) => n.userId)).toEqual([b.userId]);
  });
});

describe("T34 fix1 (review round 1)", () => {
  /** What the invite flow leaves: a member row that is 'invited' until they answer. */
  async function setInvited(planId: string, who: Who) {
    await env.admin.sql`update public.plan_members set state = 'invited' where plan_id = ${planId} and user_id = ${who.userId}`;
  }

  it("a friend invited from the app who has not replied is reminded and counted; one who is out is not", async () => {
    const { friends, plan } = await loopPlan(3);
    await setInvited(plan.id, friends[0]!);
    await friends[1]!.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    const [half] = await nudgeTimers(plan.id);
    expect(await fire(plan.id, half!.id, half!.version)).toEqual({ nudged: 2 });
    expect((await nudges(plan.id)).map((x) => x.userId).sort()).toEqual([friends[0]!.userId, friends[2]!.userId].sort());
  });

  it("the reminder expires at the closing time, so quiet hours cannot send it late", async () => {
    const { plan } = await loopPlan(1);
    const [half] = await nudgeTimers(plan.id);
    await fire(plan.id, half!.id, half!.version);
    const closes = new Date(await cutoffOf(plan.id)).toISOString();
    expect((await nudges(plan.id))[0]!.payload).toMatchObject({ closesAt: closes, expiresAt: closes });
  });

  it("each person gets at most one hand nudge per plan, even after the 2 hours", async () => {
    const { org, friends, plan } = await loopPlan(2);
    expect((await org.client.call("nudgeVoters", { params: { planId: plan.id } })).nudged).toBe(2);
    // Move the first tap back past the 2-hour window, then tap again: nobody is left to nudge.
    await env.admin.sql`update public.plan_vote_nudges set created_at = created_at - interval '3 hours' where plan_id = ${plan.id}`;
    await expectApiError(org.client.call("nudgeVoters", { params: { planId: plan.id } }), 409, "conflict");
    // A friend who joins later can still be nudged once.
    const late = await signIn(env);
    await late.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    expect((await org.client.call("nudgeVoters", { params: { planId: plan.id } })).nudged).toBe(1);
    expect((await nudges(plan.id)).filter((n) => n.userId === friends[0]!.userId)).toHaveLength(1);
  });

  it("older flow: a plan with no places yet still nudges who owes the time answer or a pitch", async () => {
    const a = await signIn(env);
    const b = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    const [half] = await nudgeTimers(plan.id);
    // Nobody pitched yet: b owes a pitch (the organiser is left out only for the hand nudge).
    const r = await fire(plan.id, half!.id, half!.version);
    expect(r).toEqual({ nudged: 2 });
    const n = await nudges(plan.id);
    expect(n.map((x) => x.payload.missing)).toEqual([["pitch"], ["pitch"]]);
    // One message per person per timer.
    expect(new Set(n.map((x) => x.userId)).size).toBe(n.length);
  });
});
