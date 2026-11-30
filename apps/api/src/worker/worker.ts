import type { Deps } from "../deps";
import { jobHandlers, TIMER_JOBS, type JobHandler } from "./handlers";
import { enqueue, type Job } from "./queue";

export interface TickReport {
  schedules: number;
  timers: number;
  jobs: { id: number; kind: string; outcome: "done" | "retry" | "failed" }[];
}

const STALE_LOCK = "10 minutes";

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
   * Jobs whose worker died: back in the queue, or failed if out of tries. If a fresh job with the
   * same dedupe key is already waiting, the stale one is closed as superseded instead (the waiting
   * one does the same work), so the unique key can never jam the worker.
   */
  async releaseStale(): Promise<void> {
    await this.deps.db.service(null, (tx) => tx`
      update public.jobs j set
        state = case when j.attempts >= j.max_attempts then 'failed'
                     when j.dedupe_key is not null and exists (select 1 from public.jobs t where t.dedupe_key = j.dedupe_key
                                                                and t.state = 'queued' and t.id <> j.id) then 'cancelled'
                     else 'queued' end,
        finished_at = case when j.attempts >= j.max_attempts
                             or (j.dedupe_key is not null and exists (select 1 from public.jobs t where t.dedupe_key = j.dedupe_key
                                                                       and t.state = 'queued' and t.id <> j.id)) then now() end,
        last_error = coalesce(j.last_error, 'worker stopped while running'),
        locked_by = null, locked_at = null, updated_at = now()
       where j.id = any(select id from public.jobs where state = 'running' and locked_at < now() - ${STALE_LOCK}::interval
                         order by id limit 1)`);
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

  async runJob(job: Job): Promise<"done" | "retry" | "failed"> {
    const fn = this.handlers[job.kind]!;
    try {
      const result = await fn(this.deps, job);
      await this.deps.db.service(null, (tx) => tx`
        update public.jobs set state = 'done', result = ${tx.json(result as never)}, finished_at = now(),
          locked_by = null, updated_at = now() where id = ${job.id}`);
      return "done";
    } catch (e) {
      const msg = (e instanceof Error ? `${e.name}: ${e.message}` : "unknown error").slice(0, 500);
      const last = job.attempts >= job.maxAttempts;
      const backoffSeconds = Math.min(3600, 5 * 2 ** job.attempts);
      // A retry gives way to a fresh job with the same key that is already waiting.
      await this.deps.db.service(null, (tx) => tx`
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
         where j.id = ${job.id}`);
      this.deps.log[last ? "error" : "warn"]("job failed", { jobId: job.id, kind: job.kind, attempt: job.attempts, error: msg });
      return last ? "failed" : "retry";
    }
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
