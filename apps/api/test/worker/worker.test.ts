/** The worker: Postgres job queue, job_timers sweep (deadlines, nudges), schedules and data jobs. */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Worker } from "../../src/worker/worker";
import { enqueue } from "../../src/worker/queue";
import { jobHandlers, TIMER_JOBS } from "../../src/worker/handlers";
import { LOOP_TIMERS } from "../../src/modules/plans/loop";
import { passDeadline, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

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

  it("a worker takes the next job at once while another is still claiming the first (needs SKIP LOCKED)", async () => {
    const [first, second] = await env.deps.db.service(null, async (tx) => [await enqueue(tx, "test.echo", { n: 1 }), await enqueue(tx, "test.echo", { n: 2 })]);
    // Worker 1 has claimed the first job, and its claim is not committed until `release` is called.
    let release = () => {};
    const gate = new Promise<void>((r) => (release = r));
    let claimed = () => {};
    const holding = new Promise<void>((r) => (claimed = r));
    const slowDb: typeof env.deps.db = Object.assign(Object.create(env.deps.db), {
      service: ((userId, fn) => env.deps.db.service(userId, async (tx) => {
        const r = await fn(tx);
        claimed();
        await gate;
        return r;
      })) as typeof env.deps.db.service,
    });
    const h = { "test.echo": async () => ({}) };
    const w1 = new Worker({ ...env.deps, db: slowDb, config: { ...env.config, workerId: "w1" } }, h);
    const w2 = new Worker({ ...env.deps, config: { ...env.config, workerId: "w2" } }, h);
    const one = w1.claim();
    await holding;
    const two = w2.claim();
    const got = await Promise.race([two, new Promise<"waited">((r) => setTimeout(() => r("waited"), 2_000))]);
    release();
    const [a, b] = await Promise.all([one, two]);
    expect(got).not.toBe("waited");
    expect([a?.id, b?.id]).toEqual([first, second]);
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

  it.each([
    ["finishes", async () => ({ ok: true })],
    ["fails", async () => { throw new Error("too late"); }],
  ])("a worker that stalled and then %s leaves a job it no longer holds alone", async (_how, fn) => {
    const w = new Worker(env.deps, { "test.echo": fn });
    const id = await env.deps.db.service(null, (tx) => enqueue(tx, "test.echo", {}, { maxAttempts: 5 }));
    const row = async () => (await env.admin.sql<{ state: string; attempts: number; result: unknown; lastError: string | null }[]>`
      select state, attempts, result, last_error from public.jobs where id = ${id!}`)[0]!;
    const late = (await w.claim())!;
    await env.admin.sql`update public.jobs set locked_at = now() - interval '11 minutes' where id = ${id!}`;
    await w.releaseStale();
    const released = await row();
    expect(released).toMatchObject({ state: "queued", attempts: 1 });
    expect(await w.runJob(late)).toBe("lost");
    expect(await row()).toEqual(released);
    // Taken again: the same worker name and job id, but another try.
    await w.claim();
    const taken = await row();
    expect(taken).toMatchObject({ state: "running", attempts: 2 });
    expect(await w.runJob(late)).toBe("lost");
    expect(await row()).toEqual(taken);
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
    // The G4 self-route check (K12) is the booking's, and is fired too.
    expect(jobHandlers[TIMER_JOBS.booking_selfcheck!]).toBeDefined();
  });

  it("a deadline timer for an old version of the Plan reads the deadline the Plan has now, and leaves it open", async () => {
    const a = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    // The Plan's deadline is still ahead; a timer from an older version is due.
    await env.admin.sql`insert into public.job_timers (kind, target_id, due_at, expected_version) values ('plan_deadline', ${plan.id}, now() - interval '1 minute', ${plan.version - 1})`;
    const r = await env.worker.tick();
    const job = r.jobs.find((j) => j.kind === "plan.deadline");
    expect(job?.outcome).toBe("done");
    const [res] = await env.admin.sql<{ result: { action: string } }[]>`select result from public.jobs where id = ${job!.id}`;
    expect(res!.result.action).toBe("open");
    expect((await a.client.call("getPlan", { params: { planId: plan.id } })).plan.status).toBe("gathering");
  });

  it("nudges tell members what they still owe", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const a = await signIn(env);
    const b = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await a.client.call("putAvailability", { params: { planId: plan.id }, body: { answer: "works" } });
    await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: placeId! } });
    const timers = await env.admin.sql<{ id: string }[]>`select id from public.job_timers where target_id = ${plan.id} and kind = 'plan_nudge' and fired_at is null`;
    expect(timers.length).toBe(2); // 50% and 85%
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where id = ${timers[0]!.id}`;
    await env.worker.tick();
    const notes = await env.admin.sql<{ userId: string; payload: { missing: string[] } }[]>`
      select user_id, payload from public.notifications where type = 'plan_nudge' and payload ->> 'planId' = ${plan.id}`;
    const byUser = Object.fromEntries(notes.map((n) => [n.userId, n.payload.missing.sort()]));
    expect(byUser[b.userId]).toEqual(["answer_time", "pitch", "vote"]);
    expect(byUser[a.userId]).toEqual(["vote"]);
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

describe("a deadline that keeps failing", () => {
  /** What the server's health check counts as failed (infra/monitoring/healthcheck.sh sends the alert). */
  async function healthCheckSees(): Promise<{ failed: number; kinds: string }> {
    const sh = readFileSync(new URL("../../../../infra/monitoring/healthcheck.sh", import.meta.url), "utf8");
    const query = /src_jobs\(\) \{ src jobs\.tsv sh_psql "([^"]+)"; \}/.exec(sh)![1]!.replace("$JOB_STUCK_MINUTES", "10");
    const [r] = await env.admin.sql.unsafe(query).values();
    return { failed: Number(r![3]), kinds: String(r![4]) };
  }

  /** A Plan past its deadline that would lock, and a worker whose deadline job fails while `cause.on`. */
  async function stuckPlan() {
    const [placeId] = await seedPlaces(env, 1);
    const a = await signIn(env);
    const b = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    const { pitch } = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: placeId! } });
    for (const who of [a, b]) await who.client.call("castVote", { params: { planId: plan.id, pitchId: pitch.id }, body: { value: "in" } });
    // Only the deadline is left to lock it: the check after a vote is dropped.
    await env.admin.sql`delete from public.jobs`;
    await passDeadline(env, plan.id);
    const cause = { on: true };
    const errors: Record<string, unknown>[] = [];
    const w = new Worker(
      { ...env.deps, log: { ...env.deps.log, error: (_m: string, d?: Record<string, unknown>) => void errors.push(d ?? {}) } },
      {
        ...jobHandlers,
        "plan.deadline": async (deps, job) => {
          if (cause.on) throw new Error("the database is out of space");
          return jobHandlers["plan.deadline"]!(deps, job);
        },
      },
    );
    /** Runs the deadline job `times` times, bringing its next try forward each time. */
    const run = async (times: number) => {
      for (let i = 0; i < times; i++) {
        await env.admin.sql`update public.jobs set run_at = now() where kind = 'plan.deadline' and state = 'queued'`;
        await w.tick();
      }
    };
    const job = async () => (await env.admin.sql<{ id: number; state: string; attempts: number; waitSeconds: number }[]>`
      select id, state, attempts, extract(epoch from run_at - now())::int as wait_seconds from public.jobs where kind = 'plan.deadline'`)[0]!;
    const alarms = () => env.admin.sql`select 1 from public.audit_log where action = 'plan_deadline_failing' and target_id = ${plan.id}`;
    const status = async () => (await a.client.call("getPlan", { params: { planId: plan.id } })).plan.status;
    return { a, plan, cause, errors, w, run, job, alarms, status };
  }

  it("raises one alarm, keeps trying, and locks the Plan once the cause is gone", async () => {
    const s = await stuckPlan();
    await s.run(4);
    expect(await s.alarms()).toHaveLength(0);
    expect((await healthCheckSees()).failed).toBe(0);
    await s.run(1);
    expect(await s.job()).toMatchObject({ state: "queued", attempts: 5 });
    expect((await s.job()).waitSeconds).toBeLessThanOrEqual(300);
    expect(await s.alarms()).toHaveLength(1);
    expect(s.errors).toHaveLength(1);
    expect(await healthCheckSees()).toEqual({ failed: 1, kinds: "plan.deadline x1" });
    // Still broken: more tries, no second alarm, and the health check keeps showing the one job.
    await s.run(3);
    expect(await s.job()).toMatchObject({ state: "queued", attempts: 8 });
    expect(await s.alarms()).toHaveLength(1);
    expect(s.errors).toHaveLength(1);
    expect(await healthCheckSees()).toEqual({ failed: 1, kinds: "plan.deadline x1" });
    expect(await s.status()).not.toBe("locked");
    // The Plan's version moved on meanwhile (a new organiser, say). The late try still counts.
    await env.admin.sql`update public.plans set state_version = state_version + 1 where id = ${s.plan.id}`;
    s.cause.on = false;
    await s.run(1);
    expect((await s.job()).state).toBe("done");
    expect(await healthCheckSees()).toEqual({ failed: 0, kinds: "" });
    expect(await s.status()).toBe("locked");
  });

  /** The Plan's time started an hour ago, with the deadline two hours before that. */
  const nightStarted = (planId: string) => env.admin.sql`
    update public.plans set proposed_window = tstzrange(now() - interval '1 hour', now() + interval '2 hours', '[)'),
           deadline = now() - interval '3 hours', created_at = now() - interval '1 day' where id = ${planId}`;
  const queue = (kind: string, planId: string) => env.deps.db.service(null, (tx) => enqueue(tx, kind, { planId }));
  /** Places with no known hours, so a time made up around now never rules them out. */
  const anyHourPlaces = async (n: number) => {
    const places = await seedPlaces(env, n);
    await env.admin.sql`update public.places set hours = null where id = any(${places})`;
    return places;
  };
  const itsOn = (planId: string) => env.admin.sql`
    select 1 from public.notifications where type = 'plan_locked' and payload ->> 'planId' = ${planId}`;
  const resultOf = async (kind: string) => (await env.admin.sql<{ state: string; result: { action?: string } }[]>`
    select state, result from public.jobs where kind = ${kind} order by id desc limit 1`)[0]!;

  it("a late try does not lock a Plan whose time has started, and announces nothing", async () => {
    const s = await stuckPlan();
    await s.run(5);
    await nightStarted(s.plan.id);
    const said = async () => (await env.admin.sql<{ kind: string }[]>`select kind from public.plan_messages where plan_id = ${s.plan.id} order by created_at, id`).map((m) => m.kind);
    const before = await said();
    s.cause.on = false;
    await s.run(1);
    expect(await resultOf("plan.deadline")).toMatchObject({ state: "done", result: { locked: false, action: "started" } });
    expect(await s.status()).not.toBe("locked");
    expect(await itsOn(s.plan.id)).toHaveLength(0);
    // The Plan's own chat says once that its time came (loop.ts, `sayStarted`). Nobody is messaged.
    expect((await said()).sort()).toEqual([...before, "started_undecided"].sort());
    expect(await healthCheckSees()).toEqual({ failed: 0, kinds: "" });
    // A vote cast afterwards does not lock it either. The organiser still can.
    await queue("plan.check_lock", s.plan.id);
    await s.w.tick();
    expect(await s.status()).not.toBe("locked");
    expect(await itsOn(s.plan.id)).toHaveLength(0);
    await s.a.client.call("lockPlan", { params: { planId: s.plan.id } });
    expect(await s.status()).toBe("locked");
  });

  it("without enough votes, a late try does not ask for votes on a night that has started", async () => {
    const s = await stuckPlan();
    await env.admin.sql`delete from public.votes where plan_id = ${s.plan.id}`;
    await nightStarted(s.plan.id);
    s.cause.on = false;
    await s.run(1);
    expect(await resultOf("plan.deadline")).toMatchObject({ state: "done", result: { action: "started" } });
    expect(await env.admin.sql`select 1 from public.notifications where type = 'plan_extended' and payload ->> 'planId' = ${s.plan.id}`).toHaveLength(0);
  });

  it("a Plan whose deadline fell after its start is not locked either, on time or hours later", async () => {
    for (const ago of ["10 seconds", "2 hours"]) {
      const s = await stuckPlan();
      await env.admin.sql`update public.plans set proposed_window = tstzrange(now() - interval '3 hours', now() + interval '1 hour', '[)'),
                                 deadline = now() - ${ago}::interval where id = ${s.plan.id}`;
      s.cause.on = false;
      await s.run(1);
      expect(await s.status(), ago).toBe("voting");
      expect(await itsOn(s.plan.id), ago).toHaveLength(0);
      await env.admin.sql`delete from public.jobs`;
    }
  });

  it("a group-loop Plan: the late lock at K2 does nothing once its time has started, and locks before it", async () => {
    for (const started of [true, false]) {
      const places = await anyHourPlaces(2);
      const a = await signIn(env);
      const b = await signIn(env);
      const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", options: places } });
      await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
      const { pitches } = await a.client.call("listPitches", { params: { planId: plan.id } });
      await b.client.call("castVote", { params: { planId: plan.id, pitchId: pitches[0]!.id }, body: { value: "in" } });
      await env.admin.sql`delete from public.jobs`;
      await env.admin.sql`update public.plans set deadline = now() - interval '3 hours', created_at = now() - interval '1 day',
                                 settings = settings || '{"custom_deadline": true}'::jsonb,
                                 proposed_window = tstzrange(now() + ${started ? "-1 hour" : "1 hour"}::interval, now() + interval '3 hours', '[)')
                           where id = ${plan.id}`;
      const before = await env.admin.sql`select 1 from public.notifications where payload ->> 'planId' = ${plan.id}`;
      await queue("plan.lock_confirm", plan.id);
      await env.worker.tick();
      const { plan: after } = await a.client.call("getPlan", { params: { planId: plan.id } });
      if (started) {
        expect(await resultOf("plan.lock_confirm")).toMatchObject({ state: "done", result: { action: "started" } });
        expect(after.status).not.toBe("locked");
        expect(await env.admin.sql`select 1 from public.notifications where payload ->> 'planId' = ${plan.id}`).toHaveLength(before.length);
      } else {
        expect(after.status).toBe("locked");
        expect((await itsOn(plan.id)).length).toBeGreaterThan(0);
      }
    }
  });

  it("a \"when?\" Plan is late only when the slot that won has started", async () => {
    for (const winner of [0, 1]) {
      const [place] = await anyHourPlaces(1);
      const a = await signIn(env);
      const t = tomorrowEvening();
      const at = (h: number) => new Date(Date.parse(t.proposedWindow.start) + h * 3_600_000).toISOString();
      const { plan } = await a.client.call("createPlan", {
        body: { occasion: "dinner", ...t, mode: "open", shape: "pick_time", options: [place!], slots: [at(0), at(1)] } });
      const slots = plan.loop!.slots;
      await env.admin.sql`insert into public.plan_slot_answers (plan_id, slot_id, user_id, works) values (${plan.id}, ${slots[winner]!.id}, ${a.userId}, true)`;
      // The first slot was an hour ago; the second is tomorrow.
      await env.admin.sql`update public.plan_slots set starts_at = now() - interval '1 hour' where id = ${slots[0]!.id}`;
      await env.admin.sql`update public.plans set deadline = now() - interval '3 hours', created_at = now() - interval '1 day',
                                 settings = settings || '{"custom_deadline": true}'::jsonb,
                                 proposed_window = tstzrange(now() - interval '1 hour', now() + interval '2 hours', '[)') where id = ${plan.id}`;
      await env.admin.sql`delete from public.jobs`;
      await queue("plan.lock_confirm", plan.id);
      await env.worker.tick();
      expect((await resultOf("plan.lock_confirm")).result, `slot ${winner} won`).toMatchObject(winner === 0 ? { locked: false, action: "started" } : { locked: true });
    }
  });

  it("a Plan that changes during the first tries is still decided", async () => {
    const s = await stuckPlan();
    await s.run(2);
    await env.admin.sql`update public.plans set state_version = state_version + 1 where id = ${s.plan.id}`;
    s.cause.on = false;
    await s.run(1);
    expect(await s.job()).toMatchObject({ state: "done", attempts: 3 });
    expect(await s.status()).toBe("locked");
  });

  it("a worker that dies on a late try does not end it", async () => {
    const s = await stuckPlan();
    await s.run(5);
    await env.admin.sql`update public.jobs set run_at = now() where kind = 'plan.deadline'`;
    const held = (await s.w.claim())!;
    expect(held).toMatchObject({ kind: "plan.deadline", attempts: 6 });
    await env.admin.sql`update public.jobs set locked_at = now() - interval '11 minutes' where id = ${held.id}`;
    await s.w.releaseStale();
    expect(await s.job()).toMatchObject({ state: "queued", attempts: 6 });
  });

  it("two late timers of one Plan are one alarm, and after a week it gives up without a new one", async () => {
    const s = await stuckPlan();
    await env.admin.sql`insert into public.jobs (kind, payload, attempts) values ('plan.deadline', ${env.admin.sql.json({ planId: s.plan.id })}, 4)`;
    await s.run(6);
    expect(await s.alarms()).toHaveLength(1);
    expect(s.errors).toHaveLength(1);
    await env.admin.sql`update public.jobs set created_at = now() - interval '8 days' where kind = 'plan.deadline'`;
    await s.run(1);
    const states = await env.admin.sql<{ state: string }[]>`select state from public.jobs where kind = 'plan.deadline'`;
    expect(states.map((x) => x.state)).toEqual(["cancelled", "cancelled"]);
    expect((await healthCheckSees()).failed).toBe(0);
    expect(await s.alarms()).toHaveLength(1);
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
