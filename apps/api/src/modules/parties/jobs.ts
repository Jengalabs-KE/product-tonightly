/**
 * Party reminders: the day before and 3 hours before, to the host and every accepted guest who is
 * going or maybe (docs/product/09 "RSVP without the app"). Each reminder is a job queued for its
 * time; it carries the Plan's state_version, so a reminder for an old time does nothing.
 * The notifications rows are sent by the notification service (B24) under its consent, quiet-hour
 * and weekly limits; the payload holds IDs only.
 */
import type { Deps } from "../../deps";
import type { Tx } from "../../lib/db";
import type { JobHandler } from "../../worker/handlers";
import { enqueue } from "../../worker/queue";
import { partiesAreOn } from "./off";

export const REMINDERS = [
  { which: "day_before", hoursBefore: 24 },
  { which: "three_hours", hoursBefore: 3 },
] as const;

/** Queues the two reminders for the party's current start and version (past times are skipped). */
export async function scheduleReminders(tx: Tx, planId: string): Promise<number> {
  const [p] = await tx<{ start: Date; version: number; now: Date }[]>`
    select lower(proposed_window) as start, state_version as version, now() as now from public.plans
     where id = ${planId} and kind = 'party' and status = 'gathering'`;
  if (!p) return 0;
  let n = 0;
  for (const r of REMINDERS) {
    const at = new Date(p.start.getTime() - r.hoursBefore * 3600_000);
    if (at.getTime() <= p.now.getTime()) continue;
    const id = await enqueue(tx, "party.reminder", { planId, which: r.which, expectedVersion: p.version },
      { runAt: at, dedupeKey: `party.reminder:${planId}:${r.which}:${p.version}`, maxAttempts: 3 });
    if (id) n++;
  }
  return n;
}

/**
 * People who hear about the party: the host and co-hosts, and accepted guests going or maybe (never anyone the host
 * shares a block with). `from`: the co-host whose words these are; nobody who shares a block with them hears either.
 */
export async function partyAudience(tx: Tx, planId: string, opts: { hosts: boolean; waiting?: boolean; from?: string }): Promise<string[]> {
  const rows = await tx<{ userId: string }[]>`
    select r.user_id from public.party_rsvps r join public.users u on u.id = r.user_id
      join public.plans p on p.id = r.plan_id
     where r.plan_id = ${planId} and r.answer in ('going', 'maybe') and not r.declined
       and (r.accepted or ${opts.waiting ?? false}) and u.deleted_at is null
       and not private.is_blocked_between(p.organiser_id, r.user_id)
       and (${opts.from ?? null}::uuid is null or not private.is_blocked_between(${opts.from ?? null}::uuid, r.user_id))
    union
    select m.user_id from public.plan_members m
     where ${opts.hosts} and m.plan_id = ${planId} and m.role in ('organiser', 'cohost')`;
  return rows.map((r) => r.userId);
}

export async function notifyAll(tx: Tx, userIds: string[], type: string, payload: Record<string, unknown>): Promise<void> {
  if (!userIds.length) return;
  await tx`insert into public.notifications (user_id, type, payload)
           select u, ${type}, ${tx.json(payload as never)} from unnest(${userIds}::uuid[]) as u`;
}

/**
 * A new decision about a guest: an earlier "You're in" or "Not this time" for this party that has not gone out yet,
 * or that is only a line in their Activity, no longer holds. What was sent stays as it was.
 */
export async function dropOldDecision(tx: Tx, planId: string, userId: string): Promise<void> {
  await tx`update public.notifications
              set state = 'suppressed', suppression_reason = 'stale', channel = null, content = null, last_error = 'a newer decision', updated_at = now()
            where user_id = ${userId} and type in ('party_accepted', 'party_declined') and payload ->> 'planId' = ${planId}
              and (state = 'queued' or (state = 'suppressed' and channel = 'in_app'))`;
}

export const partyJobHandlers: Record<string, JobHandler> = {
  "party.reminder": (deps: Deps, job) =>
    // PARTIES off: a reminder would lead to a page that is not there.
    !partiesAreOn(deps) ? Promise.resolve({ skipped: true }) : deps.db.service(null, async (tx) => {
      const planId = String(job.payload.planId ?? "");
      const which = String(job.payload.which ?? "");
      const [p] = await tx<{ status: string; version: number }[]>`
        select status, state_version as version from public.plans where id = ${planId} and kind = 'party' for update`;
      if (!p || p.status !== "gathering" || p.version !== job.payload.expectedVersion) return { skipped: true };
      const to = await partyAudience(tx, planId, { hosts: true });
      await notifyAll(tx, to, "party_reminder", { planId, which });
      return { sent: to.length };
    }),
};
