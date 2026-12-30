import type { Deps } from "../deps";
import { SETTLE_BLOCK_JOB, settleBlockAgain } from "../modules/blocks/routes";
import { endOpenDoorSessions } from "../modules/auth/testers";
import { agentJobHandlers } from "../modules/bookings/agent/jobs";
import { partyJobHandlers } from "../modules/parties/jobs";
import { trendingJobHandlers } from "../modules/places/trending";
import { evaluatePlan, nudgePlan } from "../modules/plans/lock";
import { handOverGoneOrganisers, ORGANISER_GONE_JOB } from "../modules/plans/organiser-gone";
import { weeklyPrompt } from "../modules/plans/repeat";
import { openStillComing } from "../modules/plans/night";
import { lapseAsks } from "../modules/plans/repick";
import { settleSeats } from "../modules/plans/seats";
import { expirePlan, rsvpPrompt, walkInOffer, selfCheck } from "../modules/plans/timers";
import { submissionJobHandlers } from "../modules/submissions/jobs";
import { moveKeptPhotos } from "../modules/takes/kept-photos";
import { runTakesNightly } from "../modules/takes/trust-sweep";
import { anyoneOnWhatsapp } from "../modules/whatsapp/enqueue";
import type { Job } from "./queue";
import { enqueue } from "./queue";

export type JobHandler = (deps: Deps, job: Job) => Promise<Record<string, unknown>>;

/** The job kind that rebuilds queued search documents; the public.job_schedules row names the same kind. */
export const REFRESH_DIRTY_JOB = "ranking.refresh_dirty";

/**
 * Which bucket a queued file lives in, by the table that named it. Buckets are created with the
 * Storage set-up (not yet: open item in STATUS.md); until then deletions report "not_found".
 */
export const BUCKET_BY_TABLE: Record<string, string> = {
  users: "avatars",
  take_media: "takes",
  take_drafts: "voice-notes",
  place_photos: "place-photos",
  event_submissions: "posters",
  plan_album_photos: "plan-albums", // pt41: the shared album on a happened Plan
};

const str = (v: unknown): string => {
  if (typeof v !== "string") throw new Error("payload field missing");
  return v;
};
const num = (v: unknown): number | null => (typeof v === "number" ? v : null);

/**
 * The jobs that decide an open Plan when its time is up. Nothing else ever would, so the worker never
 * drops one after its tries: it raises one alarm and keeps trying (worker.ts, `runJob`).
 */
export const DEADLINE_JOBS: ReadonlySet<string> = new Set(["plan.deadline", "plan.lock_confirm"]);

/**
 * The commands to the WhatsApp gateway that carry out a no: off in the app or on a venue's page, and an account that
 * is gone. The worker never drops one either: it is tried until it works, with longer waits and one alarm
 * (worker.ts, `retryOff`).
 */
export const OFF_JOB = "whatsapp.command";
export const OFF_COMMANDS: readonly string[] = ["contact_off", "marketing_off", "venue_optin", "forget", "forget_hash", "forget_number"];
/** The other way a no comes in: a message on WhatsApp that asks to stop. The webhook marks its job (`stop`). */
export const STOP_JOB = "whatsapp.inbound";
export const isOff = (job: Pick<Job, "kind" | "payload">): boolean =>
  (job.kind === OFF_JOB && OFF_COMMANDS.includes(String(job.payload.name))) || (job.kind === STOP_JOB && typeof job.payload.stop === "string");

/**
 * A Plan's time is up. The timer's version is not compared: "Most people", the "then:" line and a seat
 * taken all raise the Plan's version and leave its deadline alone, and nothing else would ever decide it.
 * The rules read the deadline the Plan has now, so one that was moved ahead stays open.
 */
const deadline: JobHandler = (deps, job) => deps.db.service(null, (tx) => evaluatePlan(tx, str(job.payload.planId), { trigger: "deadline" }));

export const jobHandlers: Record<string, JobHandler> = {
  /** A Plan's deadline timer fired: lock, extend once, or lock asking the organiser to confirm. */
  "plan.deadline": (deps, job) => deadline(deps, job),

  /** K2 of a group-loop Plan: lock on the leader (default_pick when only the organiser replied). */
  "plan.lock_confirm": (deps, job) => deadline(deps, job),

  /** K4 of a shape D plan: prompt the organiser for the final number. No state change. */
  "plan.rsvp_by": (deps, job) => deps.db.service(null, (tx) => rsvpPrompt(tx, str(job.payload.planId))),

  /** K13: walk-in places, 2 hours before the table, from `locked` or `booking`. */
  "plan.walkin_offer": (deps, job) => deps.db.service(null, (tx) => walkInOffer(tx, str(job.payload.planId))),
  /** K12: "Did they say yes?" The timer targets a booking, so `planId` here is the booking id. */
  "booking.selfcheck": (deps, job) =>
    deps.db.service(null, (tx) => selfCheck(tx, str(job.payload.planId), str(job.payload.timerId), num(job.payload.expectedVersion))),

  /** K22: 48 hours after the table, a plan nobody closed expires (T17). */
  "plan.expire": (deps, job) => deps.db.service(null, (tx) => expirePlan(tx, str(job.payload.planId))),

  /** K17: a re-pick ask nobody answered lapses (30 minutes, or K16 if sooner); the decision stays. */
  "plan.repick_ask_lapse": (deps, job) => deps.db.service(null, (tx) => lapseAsks(tx, str(job.payload.planId))),

  /** ps34 T35: "Still coming?" about 2.5 hours before the table, to the people Going, once. */
  "plan.still_coming": (deps, job) => deps.db.service(null, (tx) => openStillComing(tx, str(job.payload.planId))),

  /** 50% and 85% of the way to the deadline (a group-loop Plan: half-time and 1 hour before, ps34 T34). */
  "plan.nudge": (deps, job) => deps.db.service(null, (tx) => nudgePlan(tx, str(job.payload.planId), num(job.payload.expectedVersion))),

  /** After a vote or a "can't make it": lock if everyone in has voted on every pitch. */
  "plan.check_lock": (deps, job) => deps.db.service(null, (tx) => evaluatePlan(tx, str(job.payload.planId), { trigger: "vote" })),

  /**
   * K23: 18:00 the day before a Crew's usual day. The timer's target is the Crew (the sweep names it
   * `planId` in the payload), and the version it carries is the usual day it was set for.
   */
  "crew.weekly_prompt": (deps, job) =>
    deps.db.service(null, (tx) => weeklyPrompt(tx, str(job.payload.planId), num(job.payload.expectedVersion))),

  /** An organiser asked for their account to be deleted: the next organiser takes over now. */
  [ORGANISER_GONE_JOB]: async (deps) => {
    const report = await handOverGoneOrganisers(deps);
    if (report.failed > 0) throw new Error(`${report.failed} plans were not handed over`); // tried again
    return { ...report };
  },

  /** Nightly: every retention rule in plan/02, account deletions that are due, then the file queue. */
  "system.retention_sweep": async (deps) => {
    // Before the accounts go: afterwards nothing says who the organiser was.
    const handOver = await handOverGoneOrganisers(deps);
    const report = await deps.db.service(null, async (tx) => {
      // Afterwards nothing says whose the number was. No job when nobody at all is on WhatsApp.
      await tx`
        insert into public.jobs (kind, payload, priority, max_attempts)
        select ${OFF_JOB}, jsonb_build_object('name', 'forget_number', 'contactHash', u.phone_hash, 'at', now()), 4, 6 from public.users u
         where u.deleted_at <= now() and u.phone_hash is not null
           and ${anyoneOnWhatsapp(tx)}
           and not exists (select 1 from public.jobs j where j.kind = ${OFF_JOB} and j.state = 'queued'
                              and j.payload ->> 'name' = 'forget_number' and j.payload ->> 'contactHash' = u.phone_hash
                              -- One from an earlier account on the number ends with what was written since. This account needs its own.
                              and (j.payload ->> 'at')::timestamptz >= u.deleted_at)`;
      const going = await tx<{ phoneHash: string }[]>`
        select c.phone_hash from public.whatsapp_contacts c join public.users u on u.id = c.user_id where u.deleted_at <= now()`;
      const [r] = await tx<{ report: unknown }[]>`select private.retention_sweep() as report`;
      // The numbers that went in this run: with their account, or silent for 12 months. The proof of consent says which.
      await tx`
        update public.jobs set payload = payload || jsonb_build_object('why', case when payload ->> 'phoneHash' = any(${going.map((g) => g.phoneHash)}::text[]) then 'account' else 'silent' end)
         where kind = ${OFF_JOB} and state = 'queued' and payload ->> 'name' = 'forget_hash' and created_at = now() and not payload ? 'why'`;
      // pf37a: Take photos uploaded but on no Take after two days (the composer uploads as you pick).
      const [u] = await tx<{ n: number }[]>`select private.queue_unposted_uploads(null, interval '2 days')::int as n`;
      await enqueue(tx, "system.storage_deletions", {}, { dedupeKey: "system.storage_deletions" });
      return { report: r!.report, unpostedUploads: u!.n };
    });
    // A Plan that could not be handed over before its organiser's account went is tried once more.
    const late = await handOverGoneOrganisers(deps);
    return { ...report, handOver: { handedOver: handOver.handedOver + late.handedOver, calledOff: handOver.calledOff + late.calledOff, failed: late.failed } };
  },

  /** Daily: promises we must keep (deletions, data requests, takedowns). Should be empty. */
  "system.overdue_promises": async (deps) => {
    const rows = await deps.db.service(null, async (tx) => {
      const late = await tx<{ kind: string; ref: string }[]>`select kind, ref from private.overdue_promises()`;
      if (late.length) {
        await tx`select private.log('overdue_promises', null, null, ${tx.json({ count: late.length, kinds: [...new Set(late.map((l) => l.kind))] })})`;
      }
      return late;
    });
    if (rows.length) deps.log.warn("overdue promises", { count: rows.length, kinds: [...new Set(rows.map((r) => r.kind))] });
    return { overdue: rows.length };
  },

  /** Deletes queued files from Storage, then records the outcome. Photos on kept Takes move first: their old files are in the queue. */
  "system.storage_deletions": async (deps) => {
    const kept = await moveKeptPhotos(deps);
    const due = await deps.db.service(null, (tx) => tx<{ id: number; path: string; isFolder: boolean; fromTable: string }[]>`
      select d.id, d.path, d.is_folder, s.from_table
        from private.storage_deletions_due(200) d join public.storage_deletions s on s.id = d.id`);
    let deleted = 0;
    let missing = 0;
    for (const d of due) {
      const bucket = BUCKET_BY_TABLE[d.fromTable];
      const ok = bucket ? await deps.storage.remove(bucket, d.path, d.isFolder) : false;
      // A file Storage refuses stays queued for the next run; an unknown bucket has nothing to delete.
      if (!ok && bucket) continue;
      const outcome = ok ? "deleted" : "not_found";
      if (ok) deleted++;
      else missing++;
      await deps.db.service(null, (tx) => tx`
        update public.storage_deletions set done_at = now(), outcome = ${outcome}, updated_at = now() where id = ${d.id} and done_at is null`);
    }
    return { due: due.length, deleted, notFound: missing, ...kept };
  },

  /** Hourly: old sign-in codes (24 h), ended sessions (30 days), old rate-limit windows (2 days), tester codes (30 days after they stop).
   * With tester codes on, also sign-ins no code opened, and push to testers whose code has ended. */
  "system.auth_cleanup": async (deps) => {
    await endOpenDoorSessions(deps);
    return deps.db.service(null, async (tx) => {
      const codes = await tx`delete from public.auth_codes where created_at < now() - interval '24 hours' returning id`;
      const sessions = await tx`delete from public.api_sessions
        where (revoked_at is not null and revoked_at < now() - interval '30 days') or expires_at < now() - interval '30 days' returning id`;
      const windows = await tx`delete from public.rate_limits where window_start < now() - interval '2 days' returning bucket`;
      const testers = await tx`delete from public.tester_codes
        where cancelled_at < now() - interval '30 days' or ends_at < now() - interval '30 days' returning id`;
      return { codes: codes.length, sessions: sessions.length, rateWindows: windows.length, testerCodes: testers.length };
    });
  },

  /** Daily: finished jobs (7 days), failed jobs (30 days), old heartbeats. */
  "system.queue_cleanup": async (deps) =>
    deps.db.service(null, async (tx) => {
      const done = await tx`delete from public.jobs where (state in ('done', 'cancelled') and finished_at < now() - interval '7 days')
                              or (state = 'failed' and finished_at < now() - interval '30 days') returning id`;
      const beats = await tx`delete from public.worker_heartbeats where seen_at < now() - interval '7 days' returning worker_id`;
      return { jobs: done.length, heartbeats: beats.length };
    }),
  /**
   * Every minute (schedule row `ranking_refresh_dirty`): search documents queued in ranking.dirty are rebuilt
   * from the listing tables. Bulk writes and the removal of a takedown queue them there, so without this run
   * a removed venue's outside facts (hours, organiser) would stay in its search document.
   */
  [REFRESH_DIRTY_JOB]: async (deps) =>
    deps.db.service(null, async (tx) => {
      const [r] = await tx<{ n: number }[]>`select ranking.refresh_dirty() as n`;
      return { refreshed: r!.n };
    }),
  // B31: party reminders, submission drafts and unsent posters.
  /** T36: a seat came free or an offered seat ran out: offer the free seats to the next in line. */
  /** A block looks again for what crossed it in the same second (blocks/routes.ts). */
  [SETTLE_BLOCK_JOB]: (deps, job) => deps.db.service(null, (tx) => settleBlockAgain(tx, str(job.payload.blockerId), str(job.payload.blockedId))),

  "plan.seats": (deps, job) => deps.db.service(null, (tx) => settleSeats(tx, str(job.payload.planId))),

  ...partyJobHandlers,
  ...agentJobHandlers, // pb5 the booking agent on demo venues
  ...submissionJobHandlers,
  /** Every night (schedule row `takes_nightly`): trust and weights, then the Takes retention rules (visit checks 7 days, U24). */
  "takes.nightly": (deps) => runTakesNightly(deps),
  // Trending now: the hourly run (schedule row `trending_hourly`, kind ranking.trending_hourly).
  ...trendingJobHandlers,
};

/**
 * job_timers kinds this worker fires, and the job each becomes. B29's booking machine timers run as `booking_agent` (pb5, demo venues).
 * `booking_selfcheck` is the self route's "Did they say yes?" (K12); its target is the booking, so
 * the job's `planId` is a booking id.
 */
export const TIMER_JOBS: Record<string, string> = {
  plan_deadline: "plan.deadline",
  plan_nudge: "plan.nudge",
  plan_lock_confirm: "plan.lock_confirm",
  plan_rsvp_by: "plan.rsvp_by",
  walkin_offer: "plan.walkin_offer",
  plan_expire: "plan.expire",
  weekly_prompt: "crew.weekly_prompt",
  // One per re-pick ask, on the plan (not in LOOP_TIMER_KINDS: a reschedule of the loop must keep it).
  repick_ask_lapse: "plan.repick_ask_lapse",
  // ps34 T35: "Still coming?" on a decided plan (the night timers).
  reminder: "plan.still_coming",
  booking_selfcheck: "booking.selfcheck",
  // pb5: the booking machine's timers and the demo venues' statuses and replies.
  booking_agent: "booking.agent_timer",
  demo_venue_delivery: "booking.demo_delivery",
};
