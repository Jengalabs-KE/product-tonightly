import type { NotifyDb } from "./db";
import {
  produceNewNearYou,
  produceOpeningSoon,
  produceReminders,
  produceReviewNudges,
  type IdeasSource,
} from "./producers";
import { produceSavedPlaceAlerts, produceThursdayNudge } from "./producers/index";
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
  /** False: no party reminders (the API's PARTIES setting). */
  parties?: boolean;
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
    "notify.reminders": async () => ({ queued: await produce((tx, cfg) => produceReminders(tx, { now: now(), cfg, parties: o.parties }))() }),
    /** 10:00: "How was it?" the morning after. */
    "notify.review_nudges": async () => ({ queued: await produce((tx, cfg) => produceReviewNudges(tx, { now: now(), cfg }))() }),
    /** 11:00: favourite-place events, opening tomorrow, new near you. */
    "notify.alerts": async () =>
      produce(async (tx, cfg) => {
        const env = { now: now(), cfg };
        // Saved-place alerts (events and offers, one per person per place per day) replace the old per-event producer.
        const saved = await produceSavedPlaceAlerts(tx, env);
        return {
          saved_place: saved.queued,
          opening_soon: await produceOpeningSoon(tx, env),
          new_near_you: await produceNewNearYou(tx, env),
        };
      })(),
    /** 16:00 daily; does something only on Thursdays. */
    "notify.thursday_ideas": async () => {
      // Organisers of active Crews with no weekend plan only (the old every-member producer is not run).
      const r = await produce((tx, cfg) => produceThursdayNudge(tx, { now: now(), cfg, ideas: o.ideas }))();
      return { queued: r.queued };
    },
  };
}

export const NOTIFY_JOB_KINDS = ["notify.drain", "notify.receipts", "notify.reminders", "notify.review_nudges", "notify.alerts", "notify.thursday_ideas"] as const;
