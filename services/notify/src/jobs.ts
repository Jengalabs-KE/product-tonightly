import type { NotifyDb } from "./db";
import {
  produceAlerts,
  produceReminders,
  produceReviewNudges,
  produceThursdayIdeas,
  type IdeasSource,
} from "./producers";
import type { Notifier } from "./service";

/**
 * Worker jobs for apps/api's queue (src/worker). The B24 migration adds a `job_schedules` row for
 * each, and a trigger enqueues `notify.drain` whenever a notification is queued. apps/api mounts
 * them with one line (B09 request in STATUS.md):
 *
 *   const notify = createNotifyJobs({ db: deps.db, notifier });
 *   export const jobHandlers = { ...existing, ...notify };
 *
 * The first argument (B09's deps) is not used, so the handlers fit B09's JobHandler type as they are.
 */
export interface NotifyJobsOptions {
  db: NotifyDb;
  notifier: Notifier;
  clock?: () => Date;
  ideas?: IdeasSource;
}

export type NotifyJob = (_deps: unknown, job?: { payload?: Record<string, unknown> }) => Promise<Record<string, unknown>>;

export function createNotifyJobs(o: NotifyJobsOptions): Record<string, NotifyJob> {
  const now = () => (o.clock ? o.clock() : new Date());
  const produce = <T>(fn: (tx: Parameters<Parameters<NotifyDb["service"]>[1]>[0], cfg: Awaited<ReturnType<Notifier["config"]>>) => Promise<T>) =>
    async () => {
      const cfg = await o.notifier.config();
      return o.db.service(null, (tx) => fn(tx, cfg));
    };
  return {
    /** Every minute, and at once whenever something is queued. */
    "notify.drain": async () => {
      const r = await o.notifier.drain(200);
      const by: Record<string, number> = {};
      for (const x of r.outcomes) by[x.result] = (by[x.result] ?? 0) + 1;
      return { processed: r.processed, ...by };
    },
    /** Every 15 minutes: Expo receipts; removes devices the push service no longer knows. */
    "notify.receipts": async () => o.notifier.receipts(),
    /** Every 5 minutes: the day-before, 2-hours-before and leave-now reminders. */
    "notify.reminders": async () => ({ queued: await produce((tx, cfg) => produceReminders(tx, { now: now(), cfg }))() }),
    /** 10:00: "How was it?" the morning after. */
    "notify.review_nudges": async () => ({ queued: await produce((tx, cfg) => produceReviewNudges(tx, { now: now(), cfg }))() }),
    /** 11:00: favourite-place events, opening tomorrow, new near you. */
    "notify.alerts": async () => produce((tx, cfg) => produceAlerts(tx, { now: now(), cfg }))(),
    /** 16:00 daily; does something only on Thursdays. */
    "notify.thursday_ideas": async () => ({ queued: await produce((tx, cfg) => produceThursdayIdeas(tx, { now: now(), cfg, ideas: o.ideas }))() }),
  };
}

export const NOTIFY_JOB_KINDS = ["notify.drain", "notify.receipts", "notify.reminders", "notify.review_nudges", "notify.alerts", "notify.thursday_ideas"] as const;
