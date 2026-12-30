import type { Deps } from "../deps";
import { DEADLINE_JOBS, isOff, jobHandlers, OFF_COMMANDS, OFF_JOB, TIMER_JOBS, type JobHandler } from "./handlers";
import { enqueue, type Job } from "./queue";

/** `lost`: the job went to another worker while this one ran it, so nothing was written about it here. */
export type JobOutcome = "done" | "retry" | "failed" | "lost";

export interface TickReport {
  schedules: number;
  timers: number;
  jobs: { id: number; kind: string; outcome: JobOutcome }[];
}

const STALE_LOCK = "10 minutes";

/** A deadline job past its tries runs again this often, so a Plan locks soon after the cause is gone. */
const DEADLINE_RETRY_SECONDS = 300;
/** After this long the night is over and a deadline job stops, without a second alarm. */
const DEADLINE_GIVE_UP = "7 days";

/** How long a job waits after its nth try failed: twice as long each time, an hour at most. */
const waitAfter = (attempts: number) => Math.min(3600, 5 * 2 ** attempts);

/**
 * The worker: recurring schedules, the job_timers sweep and the job queue, all in Postgres.
 * Several workers can run at once: every claim uses FOR UPDATE SKIP LOCKED.
 */
export class Worker {
  private running = false;
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly deps: Deps,
    private readonly handlers: Record<string, JobHandler> = jobHandlers,
    private readonly timerJobs: Record<string, string> = TIMER_JOBS,
  ) {}

  private get id() {
    return this.deps.config.workerId;
  }

  async heartbeat(): Promise<void> {
    await this.deps.db.service(null, (tx) => tx`
      insert into public.worker_heartbeats (worker_id, seen_at) values (${this.id}, now())
      on conflict (worker_id) do update set seen_at = now(), updated_at = now()`);
  }

  /** Recurring work that is due becomes a job. */
  async runSchedules(): Promise<number> {
    return this.deps.db.service(null, async (tx) => {
      const due = await tx<{ name: string; kind: string; payload: Record<string, unknown> }[]>`
        select name, kind, payload from public.job_schedules
         where enabled and next_run_at <= now() for update skip locked`;
      for (const s of due) {
        await enqueue(tx, s.kind, s.payload, { dedupeKey: `schedule:${s.name}`, maxAttempts: 3 });
        await tx`update public.job_schedules set last_run_at = now(), updated_at = now(),
                   next_run_at = case when every is not null then now() + every
                                      else private.next_daily(daily_at, time_zone, now()) end
                 where name = ${s.name}`;
      }
      return due.length;
    });
  }

  /** Due timers become jobs, once: the timer is marked fired in the same transaction. */
  async sweepTimers(limit = 100): Promise<number> {
    const kinds = Object.keys(this.timerJobs);
    return this.deps.db.service(null, async (tx) => {
      const due = await tx<{ id: string; kind: string; targetId: string; expectedVersion: number | null }[]>`
        select id, kind, target_id, expected_version from public.job_timers
         where fired_at is null and due_at <= now() and kind = any(${kinds})
         order by due_at limit ${limit} for update skip locked`;
      for (const t of due) {
        await enqueue(tx, this.timerJobs[t.kind]!, { planId: t.targetId, timerId: t.id, expectedVersion: t.expectedVersion }, { priority: 2 });
        await tx`update public.job_timers set fired_at = now(), result = 'queued', updated_at = now() where id = ${t.id}`;
      }
      return due.length;
    });
  }

  /**
   * Jobs whose worker died: back in the queue, or failed if out of tries (a deadline job, or a person's no, is never out of tries). If a fresh job with the
   * same dedupe key is already waiting, the stale one is closed as superseded instead (the waiting
   * one does the same work), so the unique key can never jam the worker.
   */
  async releaseStale(): Promise<void> {
    const keep = [...DEADLINE_JOBS];
    const off = [...OFF_COMMANDS];
    await this.deps.db.service(null, (tx) => {
      const ends = tx`(j.attempts >= j.max_attempts and j.kind <> all(${keep})
                       and not (j.kind = ${OFF_JOB} and coalesce(j.payload ->> 'name', '') = any(${off})))`;
      return tx`
      update public.jobs j set
        state = case when ${ends} then 'failed'
                     when j.dedupe_key is not null and exists (select 1 from public.jobs t where t.dedupe_key = j.dedupe_key
                                                                and t.state = 'queued' and t.id <> j.id) then 'cancelled'
                     else 'queued' end,
        finished_at = case when ${ends}
                             or (j.dedupe_key is not null and exists (select 1 from public.jobs t where t.dedupe_key = j.dedupe_key
                                                                       and t.state = 'queued' and t.id <> j.id)) then now() end,
        last_error = coalesce(j.last_error, 'worker stopped while running'),
        locked_by = null, locked_at = null, updated_at = now()
       where j.id = any(select id from public.jobs where state = 'running' and locked_at < now() - ${STALE_LOCK}::interval
                         order by id limit 1)`;
    });
  }

  async claim(): Promise<Job | null> {
    const kinds = Object.keys(this.handlers);
    const [j] = await this.deps.db.service(null, (tx) => tx<Job[]>`
      update public.jobs set state = 'running', locked_by = ${this.id}, locked_at = now(), attempts = attempts + 1, updated_at = now()
       where id = (select id from public.jobs where state = 'queued' and run_at <= now() and kind = any(${kinds})
                    order by priority, run_at, id for update skip locked limit 1)
      returning id, kind, payload, attempts, max_attempts`);
    return j ?? null;
  }

  /**
   * Is a job this worker can no longer finish already closed by its own handler (a hand-back), or was
   * it released to someone else because this worker took longer than the stale lock allows?
   */
  private async notMine(job: Job): Promise<"done" | "lost"> {
    const [j] = await this.deps.db.service(null, (tx) => tx<{ state: string }[]>`
      select state from public.jobs where id = ${job.id} and attempts = ${job.attempts}`);
    if (j?.state === "done") return "done";
    this.deps.log.warn("job no longer held by this worker", { jobId: job.id, kind: job.kind, attempt: job.attempts });
    return "lost";
  }

  /**
   * Runs a claimed job, then finishes or requeues it only while it is still this worker's: running, and
   * on the same try (every claim adds one). A job released meanwhile is left for whoever takes it next.
   *
   * A deadline job out of tries is not dropped, or its Plan would stay open for good. It raises one
   * alarm (an error in the log and a row in the audit log), and goes back in the queue. The server's
   * health check counts it as failed until it works, and sends the alert. The same goes for a job that
   * carries out a person's no (`retryOff`).
   */
  async runJob(job: Job): Promise<JobOutcome> {
    const fn = this.handlers[job.kind]!;
    try {
      const result = await fn(this.deps, job);
      const mine = await this.deps.db.service(null, (tx) => tx`
        update public.jobs set state = 'done', result = ${tx.json(result as never)}, finished_at = now(),
          locked_by = null, updated_at = now()
         where id = ${job.id} and state = 'running' and attempts = ${job.attempts} returning id`);
      return mine.length ? "done" : await this.notMine(job);
    } catch (e) {
      const msg = (e instanceof Error ? `${e.name}: ${e.message}` : "unknown error").slice(0, 500);
      const last = job.attempts >= job.maxAttempts;
      if (last && DEADLINE_JOBS.has(job.kind)) return await this.retryDeadline(job, msg);
      if (last && isOff(job)) return await this.retryOff(job, msg);
      const backoffSeconds = waitAfter(job.attempts);
      // A retry gives way to a fresh job with the same key that is already waiting.
      const mine = await this.deps.db.service(null, (tx) => tx`
        update public.jobs j set
          state = case when ${last} then 'failed'
                       when j.dedupe_key is not null and exists (select 1 from public.jobs t where t.dedupe_key = j.dedupe_key
                                                                  and t.state = 'queued' and t.id <> j.id) then 'cancelled'
                       else 'queued' end,
          last_error = ${msg}, locked_by = null, locked_at = null,
          run_at = now() + make_interval(secs => ${backoffSeconds}),
          finished_at = case when ${last} or (j.dedupe_key is not null and exists (select 1 from public.jobs t
                               where t.dedupe_key = j.dedupe_key and t.state = 'queued' and t.id <> j.id)) then now() end,
          updated_at = now()
         where j.id = ${job.id} and j.state = 'running' and j.attempts = ${job.attempts} returning j.id`);
      if (!mine.length) return await this.notMine(job);
      this.deps.log[last ? "error" : "warn"]("job failed", { jobId: job.id, kind: job.kind, attempt: job.attempts, error: msg });
      return last ? "failed" : "retry";
    }
  }

  /** A deadline job out of tries: back in the queue, with one alarm per Plan however long it goes on. */
  private async retryDeadline(job: Job, msg: string): Promise<JobOutcome> {
    const planId = typeof job.payload.planId === "string" ? job.payload.planId : null;
    const r = await this.deps.db.service(null, async (tx) => {
      // Two timers of one Plan can fail together: the lock makes them one alarm.
      await tx`select pg_advisory_xact_lock(hashtextextended(${`deadline_alarm:${planId ?? job.id}`}, 0))`;
      const [mine] = await tx<{ state: string }[]>`
        update public.jobs set
          state = case when created_at < now() - ${DEADLINE_GIVE_UP}::interval then 'cancelled' else 'queued' end,
          finished_at = case when created_at < now() - ${DEADLINE_GIVE_UP}::interval then now() end,
          last_error = ${msg}, locked_by = null, locked_at = null,
          run_at = now() + make_interval(secs => ${DEADLINE_RETRY_SECONDS}), updated_at = now()
         where id = ${job.id} and state = 'running' and attempts = ${job.attempts} returning state`;
      if (!mine) return null;
      const [told] = await tx`
        select 1 from public.jobs
         where kind = any(${[...DEADLINE_JOBS]}) and result ->> 'alarm' = 'true'
           and (id = ${job.id} or (payload ->> 'planId' = ${planId} and state in ('queued', 'running'))) limit 1`;
      const alarm = !told && mine.state === "queued";
      if (alarm) {
        await tx`update public.jobs set result = '{"alarm": true}'::jsonb where id = ${job.id}`;
        await tx`select private.log('plan_deadline_failing', 'plans', ${planId}, ${tx.json({ jobId: job.id, kind: job.kind })})`;
      }
      return { alarm, gaveUp: mine.state === "cancelled" };
    });
    if (!r) return await this.notMine(job);
    this.deps.log[r.alarm ? "error" : "warn"](
      r.alarm ? "a plan's deadline keeps failing; it is tried again until it works" : r.gaveUp ? "gave up on a plan's deadline" : "job failed",
      { jobId: job.id, kind: job.kind, attempt: job.attempts, planId, error: msg },
    );
    return r.gaveUp ? "failed" : "retry";
  }

  /**
   * A person's no that could not be carried out, out of tries: back in the queue with a longer wait, for as
   * long as it takes. One alarm per person while any of theirs is waiting.
   */
  private async retryOff(job: Job, msg: string): Promise<JobOutcome> {
    const userId = String(job.payload.userId ?? "");
    const alarm = await this.deps.db.service(null, async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtextextended(${`off_alarm:${userId || job.id}`}, 0))`;
      const mine = await tx`
        update public.jobs set state = 'queued', last_error = ${msg}, locked_by = null, locked_at = null,
               run_at = now() + make_interval(secs => ${waitAfter(job.attempts)}), updated_at = now()
         where id = ${job.id} and state = 'running' and attempts = ${job.attempts} returning id`;
      if (!mine.length) return null;
      const [told] = await tx`
        select 1 from public.jobs
         where kind = ${OFF_JOB} and payload ->> 'name' = any(${[...OFF_COMMANDS]}) and result ->> 'alarm' = 'true'
           and (id = ${job.id} or (payload ->> 'userId' = ${userId} and state in ('queued', 'running'))) limit 1`;
      if (told) return false;
      await tx`update public.jobs set result = '{"alarm": true}'::jsonb where id = ${job.id}`;
      await tx`select private.log('whatsapp_off_failing', 'users', ${userId || null}, ${tx.json({ jobId: job.id, name: String(job.payload.name) })})`;
      return true;
    });
    if (alarm === null) return await this.notMine(job);
    this.deps.log[alarm ? "error" : "warn"](
      alarm ? "a person's \"WhatsApp off\" keeps failing; it is tried again until it works" : "job failed",
      { jobId: job.id, kind: job.kind, attempt: job.attempts, error: msg },
    );
    return "retry";
  }

  /** One pass: schedules, timers, then up to `maxJobs` jobs. Tests call this directly. */
  async tick(maxJobs = 50): Promise<TickReport> {
    await this.heartbeat();
    for (let i = 0; i < 20; i++) {
      const [n] = await this.deps.db.service(null, (tx) => tx<{ n: number }[]>`
        select count(*)::int as n from public.jobs where state = 'running' and locked_at < now() - ${STALE_LOCK}::interval`);
      if (!n!.n) break;
      await this.releaseStale();
    }
    const schedules = await this.runSchedules();
    const timers = await this.sweepTimers();
    const jobs: TickReport["jobs"] = [];
    for (let i = 0; i < maxJobs; i++) {
      const job = await this.claim();
      if (!job) break;
      jobs.push({ id: job.id, kind: job.kind, outcome: await this.runJob(job) });
    }
    return { schedules, timers, jobs };
  }

  /** Runs until stopped; waits `workerPollMs` between idle passes. */
  start(): void {
    if (this.running) return;
    this.running = true;
    const loop = async () => {
      if (!this.running) return;
      let busy = false;
      try {
        const r = await this.tick();
        busy = r.jobs.length > 0;
      } catch (e) {
        this.deps.log.error("worker tick failed", { error: e instanceof Error ? e.message.slice(0, 300) : "unknown" });
      }
      if (this.running) this.timer = setTimeout(loop, busy ? 0 : this.deps.config.workerPollMs);
    };
    void loop();
  }

  stop(): void {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
  }
}
