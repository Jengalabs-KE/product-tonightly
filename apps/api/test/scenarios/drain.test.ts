/**
 * The scenario driver reaches a Plan's own timers even when many older due timers and queued jobs
 * of other Plans are waiting. One worker tick takes only the oldest 100 timers and 50 jobs, so a
 * single tick could not be trusted to reach this Plan's K1 or K2 (the SC-19 flake).
 *
 * The other Plans here are throwaway ids with no rows behind them. Only this file's own Plan is read
 * back; nothing of anyone else's is changed except by the worker's normal run.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TestEnv } from "../helpers";
import { ApiWalk, crew, lockPrompts, scenarioEnv, type Crew } from "./driver";

let env: TestEnv;
beforeAll(async () => {
  env = await scenarioEnv();
});

/** Every row this file makes, so the clean-up touches nothing else (other seats share the database). */
const ownTimerIds: string[] = [];
const ownJobIds: number[] = [];
const throwawayPlanIds: string[] = [];
const ownPlanIds: string[] = [];

afterAll(async () => {
  try {
    // Our own Plans' leftover timers (the "never fires" case leaves K1 due): mark them fired.
    if (ownPlanIds.length) {
      await env.admin.sql`update public.job_timers set fired_at = now() where target_id::text = any(${ownPlanIds}) and fired_at is null`;
      await env.admin.sql`delete from public.jobs where state = 'queued' and payload->>'planId' = any(${ownPlanIds})`;
    }
    // The backlog: the jobs and timers we inserted, and the jobs the sweep made from them.
    if (ownJobIds.length) await env.admin.sql`delete from public.jobs where id = any(${ownJobIds}::bigint[])`;
    if (throwawayPlanIds.length) await env.admin.sql`delete from public.jobs where payload->>'planId' = any(${throwawayPlanIds})`;
    if (ownTimerIds.length) await env.admin.sql`delete from public.job_timers where id = any(${ownTimerIds}::uuid[])`;
    // Proof: nothing of ours is left due, queued or unfired.
    const ids = [...ownPlanIds, ...throwawayPlanIds];
    const [left] = await env.admin.sql<{ jobs: number; timers: number }[]>`
      select (select count(*)::int from public.jobs where state = 'queued' and (id = any(${ownJobIds}::bigint[]) or payload->>'planId' = any(${ids}))) as jobs,
             (select count(*)::int from public.job_timers where fired_at is null and due_at <= now() and (id = any(${ownTimerIds}::uuid[]) or target_id::text = any(${ids}))) as timers`;
    expect(left).toEqual({ jobs: 0, timers: 0 });
  } finally {
    await env.close();
  }
});

/** Akinyi's cap is below every place on the list, so K1 sends the organiser a "cutoff" prompt (as SC-19). */
async function blockedCrew(): Promise<Crew> {
  const c = await crew(env);
  ownPlanIds.push(c.planId);
  await c.akinyi.client.call("putNeeds", { params: { planId: c.planId }, body: { budgetCapMinor: 100_000 } });
  await c.say(c.org, c.places[0]!);
  await c.say(c.brian, c.places[0]!);
  return c;
}

/** More than one sweep (100 timers) and more than one job run (50 jobs) of older rows, for other Plans. */
async function olderBacklog(): Promise<void> {
  const timers = await env.admin.sql<{ id: string; target_id: string }[]>`
    insert into public.job_timers (kind, target_id, due_at)
    select 'plan_nudge', gen_random_uuid(), now() - interval '2 days' - make_interval(secs => g) from generate_series(1, 230) g
    returning id, target_id`;
  ownTimerIds.push(...timers.map((t) => t.id));
  throwawayPlanIds.push(...timers.map((t) => t.target_id));
  // One attempt only: a failing backlog job ("No such Plan.") must not retry into the next files.
  const jobs = await env.admin.sql<{ id: number; plan_id: string }[]>`
    insert into public.jobs (kind, payload, priority, run_at, max_attempts)
    select 'plan.nudge', jsonb_build_object('planId', gen_random_uuid()::text), 2,
           now() - interval '2 days' - make_interval(secs => g), 1 from generate_series(1, 130) g
    returning id, payload->>'planId' as plan_id`;
  ownJobIds.push(...jobs.map((j) => Number(j.id)));
  throwawayPlanIds.push(...jobs.map((j) => j.plan_id));
}

describe("the walk's timers act on its own Plan behind older work of other Plans", () => {
  it("K1 and K2 still act: the cutoff prompt is sent and both timers are marked fired", async () => {
    await olderBacklog();
    const c = await blockedCrew();
    const w = await ApiWalk.share(env, c);

    await w.fire("K1");
    await w.check();
    expect(await lockPrompts(env, c.planId)).toEqual([
      { userId: c.org.userId, payload: expect.objectContaining({ prompt: "cutoff", pitchId: null }) },
    ]);
    await w.fire("K2");
    await w.check();

    const fired = await env.admin.sql<{ kind: string }[]>`
      select kind from public.job_timers
       where target_id = ${c.planId} and kind in ('plan_deadline', 'plan_lock_confirm') and fired_at is not null`;
    expect(fired.map((f) => f.kind).sort()).toEqual(["plan_deadline", "plan_lock_confirm"]);
  });

  it("a timer that never fires fails with a message naming the timer and the Plan, and does not hang", async () => {
    const c = await blockedCrew();
    // A worker that does nothing: the Plan's timer is due and stays due.
    const idle = { ...env, worker: { tick: async () => ({ schedules: 0, timers: 0, jobs: [] }) } } as unknown as TestEnv;
    const w = await ApiWalk.share(idle, c);
    const err = await w.fire("K1").then(() => null, (e: unknown) => e as Error);
    expect(err, "fire must fail").not.toBeNull();
    expect(err!.message).toContain("K1");
    expect(err!.message).toContain(c.planId);
    expect(err!.message).toMatch(/did not run in \d+ worker passes/);
    // Nothing of this Plan's was marked fired by the driver: the timer is still pending.
    const [row] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.job_timers where target_id = ${c.planId} and kind = 'plan_deadline' and fired_at is null`;
    expect(row!.n).toBe(1);
  });
});
