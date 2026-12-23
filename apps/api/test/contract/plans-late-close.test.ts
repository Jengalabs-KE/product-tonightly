/**
 * A plan made for soon still decides itself before it starts, also when its vote closes 15 minutes or
 * less before the start, or would close after it. Needs the database. Every name and place is made up.
 *
 * Time passes by moving the plan and its open timers back, so no test waits.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const MIN = 60_000;
const nairobiDay = (t: number) => new Date(t + 180 * MIN).toISOString().slice(0, 10);

/** The day and a 3 hour window that starts `minutes` from now. */
function soon(minutes: number) {
  const start = Date.now() + minutes * MIN;
  return { planDate: nairobiDay(start), proposedWindow: { start: new Date(start).toISOString(), end: new Date(start + 180 * MIN).toISOString() } };
}

/** Places with no opening hours, so the time of day a test runs at never rules one out. */
async function alwaysOpen(n: number): Promise<string[]> {
  const ids = await seedPlaces(env, n);
  await env.admin.sql`update public.places set hours = null where id = any(${ids}::uuid[])`;
  return ids;
}

/** A group plan that starts `starts` minutes from now, a friend in it, and the organiser's vote. */
async function groupPlan(starts: number, closes?: number) {
  const options = await alwaysOpen(2);
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...soon(starts), preset: "simple", options, ...(closes === undefined ? {} : { deadline: new Date(Date.now() + closes * MIN).toISOString() }) },
  });
  const friend = await signIn(env);
  await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  await org.client.call("castVote", { params: { planId: plan.id, pitchId: pitches[0]!.id }, body: { value: "in" } });
  return { org, friend, planId: plan.id, pitchId: pitches[0]!.id };
}

/** `minutes` go by for this plan. */
async function pass(planId: string, minutes: number): Promise<void> {
  const by = env.admin.sql`make_interval(mins => ${minutes})`;
  await env.admin.sql`update public.plans set created_at = created_at - ${by}, deadline = deadline - ${by},
                        proposed_window = tstzrange(lower(proposed_window) - ${by}, upper(proposed_window) - ${by}, '[)') where id = ${planId}`;
  await env.admin.sql`update public.job_timers set due_at = due_at - ${by} where target_id = ${planId} and fired_at is null`;
}

async function row(planId: string) {
  const [r] = await env.admin.sql<{ status: string; pick: string | null; left: number; start: Date }[]>`
    select status, decided_pitch_id as pick, (extract(epoch from lower(proposed_window) - now()) / 60)::float8 as left,
           lower(proposed_window) as start from public.plans where id = ${planId}`;
  return r!;
}

const notes = (planId: string, type: string) => env.admin.sql<{ userId: string; payload: { expiresAt?: string } }[]>`
  select user_id, payload from public.notifications where type = ${type} and payload ->> 'planId' = ${planId}`;

/** Runs the worker minute by minute until the plan locks or starts. Says how long before the start it locked. */
async function runToStart(planId: string): Promise<{ status: string; pick: string | null; left: number }> {
  for (;;) {
    await env.worker.tick();
    const r = await row(planId);
    if (r.status === "locked" || r.left <= 0) return r;
    await pass(planId, 1);
  }
}

async function locksInTime(p: Awaited<ReturnType<typeof groupPlan>>): Promise<number> {
  const end = await runToStart(p.planId);
  expect(end).toMatchObject({ status: "locked", pick: p.pitchId });
  expect(end.left).toBeGreaterThan(0);
  const told = await notes(p.planId, "plan_locked");
  expect(told.filter((n) => n.userId === p.friend.userId)).toHaveLength(1);
  // "It's on" is worth nothing once the plan has started, so the message ends there.
  const { start } = await row(p.planId);
  for (const n of told) expect(n.payload.expiresAt).toBe(start.toISOString());
  return end.left;
}

/** The worker runs once a minute here, so a lock can be up to a minute (and the test's own seconds) late. */
function around(left: number, before: number): void {
  expect(left).toBeLessThanOrEqual(before + 0.1);
  expect(left).toBeGreaterThan(before - 1.5);
}

describe("a group plan for soon locks before it starts", () => {
  it.each([
    ["voting closes 15 minutes before the start", 60, 45, 15],
    ["voting closes 5 minutes before the start", 65, 60, 5],
    ["voting is asked to close at the start", 60, 60, 5],
    ["no closing time chosen, table in 30 minutes", 30, undefined, 10],
    ["no closing time chosen, table in 15 minutes", 15, undefined, 5],
    ["no closing time chosen, table in 4 minutes", 4, undefined, 2],
  ])("%s", async (_name, starts, closes, before) => {
    around(await locksInTime(await groupPlan(starts, closes)), before);
  });

  it("called off, then brought back 50 minutes before", async () => {
    const p = await groupPlan(180);
    await p.org.client.call("cancelPlan", { params: { planId: p.planId } });
    await pass(p.planId, 130);
    await p.org.client.call("restorePlan", { params: { planId: p.planId } });
    around(await locksInTime(p), 15);
  });

  it("called off, then brought back 4 minutes before", async () => {
    const p = await groupPlan(180);
    await p.org.client.call("cancelPlan", { params: { planId: p.planId } });
    await pass(p.planId, 176);
    await p.org.client.call("restorePlan", { params: { planId: p.planId } });
    expect((await row(p.planId)).status).not.toBe("locked");
    await locksInTime(p);
  });

  it("the start moves to before the closing time the organiser chose", async () => {
    const p = await groupPlan(180, 120);
    await p.org.client.call("updatePlan", { params: { planId: p.planId }, body: { proposedWindow: soon(90).proposedWindow } });
    await locksInTime(p);
  });

  it("with time to spare, the organiser still gets 15 minutes to confirm", async () => {
    const p = await groupPlan(180, 60);
    await pass(p.planId, 61);
    await env.worker.tick();
    expect((await row(p.planId)).status).not.toBe("locked");
    expect(await notes(p.planId, "plan_lock_prompt")).toHaveLength(1);
    await pass(p.planId, 15);
    await env.worker.tick();
    expect((await row(p.planId)).status).toBe("locked");
  });

  it("asks the organiser once when no place can win", async () => {
    const p = await groupPlan(30);
    await p.org.client.call("updatePlan", { params: { planId: p.planId }, body: { mode: "open" } });
    const { pitches } = await p.org.client.call("listPitches", { params: { planId: p.planId } });
    for (const who of [p.org, p.friend])
      for (const { id } of pitches) await who.client.call("castVote", { params: { planId: p.planId, pitchId: id }, body: { value: "pass" } });
    expect((await runToStart(p.planId)).status).toBe("voting");
    expect(await notes(p.planId, "plan_lock_prompt")).toHaveLength(1);
    expect(await notes(p.planId, "plan_locked")).toHaveLength(0);
  });
});

describe("an older plan (no group loop) for soon", () => {
  /** Two friends in and one vote: too few to decide without the extra 30 minutes. */
  async function olderPlan(starts: number, closes?: number) {
    const places = await alwaysOpen(2);
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", {
      body: { occasion: "dinner", ...soon(starts), ...(closes === undefined ? {} : { deadline: new Date(Date.now() + closes * MIN).toISOString() }) },
    });
    const friend = await signIn(env);
    await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    const ids: string[] = [];
    for (const placeId of places) ids.push((await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId, source: "search" } })).pitch.id);
    await org.client.call("castVote", { params: { planId: plan.id, pitchId: ids[0]! }, body: { value: "in" } });
    return plan.id;
  }

  it.each([
    ["the closing time is at the start", 60, 60],
    ["the extra 30 minutes would pass the start", 60, 45],
    ["no closing time chosen, starts in 20 minutes", 20, undefined],
  ])("locks before it starts: %s", async (_name, starts, closes) => {
    const planId = await olderPlan(starts, closes);
    const end = await runToStart(planId);
    expect(end.status).toBe("locked");
    expect(end.left).toBeGreaterThan(0);
  });
});
