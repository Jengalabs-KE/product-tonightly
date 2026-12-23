/**
 * An open plan still decides itself at its deadline after a change that raises its version but not its
 * deadline ("Most people", the "then:" line, an offered seat taken), and never once its time has
 * started. Needs the database. Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const HOUR = 3_600_000;

/** An open group plan with two friends in it, and the organiser's vote on the first place. */
async function votedPlan() {
  const options = await seedPlaces(env, 3);
  // No opening hours, so the time of day a test runs at never rules a place out.
  await env.admin.sql`update public.places set hours = null where id = any(${options}::uuid[])`;
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", options } });
  const friend = await signIn(env);
  await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  await org.client.call("castVote", { params: { planId: plan.id, pitchId: pitches[0]!.id }, body: { value: "in" } });
  return { org, friend, plan, pitchId: pitches[0]!.id };
}

async function row(planId: string) {
  const [r] = await env.admin.sql<{ status: string; stateVersion: number; decidedPitchId: string | null }[]>`
    select status, state_version, decided_pitch_id from public.plans where id = ${planId}`;
  return r!;
}

/** The cutoff was `minutes` ago, and this timer of the plan is due. No version is touched. */
async function timeIsUp(planId: string, minutes: number, kind: "plan_deadline" | "plan_lock_confirm"): Promise<void> {
  await env.admin.sql`update public.plans set deadline = now() - make_interval(mins => ${minutes}),
                        settings = settings || '{"custom_deadline": true}'::jsonb where id = ${planId}`;
  const due = await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second'
                                   where target_id = ${planId} and kind = ${kind} and fired_at is null returning id`;
  expect(due, `one open ${kind} timer`).toHaveLength(1);
}

/** What the plan's last job of this kind reported. */
async function lastResult(planId: string, kind: string) {
  const [j] = await env.admin.sql<{ state: string; result: { action?: string; locked: boolean } }[]>`
    select state, result from public.jobs where kind = ${kind} and payload ->> 'planId' = ${planId} order by id desc limit 1`;
  return j;
}

async function notes(planId: string, type: string): Promise<number> {
  const [n] = await env.admin.sql<{ n: number }[]>`
    select count(*)::int as n from public.notifications where type = ${type} and payload ->> 'planId' = ${planId}`;
  return n!.n;
}

/** Runs the cutoff and then the lock: the organiser is asked, then the plan locks on the leader. */
async function decidesItself(planId: string, pitchId: string): Promise<void> {
  await timeIsUp(planId, 1, "plan_deadline");
  await env.worker.tick();
  expect(await notes(planId, "plan_lock_prompt")).toBe(1);
  await timeIsUp(planId, 20, "plan_lock_confirm");
  await env.worker.tick();
  expect(await row(planId)).toMatchObject({ status: "locked", decidedPitchId: pitchId });
}

describe("a plan whose version went up still decides itself", () => {
  it("after the organiser sets Most people", async () => {
    const { org, plan, pitchId } = await votedPlan();
    const before = await row(plan.id);
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { seatLimit: 8 } });
    expect((await row(plan.id)).stateVersion).toBeGreaterThan(before.stateVersion);
    await decidesItself(plan.id, pitchId);
  });

  it("after the organiser sets the \"then:\" line", async () => {
    const { org, plan, pitchId } = await votedPlan();
    const before = await row(plan.id);
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { thenNote: "then: dancing" } });
    expect((await row(plan.id)).stateVersion).toBeGreaterThan(before.stateVersion);
    await decidesItself(plan.id, pitchId);
  });

  it("after someone takes an offered seat", async () => {
    const { org, friend, plan, pitchId } = await votedPlan();
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { seatLimit: 2 } });
    const next = await signIn(env);
    await next.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await friend.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    // Only the seat's own change is under test: the timers are brought up to date just before it.
    const before = await row(plan.id);
    await env.admin.sql`update public.job_timers set expected_version = ${before.stateVersion} where target_id = ${plan.id} and fired_at is null`;
    await next.client.call("takePlanSeat", { params: { planId: plan.id } });
    expect((await row(plan.id)).stateVersion).toBeGreaterThan(before.stateVersion);
    await decidesItself(plan.id, pitchId);
  });
});

describe("a deadline the organiser moved later", () => {
  it("does nothing when the old timer still fires, not even an early question", async () => {
    const { friend, plan, pitchId } = await votedPlan();
    await friend.client.call("castVote", { params: { planId: plan.id, pitchId }, body: { value: "in" } });
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second'
                         where target_id = ${plan.id} and kind = 'plan_deadline' and fired_at is null`;
    await env.worker.tick();
    expect(await lastResult(plan.id, "plan.deadline")).toMatchObject({ state: "done", result: { locked: false, action: "open" } });
    expect(await notes(plan.id, "plan_lock_prompt")).toBe(0);
  });
});

describe("a plan with several times to vote on", () => {
  /** Two times on offer, `first` and `second` hours from now; the proposed start is `proposed` hours from now. */
  async function timesPlan(proposed: number, first: number, second: number) {
    const { plan, pitchId } = await votedPlan();
    const t = (h: number) => new Date(Date.now() + h * HOUR);
    await env.admin.sql`update public.plans set mode = 'open', shape = 'pick_both',
                          proposed_window = tstzrange(${t(proposed)}, ${t(proposed + 3)}, '[)') where id = ${plan.id}`;
    for (const [i, h] of [first, second].entries())
      await env.admin.sql`insert into public.plan_slots (plan_id, position, starts_at) values (${plan.id}, ${i + 1}, ${t(h)})`;
    await timeIsUp(plan.id, 20, "plan_lock_confirm");
    await env.worker.tick();
    return { plan, pitchId };
  }

  it("locks when the proposed start has passed but the winning time is ahead", async () => {
    const { plan, pitchId } = await timesPlan(-1, 1, 2);
    expect(await row(plan.id)).toMatchObject({ status: "locked", decidedPitchId: pitchId });
  });

  it("does not lock when the winning time has passed", async () => {
    const { plan } = await timesPlan(2, -1, 1);
    expect((await row(plan.id)).status).not.toBe("locked");
    expect(await notes(plan.id, "plan_locked")).toBe(0);
  });
});

describe("a plan whose time has started", () => {
  it.each([["the proposed time", "proposed_window"], ["the agreed time", "agreed_window"]])(
    "is not locked by a late timer, and nobody is told anything (%s)", async (_name, column) => {
      const { plan } = await votedPlan();
      const start = new Date(Date.now() - HOUR);
      await env.admin.sql`update public.plans set ${env.admin.sql(column)} = tstzrange(${start}, ${new Date(start.getTime() + 3 * HOUR)}, '[)') where id = ${plan.id}`;
      for (const kind of ["plan_deadline", "plan_lock_confirm"] as const) {
        await timeIsUp(plan.id, 120, kind);
        await env.worker.tick();
        expect(await lastResult(plan.id, kind === "plan_deadline" ? "plan.deadline" : "plan.lock_confirm"))
          .toMatchObject({ state: "done", result: { locked: false, action: "started" } });
      }
      expect((await row(plan.id)).status).not.toBe("locked");
      expect(await notes(plan.id, "plan_locked")).toBe(0);
      expect(await notes(plan.id, "plan_lock_prompt")).toBe(0);
    });

  it("an older plan (no group loop) is not locked by its timer either", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    const { pitch } = await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: placeId! } });
    expect(pitch.id).toBeTruthy();
    const start = new Date(Date.now() - HOUR);
    await env.admin.sql`update public.plans set deadline = now() - interval '2 hours', created_at = now() - interval '1 day',
                          proposed_window = tstzrange(${start}, ${new Date(start.getTime() + 3 * HOUR)}, '[)') where id = ${plan.id}`;
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second'
                         where target_id = ${plan.id} and kind = 'plan_deadline' and fired_at is null`;
    await env.worker.tick();
    expect((await lastResult(plan.id, "plan.deadline"))!.result).toEqual({ locked: false, action: "started" });
    expect((await row(plan.id)).status).not.toBe("locked");
    expect(await notes(plan.id, "plan_locked")).toBe(0);
  });
});
