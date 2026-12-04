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
afterAll(async () => env.close());

/** Akinyi's cap is below every place on the list, so K1 sends the organiser a "cutoff" prompt (as SC-19). */
async function blockedCrew(): Promise<Crew> {
  const c = await crew(env);
  await c.akinyi.client.call("putNeeds", { params: { planId: c.planId }, body: { budgetCapMinor: 100_000 } });
  await c.say(c.org, c.places[0]!);
  await c.say(c.brian, c.places[0]!);
  return c;
}

/** More than one sweep (100 timers) and more than one job run (50 jobs) of older rows, for other Plans. */
async function olderBacklog(): Promise<void> {
  await env.admin.sql`
    insert into public.job_timers (kind, target_id, due_at)
    select 'plan_nudge', gen_random_uuid(), now() - interval '2 days' - make_interval(secs => g) from generate_series(1, 230) g`;
  await env.admin.sql`
    insert into public.jobs (kind, payload, priority, run_at)
    select 'plan.nudge', jsonb_build_object('planId', gen_random_uuid()::text), 2,
           now() - interval '2 days' - make_interval(secs => g) from generate_series(1, 130) g`;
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
