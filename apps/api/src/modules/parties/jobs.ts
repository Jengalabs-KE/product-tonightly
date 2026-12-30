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
import { stillHere } from "./read";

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
       and (r.accepted or ${opts.waiting ?? false}) and ${stillHere(tx)}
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
 * that is only a line in their Activity, or that was held while their account waited to be deleted, no longer holds. What was sent stays as it was.
 */
export async function dropOldDecision(tx: Tx, planId: string, userId: string): Promise<void> {
  await tx`update public.notifications
              set state = 'suppressed', suppression_reason = 'stale', channel = null, content = null, last_error = 'a newer decision', updated_at = now()
            where user_id = ${userId} and type in ('party_accepted', 'party_declined') and payload ->> 'planId' = ${planId}
              and (state = 'queued' or (state = 'suppressed' and (channel = 'in_app' or suppression_reason = 'account_inactive')))`;
}

/**
 * Guests who were let in and then told no, where that "Not this time" has reached them in no way: it still waits (quiet
 * hours), is on its way, or was dropped because its moment passed. A line in Activity counts as reached. Only their
 * newest no counts: an older one was replaced by it. Never somebody who can't come, or is across a block with the host.
 */
export async function letInAndNotToldNo(tx: Tx, planId: string): Promise<string[]> {
  const rows = await tx<{ userId: string }[]>`
    select r.user_id from public.party_rsvps r join public.users u on u.id = r.user_id
      join public.plans p on p.id = r.plan_id
      join lateral (select n.state, n.channel, n.payload from public.notifications n
                     where n.user_id = r.user_id and n.type = 'party_declined' and n.payload ->> 'planId' = ${planId}
                     order by n.created_at desc, n.id desc limit 1) no on true
     where r.plan_id = ${planId} and r.answer in ('going', 'maybe') and r.declined and ${stillHere(tx)}
       and not private.is_blocked_between(p.organiser_id, r.user_id)
       and no.payload -> 'wasLetIn' = 'true'::jsonb
       and (no.state in ('queued', 'sending') or (no.state = 'suppressed' and no.channel is null))`;
  return rows.map((r) => r.userId);
}

/**
 * The parties this person answered, locked in one order. Taken before anything else by who keeps an account that
 * waited to be deleted: an answer counted at the same moment either still saw their places, or waits and sees them.
 */
export async function lockAnsweredParties(tx: Tx, userId: string): Promise<void> {
  await tx`select p.id from public.plans p
            where p.kind = 'party' and exists (select 1 from public.party_rsvps r where r.plan_id = p.id and r.user_id = ${userId})
            order by p.id for update of p`;
}

/**
 * What happened at their parties and was held because the account waited to be deleted, or was paused by staff (a no,
 * fewer plus-ones, a call-off), goes out after all, as if made now. The sender drops what no longer holds. `since`: only
 * what was held from then on, whenever the host did it; a minute earlier counts too, as the sender has its own clock.
 * When the party has ended, only a no or a call-off still goes: the rest would call them to a party that is over.
 */
export async function sendHeldPartyNews(tx: Tx, userId: string, since: Date | null = null): Promise<void> {
  // The sender decides for one person at a time behind this lock: news it is holding this very second is held by now,
  // or it waits here and then sees the account as it is.
  await tx`select pg_advisory_xact_lock(hashtextextended(${`notify:${userId}`}, 0))`;
  await tx`update public.notifications n
              set state = 'queued', suppression_reason = null, last_error = null, deliver_after = null, created_at = now(), updated_at = now()
            where n.user_id = ${userId} and n.state = 'suppressed' and n.suppression_reason = 'account_inactive'
              and (${since}::timestamptz is null or n.updated_at >= ${since}::timestamptz - interval '1 minute')
              and (n.type in ('party_declined', 'party_cancelled')
                or (n.type in ('party_accepted', 'party_updated', 'party_message')
                    and exists (select 1 from public.plans p where p.id::text = n.payload ->> 'planId' and upper(p.proposed_window) > now())))`;
}

/**
 * Was this guest never told that they can bring fewer? That notice is dropped when it comes up after a no. Only the
 * newest one counts: said, or still on its way, is enough.
 */
export async function fewerNotTold(tx: Tx, planId: string, userId: string): Promise<boolean> {
  const [n] = await tx<{ dropped: boolean }[]>`
    select state = 'suppressed' and suppression_reason = 'stale' and channel is null as dropped from public.notifications
     where user_id = ${userId} and type = 'party_updated' and payload ->> 'planId' = ${planId} and payload -> 'what' ? 'plus_ones'
     order by created_at desc, id desc limit 1`;
  return n?.dropped === true;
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
