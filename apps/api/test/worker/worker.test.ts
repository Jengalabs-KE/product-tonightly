/** The worker: Postgres job queue, job_timers sweep (deadlines, nudges), schedules and data jobs. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Worker } from "../../src/worker/worker";
import { enqueue } from "../../src/worker/queue";
import { jobHandlers, TIMER_JOBS } from "../../src/worker/handlers";
import { LOOP_TIMERS } from "../../src/modules/plans/loop";
import { seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());
beforeEach(async () => {
  // Each test starts from a quiet queue; schedules are pushed into the future.
  await env.admin.sql`delete from public.jobs`;
  await env.admin.sql`update public.job_schedules set next_run_at = now() + interval '1 day'`;
});

describe("job queue", () => {
  it("runs a job once, keeps one waiting job per dedupe key, and records the result", async () => {
    const seen: number[] = [];
    const w = new Worker(env.deps, { "test.echo": async (_d, job) => (seen.push(job.id), { ok: true }) });
    const ids = await env.deps.db.service(null, async (tx) => [
      await enqueue(tx, "test.echo", { n: 1 }, { dedupeKey: "k1" }),
      await enqueue(tx, "test.echo", { n: 2 }, { dedupeKey: "k1" }),
      await enqueue(tx, "test.echo", { n: 3 }),
    ]);
    expect(ids[1]).toBeNull();
    const r = await w.tick();
    expect(r.jobs.map((j) => j.outcome)).toEqual(["done", "done"]);
    expect(seen.sort()).toEqual([ids[0], ids[2]].sort());
    const [row] = await env.admin.sql<{ state: string; result: unknown }[]>`select state, result from public.jobs where id = ${ids[0]!}`;
    expect(row).toEqual({ state: "done", result: { ok: true } });
    expect((await w.tick()).jobs).toHaveLength(0);
  });

  it("two workers never run the same job", async () => {
    let runs = 0;
    const h = { "test.slow": async () => (runs++, await new Promise((r) => setTimeout(r, 50)), {}) };
    const w1 = new Worker({ ...env.deps, config: { ...env.config, workerId: "w1" } }, h);
    const w2 = new Worker({ ...env.deps, config: { ...env.config, workerId: "w2" } }, h);
    await env.deps.db.service(null, async (tx) => {
      for (let i = 0; i < 6; i++) await enqueue(tx, "test.slow", { i });
    });
    const [a, b] = await Promise.all([w1.tick(), w2.tick()]);
    expect(runs).toBe(6);
    expect(a.jobs.length + b.jobs.length).toBe(6);
    const ids = [...a.jobs, ...b.jobs].map((j) => j.id);
    expect(new Set(ids).size).toBe(6);
  });

  it("retries with backoff, then fails for good; errors never stop the worker", async () => {
    const w = new Worker(env.deps, { "test.boom": async () => { throw new Error("venue 123 refused"); } });
    const id = await env.deps.db.service(null, (tx) => enqueue(tx, "test.boom", {}, { maxAttempts: 2 }));
    expect((await w.tick()).jobs[0]!.outcome).toBe("retry");
    const [r1] = await env.admin.sql<{ state: string; later: boolean; lastError: string }[]>`
      select state, run_at > now() as later, last_error from public.jobs where id = ${id!}`;
    expect(r1).toMatchObject({ state: "queued", later: true, lastError: "Error: venue 123 refused" });
    await env.admin.sql`update public.jobs set run_at = now() where id = ${id!}`;
    expect((await w.tick()).jobs[0]!.outcome).toBe("failed");
    const [r2] = await env.admin.sql<{ state: string; finished: boolean }[]>`select state, finished_at is not null as finished from public.jobs where id = ${id!}`;
    expect(r2).toEqual({ state: "failed", finished: true });
  });

  it("a job left running by a dead worker goes back to the queue", async () => {
    const id = await env.deps.db.service(null, (tx) => enqueue(tx, "test.echo", {}));
    await env.admin.sql`update public.jobs set state = 'running', locked_by = 'dead', locked_at = now() - interval '11 minutes', attempts = 1 where id = ${id!}`;
    const w = new Worker(env.deps, { "test.echo": async () => ({}) });
    const r = await w.tick();
    expect(r.jobs.map((j) => j.id)).toEqual([id]);
  });

  it("leaves jobs it has no handler for (booking timers are B29's)", async () => {
    await env.deps.db.service(null, (tx) => enqueue(tx, "booking.followup", {}));
    expect((await new Worker(env.deps, { "test.echo": async () => ({}) }).tick()).jobs).toHaveLength(0);
    const [r] = await env.admin.sql<{ state: string }[]>`select state from public.jobs where kind = 'booking.followup'`;
    expect(r!.state).toBe("queued");
  });
});

describe("schedules", () => {
  it("due schedules become jobs and move to their next run", async () => {
    await env.admin.sql`update public.job_schedules set next_run_at = now() - interval '1 minute' where name in ('auth_cleanup', 'retention_sweep')`;
    const w = new Worker(env.deps, { "system.auth_cleanup": jobHandlers["system.auth_cleanup"]!, "system.retention_sweep": async () => ({}) });
    const r = await w.tick();
    expect(r.schedules).toBe(2);
    expect(r.jobs.map((j) => j.kind).sort()).toEqual(["system.auth_cleanup", "system.retention_sweep"]);
    const rows = await env.admin.sql<{ name: string; next: Date; local: string }[]>`
      select name, next_run_at as next, to_char(next_run_at at time zone 'Africa/Nairobi', 'HH24:MI') as local
        from public.job_schedules where name in ('auth_cleanup', 'retention_sweep') order by name`;
    expect(rows[0]!.next.getTime()).toBeGreaterThan(Date.now() + 50 * 60_000);
    expect(rows[1]!.local).toBe("03:00");
  });
});

describe("timers", () => {
  it("every timer kind the group loop schedules has a handler", () => {
    expect([...LOOP_TIMERS].sort()).toEqual(["plan_deadline", "plan_expire", "plan_lock_confirm", "plan_nudge", "plan_rsvp_by", "walkin_offer"]);
    for (const kind of LOOP_TIMERS) {
      const job = TIMER_JOBS[kind];
      expect(job, `no job for timer kind ${kind}`).toBeTypeOf("string");
      expect(jobHandlers[job!], `no handler for job ${job}`).toBeTypeOf("function");
    }
    // The G4 self-route check is not the group loop's: it has no handler yet.
    expect(TIMER_JOBS.booking_selfcheck).toBeUndefined();
  });

  it("a timer for an old version of the Plan does nothing", async () => {
    const a = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    // Changing the deadline bumps the version; force the old timer due as well.
    await env.admin.sql`insert into public.job_timers (kind, target_id, due_at, expected_version) values ('plan_deadline', ${plan.id}, now() - interval '1 minute', ${plan.version - 1})`;
    const r = await env.worker.tick();
    const job = r.jobs.find((j) => j.kind === "plan.deadline");
    expect(job?.outcome).toBe("done");
    const [res] = await env.admin.sql<{ result: { action: string } }[]>`select result from public.jobs where id = ${job!.id}`;
    expect(res!.result.action).toBe("stale");
    expect((await a.client.call("getPlan", { params: { planId: plan.id } })).plan.status).toBe("gathering");
  });

  it("vote reminders (T34) go once to each member who still owes a vote", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const a = await signIn(env);
    const b = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await a.client.call("putAvailability", { params: { planId: plan.id }, body: { answer: "works" } });
    const { pitch } = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: placeId! } });
    await a.client.call("castVote", { params: { planId: plan.id, pitchId: pitch.id }, body: { value: "in" } });
    const timers = await env.admin.sql<{ id: string; dueAt: Date }[]>`
      select id, due_at from public.job_timers where target_id = ${plan.id} and kind = 'plan_nudge' and fired_at is null order by due_at`;
    expect(timers.length).toBe(2); // half-way, and 1 hour before the deadline
    const [d] = await env.admin.sql<{ deadline: Date }[]>`select deadline from public.plans where id = ${plan.id}`;
    if (d?.deadline) expect(timers[1]!.dueAt.getTime()).toBe(d.deadline.getTime() - 3_600_000);
    // The half-way timer fires. (The older flow checks the version, then takes the nearest time.)
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where id = ${timers[0]!.id}`;
    await env.worker.tick();
    const notes = async () => env.admin.sql<{ userId: string; payload: { missing: string[]; reminder: string; closesAt: string } }[]>`
      select user_id, payload from public.notifications where type = 'plan_nudge' and payload ->> 'planId' = ${plan.id}`;
    const first = await notes();
    // a voted; b did not. Nobody is told who else has not voted.
    expect(first.map((n) => n.userId)).toEqual([b.userId]);
    expect(first[0]!.payload).toMatchObject({ missing: ["vote"] });
    expect(typeof first[0]!.payload.closesAt).toBe("string");
    // The same timer run again sends no second message.
    await env.admin.sql`update public.job_timers set fired_at = null, due_at = now() - interval '1 second' where id = ${timers[0]!.id}`;
    await env.worker.tick();
    expect(await notes()).toHaveLength(1);
  });

  it("a cancelled Plan's timers never fire", async () => {
    const a = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await a.client.call("cancelPlan", { params: { planId: plan.id } });
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 minute' where target_id = ${plan.id}`;
    const r = await env.worker.tick();
    expect(r.jobs.filter((j) => j.kind.startsWith("plan."))).toHaveLength(0);
  });
});

describe("data jobs", () => {
  it("the retention sweep runs and queues the file deletions", async () => {
    const r = await jobHandlers["system.retention_sweep"]!(env.deps, { id: 0, kind: "system.retention_sweep", payload: {}, attempts: 1, maxAttempts: 3 });
    expect(r.report).toBeTruthy();
    const [q] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.jobs where kind = 'system.storage_deletions' and state = 'queued'`;
    expect(q!.n).toBe(1);
  });

  it("queued files are deleted from Storage and marked done; a refused one stays queued", async () => {
    const a = await signIn(env);
    await a.client.call("updateMe", { body: { photoPath: `${a.userId}/old.jpg` } });
    await a.client.call("updateMe", { body: { photoPath: `${a.userId}/new.jpg` } });
    env.storage.fail = true;
    await jobHandlers["system.storage_deletions"]!(env.deps, { id: 0, kind: "system.storage_deletions", payload: {}, attempts: 1, maxAttempts: 3 });
    const [still] = await env.admin.sql<{ done: boolean }[]>`select done_at is not null as done from public.storage_deletions where path = ${`${a.userId}/old.jpg`}`;
    expect(still!.done).toBe(false);
    env.storage.fail = false;
    const r = await jobHandlers["system.storage_deletions"]!(env.deps, { id: 0, kind: "system.storage_deletions", payload: {}, attempts: 1, maxAttempts: 3 });
    expect(r.deleted).toBeGreaterThanOrEqual(1);
    expect(env.storage.removed).toContainEqual({ bucket: "avatars", path: `${a.userId}/old.jpg`, isFolder: false });
    const [done] = await env.admin.sql<{ outcome: string }[]>`select outcome from public.storage_deletions where path = ${`${a.userId}/old.jpg`}`;
    expect(done!.outcome).toBe("deleted");
  });

  it("overdue promises are counted and logged", async () => {
    const r = await jobHandlers["system.overdue_promises"]!(env.deps, { id: 0, kind: "system.overdue_promises", payload: {}, attempts: 1, maxAttempts: 3 });
    expect(typeof r.overdue).toBe("number");
  });

  it("clean-up removes old codes, ended sessions, old windows and finished jobs", async () => {
    const a = await signIn(env);
    await env.admin.sql`update public.auth_codes set created_at = now() - interval '25 hours', expires_at = now() - interval '25 hours' + interval '5 minutes'`;
    await a.client.call("signOut");
    await env.admin.sql`update public.api_sessions set revoked_at = now() - interval '31 days' where id = ${a.session.sessionId}`;
    await env.admin.sql`insert into public.rate_limits (bucket, window_start, hits) values ('oldbucket-test', now() - interval '3 days', 1)`;
    const r = await jobHandlers["system.auth_cleanup"]!(env.deps, { id: 0, kind: "system.auth_cleanup", payload: {}, attempts: 1, maxAttempts: 3 });
    expect(r.codes).toBeGreaterThanOrEqual(1);
    expect(r.sessions).toBeGreaterThanOrEqual(1);
    expect(r.rateWindows).toBeGreaterThanOrEqual(1);
    const id = await env.deps.db.service(null, (tx) => enqueue(tx, "test.echo", {}));
    await env.admin.sql`update public.jobs set state = 'done', finished_at = now() - interval '8 days' where id = ${id!}`;
    const q = await jobHandlers["system.queue_cleanup"]!(env.deps, { id: 0, kind: "system.queue_cleanup", payload: {}, attempts: 1, maxAttempts: 3 });
    expect(q.jobs).toBeGreaterThanOrEqual(1);
  });
});

describe("the dedupe key never jams the worker", () => {
  it("a stale job whose fresh twin is waiting is closed, and everything else still runs", async () => {
    const ran: string[] = [];
    const w = new Worker(env.deps, { "test.check": async (_d, job) => (ran.push(String(job.payload.n)), {}) });
    const ids = await env.deps.db.service(null, async (tx) => [await enqueue(tx, "test.check", { n: "stale" }, { dedupeKey: "plan.check_lock:x" })]);
    await env.admin.sql`update public.jobs set state = 'running', locked_by = 'dead', locked_at = now() - interval '11 minutes', attempts = 1 where id = ${ids[0]!}`;
    await env.deps.db.service(null, (tx) => enqueue(tx, "test.check", { n: "fresh" }, { dedupeKey: "plan.check_lock:x" }));
    const r = await w.tick();
    expect(ran).toEqual(["fresh"]);
    expect(r.jobs).toHaveLength(1);
    const [old] = await env.admin.sql<{ state: string }[]>`select state from public.jobs where id = ${ids[0]!}`;
    expect(old!.state).toBe("cancelled");
  });

  it("a failing job gives way to a waiting twin instead of throwing", async () => {
    let calls = 0;
    const w = new Worker(env.deps, {
      "test.flaky": async (deps, job) => {
        calls++;
        if (job.payload.n === 1) {
          await deps.db.service(null, (tx) => enqueue(tx, "test.flaky", { n: 2 }, { dedupeKey: "flaky" }));
          throw new Error("first run fails");
        }
        return {};
      },
    });
    await env.deps.db.service(null, (tx) => enqueue(tx, "test.flaky", { n: 1 }, { dedupeKey: "flaky" }));
    const r = await w.tick();
    expect(r.jobs.map((j) => j.outcome)).toEqual(["retry", "done"]);
    expect(calls).toBe(2);
    const states = await env.admin.sql<{ state: string }[]>`select state from public.jobs where kind = 'test.flaky' order by id`;
    expect(states.map((s) => s.state)).toEqual(["cancelled", "done"]);
  });
});
