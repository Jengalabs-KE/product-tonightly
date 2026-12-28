/**
 * The group flow's messages (ps34, plan/19 3b.3), on engine v2's `night.ts` rules:
 *
 * - T34: reminders to people who have not answered, at half-time and 1 hour before the cutoff, each
 *   once (timer kind `plan_nudge`); the organiser's "Nudge N people", each person at most once an hour.
 * - T35: "Still coming? Yes / No / Late". It has no push of its own (DECISIONS #49): it rides on the
 *   one plan reminder each friend gets (services/notify `plan_reminder`, the day before for a plan made
 *   ahead, "leave now" for a same-day one). About 2.5 hours before the table (timer kind `reminder`) the
 *   question opens in the app for everyone, with no message; a member whose reminder has gone out can
 *   answer before that. Light guests answer from their plan link. A "No" makes the person Can't, the
 *   head count drops, and the organiser and co-organiser are offered "Resize the booking?".
 * - T37: the organiser's pinned note, and a change of place or booking, reach the people Going and Maybe.
 *
 * Reminders and alerts go to members (push). Light guests are reached by lines the organiser posts
 * until the live WhatsApp number exists (plan/12 1.7), so they are left out here.
 * Every function runs with the service key.
 */
import { v2 } from "@tonightly/huddle-engine";
import type { Tx } from "../../lib/db";
import { ApiError, bad } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { queueNotification } from "../whatsapp/notify-lib";
import { isLoop, lockPlanRow, organiserOnly, type PlanRow } from "./engine";
import { isIDecide, noVoteHere, requireToldTime } from "./i-decide-state";
import { loadLoop, requireHost, type Loop } from "./loop";
import { requireMember, requireOrganiser } from "./read";
import { blockedBetween, blockedWith } from "../blocks/between";
import { joinLine, leaveLine, settleSeats, takeSeatOr } from "./seats";
import { clearSlotAnswers } from "./slots";
import { reopenedAtOf } from "./timers";

const LIVE = ["locked", "booking", "booked"];
/** Booking states that hold a table or a request for one (the party size the venue has). */
const ASKED = ["sending", "sent", "delivered", "read", "waiting", "followed_up", "clarifying", "needs_info", "counter_offered",
  "deposit_info", "human_review", "confirmed", "handed_off", "held"];

async function notify(tx: Tx, userIds: string[], type: string, payload: Record<string, unknown>): Promise<void> {
  for (const id of userIds) {
    await tx`insert into public.notifications (user_id, type, payload) values (${id}, ${type}, ${tx.json(payload as never)})`;
  }
}

function members(loop: Loop): Set<string> {
  return new Set(loop.input.people.filter((p) => p.kind === "member").map((p) => p.id));
}

// ---------------------------------------------------------------------------
// T34: reminders and "Nudge N people"
// ---------------------------------------------------------------------------

/** The reminders count from the share, the end of "join and pitch", or the last re-open: the latest of them. */
function remindFrom(loop: Loop): number {
  return Math.max(loop.plan.sharedAt ?? loop.plan.createdAt, loop.pitchUntil ?? 0, reopenedAtOf(loop.row));
}

/** When the reminder timers go for this open plan (between the share and the cutoff). */
export function reminderDueTimes(loop: Loop): number[] {
  const cutoff = v2.cutoffOf(loop.plan);
  if (cutoff === undefined || loop.plan.state !== "open") return [];
  const from = remindFrom(loop);
  return v2.reminderTimes(from, cutoff).map((r) => r.at);
}

/**
 * With no place yet a reminder asks for one, so it goes only to people who may add it. Older-flow
 * plans read `simple` (the column's default) and let everyone add one.
 */
function canAct(loop: Loop, id: string): boolean {
  if (loop.input.options.length > 0 || !isLoop(loop.row) || !organiserOnly(loop.row)) return true;
  return id === loop.row.organiserId || id === loop.row.coOrganiserId;
}

/** The `plan_nudge` timer of a group-loop plan: the reminders now due, each to a person once. */
export async function remindLoop(tx: Tx, planId: string): Promise<{ reminded: number; slots: string[] } | { skipped: string }> {
  const loop = await loadLoop(tx, planId, { forUpdate: true });
  if (loop.plan.state !== "open") return { skipped: "closed" };
  const cutoff = v2.cutoffOf(loop.plan);
  if (cutoff === undefined) return { skipped: "no_cutoff" };
  const from = remindFrom(loop);
  const due = v2.remindersDue(from, cutoff, loop.state.now);
  const sentRows = await tx<{ userId: string; slot: string }[]>`
    select user_id, slot from public.plan_reminders_sent where plan_id = ${planId} and slot <> 'manual'`;
  const sent = new Set(sentRows.map((r) => `${r.userId}|${r.slot}`));
  const mem = members(loop);
  let reminded = 0;
  // `plan_nudge` is the open plan's message (`plan_reminder` is dropped as stale before the lock).
  const missing = loop.input.options.length > 0 ? ["vote"] : ["pitch"];
  for (const slot of due) {
    const who = v2.whoToRemind(loop.input, slot, sent).filter((id) => mem.has(id));
    for (const id of who) {
      const [row] = await tx<{ id: string }[]>`
        insert into public.plan_reminders_sent (plan_id, user_id, slot) values (${planId}, ${id}, ${slot})
        on conflict (plan_id, user_id, slot) where slot <> 'manual' do nothing returning id`;
      if (!row) continue;
      sent.add(`${id}|${slot}`);
      // The slot is spent even when nothing is sent, so a later run never sends two at once.
      if (!canAct(loop, id)) continue;
      await notify(tx, [id], "plan_nudge", { planId, slot, missing, closesAt: new Date(cutoff).toISOString() });
      reminded++;
    }
  }
  return { reminded, slots: due };
}

/** "Nudge N people" (T34): the organiser or co-organiser reminds the silent ones now. */
async function nudgeNow(tx: Tx, planId: string, by: string): Promise<{ nudged: number }> {
  await requireMember(tx, planId, by);
  const loop = await loadLoop(tx, planId, { forUpdate: true });
  requireHost(loop, by);
  if (loop.plan.state !== "open") throw new ApiError(409, "plan_closed", "The vote is over. Nobody needs a nudge.");
  // The nudge asks for a vote, and an "I decide" plan has none.
  noVoteHere(loop.row);
  const rows = await tx<{ userId: string; at: Date }[]>`
    select user_id, max(sent_at) as at from public.plan_reminders_sent where plan_id = ${planId} and slot = 'manual' group by user_id`;
  const last = new Map(rows.map((r) => [r.userId, r.at.getTime()]));
  const mem = members(loop);
  // The older flow saves every vote as kind `vote` on a plan whose mode reads `simple` (the column's
  // default), where the engine looks for a `pick` only: there, any vote on a live place is an answer.
  const answered = new Set(isLoop(loop.row) ? [] : loop.input.votes.map((v) => v.personId));
  // The app's own reminders still reach them; this one is one person asking another.
  const across = await blockedWith(tx, by, [...mem]);
  const who = v2.nudgeTargets(loop.input, last).filter((id) => mem.has(id) && id !== by && !answered.has(id) && !across.has(id) && canAct(loop, id));
  for (const id of who) {
    await tx`insert into public.plan_reminders_sent (plan_id, user_id, slot) values (${planId}, ${id}, 'manual')`;
  }
  await notify(tx, who, "plan_nudge", { planId, by: "organiser", missing: loop.input.options.length > 0 ? ["vote"] : ["pitch"] });
  return { nudged: who.length };
}

/** How many people the organiser's "Nudge N people" would reach now (organiser view only). */
export async function nudgeCount(tx: Tx, loop: Loop, by: string): Promise<number> {
  if (loop.plan.state !== "open" || isIDecide(loop.row)) return 0;
  const rows = await tx<{ userId: string; at: Date }[]>`
    select user_id, max(sent_at) as at from public.plan_reminders_sent where plan_id = ${loop.row.id} and slot = 'manual' group by user_id`;
  const mem = members(loop);
  const across = await blockedWith(tx, by, [...mem]);
  return v2.nudgeTargets(loop.input, new Map(rows.map((r) => [r.userId, r.at.getTime()]))).filter((id) => mem.has(id) && !across.has(id) && canAct(loop, id)).length;
}

// ---------------------------------------------------------------------------
// T35: Going / Maybe / Can't, "Still coming?" and the resize offer
// ---------------------------------------------------------------------------

export async function attendees(tx: Tx, planId: string): Promise<v2.Attendee[]> {
  const rows = await tx<{ id: string; state: string; stillComing: v2.StillComing | null }[]>`
    select m.user_id as id, m.state, s.answer as still_coming from public.plan_members m
      left join public.plan_still_coming s on s.plan_id = m.plan_id and s.user_id = m.user_id
     where m.plan_id = ${planId} and m.join_approved`;
  const guests = await tx<{ id: string; kind: "light" | "named"; state: string; reachable: boolean; stillComing: v2.StillComing | null }[]>`
    select g.id, g.kind, g.state, g.reachable, s.answer as still_coming from public.plan_guests g
      left join public.plan_guest_still_coming s on s.plan_id = g.plan_id and s.guest_id = g.id
     where g.plan_id = ${planId} and g.join_approved`;
  const att = (s: string): v2.Attendance => (s === "in" ? "going" : s === "maybe" ? "maybe" : "cant");
  return [
    ...rows.map((r) => ({ id: r.id, kind: "member" as const, reachable: true, attendance: att(r.state), ...(r.stillComing ? { stillComing: r.stillComing } : {}) })),
    ...guests.map((g) => ({
      id: g.id, kind: g.kind === "light" ? ("light_guest" as const) : ("named_guest" as const), reachable: g.reachable, attendance: att(g.state),
      ...(g.stillComing ? { stillComing: g.stillComing } : {}),
    })),
  ];
}

/** When "Still coming?" goes for a decided plan, or undefined. */
export function stillComingDue(table: number, decidedAt: number): number | undefined {
  return v2.stillComingAt(table, decidedAt);
}

/**
 * The `reminder` timer of a decided plan: "Still coming?" opens in the app for the people Going. It
 * sends nothing (DECISIONS #49: the question rides on the plan reminder, inside the cap). The row
 * per member records that it was opened for them, once.
 */
export async function openStillComing(tx: Tx, planId: string): Promise<{ opened: number } | { skipped: string }> {
  const row = await lockPlanRow(tx, planId, true).catch(() => null);
  if (!row) return { skipped: "gone" };
  if (!LIVE.includes(row.status)) return { skipped: row.status };
  const people = await attendees(tx, planId);
  const ask = v2.stillComingAsk(people).filter((id) => people.find((p) => p.id === id)?.kind === "member");
  let opened = 0;
  for (const id of ask) {
    const [r] = await tx<{ id: string }[]>`
      insert into public.plan_reminders_sent (plan_id, user_id, slot) values (${planId}, ${id}, 'still_coming')
      on conflict (plan_id, user_id, slot) where slot <> 'manual' do nothing returning id`;
    if (r) opened++;
  }
  return { opened };
}

/**
 * Is "Still coming?" open for this person? On a decided plan: from about 2.5 hours before the table
 * for everyone; before that, for a member whose plan reminder for this table time has gone out (or
 * been kept in Activity by the cap). The table time is the one notify's reminders use.
 */
async function stillComingOpen(tx: Tx, planId: string, userId: string | null): Promise<boolean> {
  const [r] = await tx<{ open: boolean }[]>`
    with p as (
      select pl.id, pl.status,
             coalesce(b.confirmed_slot, lower(pl.agreed_window), lower(pl.proposed_window)) as start
        from public.plans pl
        left join lateral (select bk.confirmed_slot from public.bookings bk
                            where bk.plan_id = pl.id and bk.state in ('confirmed', 'completed') and bk.confirmed_slot is not null
                            order by bk.updated_at desc limit 1) b on true
       where pl.id = ${planId})
    select p.status = any(${LIVE}::text[]) and (
             (p.start is not null and now() >= p.start - make_interval(secs => ${v2.FLOW_TIMES.stillComingBeforeTableMs / 1000}))
             or (${userId}::uuid is not null and exists (
                   select 1 from public.plan_reminders_sent s
                    where s.plan_id = p.id and s.user_id = ${userId}::uuid and s.slot = 'still_coming'))
             or (${userId}::uuid is not null and p.start is not null and exists (
                   -- notify's own key for this plan's reminder at this table time (producers.ts), so a
                   -- dry run ("dry:" keys) or a reminder for an old time never opens it. Seen means
                   -- sent, or held by the cap and kept in Activity.
                   select 1 from public.notifications n
                    where n.user_id = ${userId}::uuid
                      and n.dedupe_key in (
                        'plan_reminder:day_before:' || p.id::text || ':' || to_char(p.start at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
                        'plan_reminder:leave_now:' || p.id::text || ':' || to_char(p.start at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
                      and (n.state in ('sent', 'delivered', 'opened') or (n.state = 'suppressed' and n.suppression_reason = 'limit'))))) as open
      from p`;
  return r?.open ?? false;
}

/** "Still coming?" as a member sees it on the plan: whether it is open for them, and their answer. */
export async function memberStillComing(tx: Tx, planId: string, userId: string): Promise<{ open: boolean; answer: v2.StillComing | null }> {
  const [a] = await tx<{ answer: v2.StillComing }[]>`
    select answer from public.plan_still_coming where plan_id = ${planId} and user_id = ${userId}`;
  return { open: (await stillComingOpen(tx, planId, userId)) || !!a, answer: a?.answer ?? null };
}

/**
 * "Still coming?" as a guest sees it on their card: open from about 2.5 hours before the table, for
 * a guest who is in (a guest who is out or has not answered says "I'm in" first).
 */
export async function guestStillComing(tx: Tx, planId: string, guestId: string, state: string): Promise<{ open: boolean; answer: v2.StillComing | null }> {
  const [a] = await tx<{ answer: v2.StillComing }[]>`
    select answer from public.plan_guest_still_coming where plan_id = ${planId} and guest_id = ${guestId}`;
  return { open: state === "in" && (await stillComingOpen(tx, planId, null)), answer: a?.answer ?? null };
}

/**
 * A "Still coming?" answer is kept only while it still matches the person's state (Going or Maybe
 * keeps yes and late, Can't keeps no), so saying "I'm in" after a No does not leave the No showing.
 */
export async function keepMatchingStillComing(tx: Tx, planId: string, who: { userId: string } | { guestId: string }, state: string): Promise<void> {
  const out = state === "out";
  if ("userId" in who) {
    await tx`delete from public.plan_still_coming where plan_id = ${planId} and user_id = ${who.userId} and (answer = 'no') <> ${out}`;
  } else {
    await tx`delete from public.plan_guest_still_coming where plan_id = ${planId} and guest_id = ${who.guestId} and (answer = 'no') <> ${out}`;
  }
}

/** The party size a venue has for this plan (the latest booking that asked for a table), if any. */
async function bookedFor(tx: Tx, planId: string): Promise<number | undefined> {
  const [b] = await tx<{ size: number }[]>`
    select party_size as size from public.bookings where plan_id = ${planId} and state = any(${ASKED}::text[])
     order by created_at desc limit 1`;
  return b?.size;
}

/**
 * After someone drops (a "No" to "Still coming?", or Can't after the lock): when a table was asked for,
 * the organiser is offered "Resize the booking?" (T35), once per new size. A head count set by hand
 * (`plans.head_count`) is left as it is. Returns the offer.
 */
export async function offerResize(tx: Tx, row: PlanRow, people: v2.Attendee[], personId: string, answer: v2.StillComing) {
  const size = await bookedFor(tx, row.id);
  const r = v2.answerStillComing(people, personId, answer, {
    ...(row.headCount != null ? { headCountOverride: row.headCount } : {}),
    ...(size !== undefined ? { bookedFor: size } : {}),
  });
  if (r.offerResize) {
    // The organiser and the co-organiser (both can change the head count, plan/12), never the one who dropped.
    for (const to of new Set([row.organiserId, row.coOrganiserId])) {
      // One person's act, so not across a block. The new count still shows on the Plan. (A guest's id has no blocks.)
      if (!to || to === personId || (await blockedBetween(tx, to, personId))) continue;
      await queueNotification(tx, {
        userId: to, type: "plan_resize_offer", payload: { planId: row.id, ...r.offerResize },
        dedupeKey: `plan_resize_offer:${row.id}:${r.offerResize.to}`,
      });
    }
  }
  return r;
}

/**
 * Can't after the lock (a member's setMyState "out", or a guest's answer "out"): the same head-count
 * drop and resize offer as a "No" (T35). `userId` is the member's user id or the guest's id.
 */
export async function offerResizeAfterOut(tx: Tx, row: PlanRow, userId: string): Promise<void> {
  if (!LIVE.includes(row.status)) return;
  const people = await attendees(tx, row.id);
  if (people.find((p) => p.id === userId)?.attendance !== "going") return;
  await offerResize(tx, row, people, userId, "no");
}

/**
 * Someone left a decided Plan, or was taken off it: the same drop and offer as a "Can't". `before` is who
 * was coming while they were still on it. The row is read again, so a new organiser is the one asked.
 */
export async function offerResizeAfterLeaving(tx: Tx, planId: string, before: v2.Attendee[], personId: string): Promise<void> {
  const row = await lockPlanRow(tx, planId, false);
  if (!isLoop(row) || !LIVE.includes(row.status)) return;
  if (before.find((p) => p.id === personId)?.attendance !== "going") return;
  await offerResize(tx, row, before, personId, "no");
}

async function answerStillComingAs(tx: Tx, planId: string, userId: string, answer: v2.StillComing) {
  await requireMember(tx, planId, userId);
  const row = await lockPlanRow(tx, planId, true);
  if (!LIVE.includes(row.status)) throw new ApiError(409, "plan_closed", "\"Still coming?\" is for a decided plan.");
  await requireToldTime(tx, row);
  const before = await attendees(tx, planId);
  const me = before.find((p) => p.id === userId);
  if (!me || me.attendance === "cant") throw new ApiError(409, "conflict", "You said you can't make it. Say you're in first.");
  await tx`insert into public.plan_still_coming (plan_id, user_id, answer) values (${planId}, ${userId}, ${answer})
           on conflict (plan_id, user_id) do update set answer = excluded.answer, answered_at = now()`;
  if (answer === "no") {
    await tx`update public.plan_members set state = 'out', updated_at = now() where plan_id = ${planId} and user_id = ${userId}`;
    // T36: a seat given up goes to the next in line (as with Can't).
    await leaveLine(tx, planId, { userId });
    await settleSeats(tx, planId);
  } else if (me.attendance === "maybe") {
    // T36: with the most people going, a maybe who says yes waits in line for a seat.
    const seated = await takeSeatOr(tx, (sp) =>
      sp`update public.plan_members set state = 'in', updated_at = now() where plan_id = ${planId} and user_id = ${userId}`);
    if (!seated) await joinLine(tx, planId, { userId });
  }
  // "Someone is running late" is about one person, so it does not cross a block.
  if (answer === "late" && row.organiserId && row.organiserId !== userId && !(await blockedBetween(tx, row.organiserId, userId))) {
    await queueNotification(tx, { userId: row.organiserId, type: "plan_running_late", payload: { planId }, dedupeKey: `plan_running_late:${planId}:${userId}` });
  }
  const r = await offerResize(tx, row, before, userId, answer);
  return { answer, headCount: r.headCountAfter, offerResize: r.offerResize ?? null };
}

/**
 * A guest answers "Still coming?" from their plan link (the guest routes hold the plan and guest
 * rows, and have checked the token). The same rules as a member: "No" makes them Can't (their pick
 * and time taps go, as with the guest's own Can't), "Yes" or "Late" keeps them Going. A named guest
 * cannot say no: only the organiser takes a name off (plan/12 1.4).
 */
export async function answerGuestStillComing(
  tx: Tx, planId: string, guest: { id: string; kind?: "light" | "named" }, answer: v2.StillComing,
): Promise<void> {
  const row = await lockPlanRow(tx, planId, true);
  if (!LIVE.includes(row.status)) throw new ApiError(409, "plan_closed", "\"Still coming?\" is for a decided plan.");
  const before = await attendees(tx, planId);
  const me = before.find((p) => p.id === guest.id);
  if (!me) throw new ApiError(409, "conflict", "The organiser has not let you in yet.");
  // Guests are invited, in or out (no Maybe): only a guest who is in is asked.
  if (me.attendance !== "going") throw new ApiError(409, "conflict", "Say you're in first.");
  if (answer === "no" && (guest.kind ?? (me.kind === "named_guest" ? "named" : "light")) === "named")
    throw new ApiError(409, "conflict", "The organiser added your name. Ask them if you can't make it.");
  await tx`insert into public.plan_guest_still_coming (plan_id, guest_id, answer) values (${planId}, ${guest.id}, ${answer})
           on conflict (plan_id, guest_id) do update set answer = excluded.answer, answered_at = now()`;
  if (answer === "no") {
    await tx`delete from public.votes where plan_id = ${planId} and guest_id = ${guest.id} and kind = 'pick'`;
    await clearSlotAnswers(tx, planId, { guestId: guest.id });
    await tx`update public.plan_guests set state = 'out', answered_at = now(), updated_at = now() where id = ${guest.id}`;
    // T36: a seat given up goes to the next in line (as with the guest's Can't).
    await leaveLine(tx, planId, { guestId: guest.id });
    await settleSeats(tx, planId);
  }
  if (answer === "late" && row.organiserId) {
    await queueNotification(tx, { userId: row.organiserId, type: "plan_running_late", payload: { planId }, dedupeKey: `plan_running_late:${planId}:${guest.id}` });
  }
  await offerResize(tx, row, before, guest.id, answer);
}

// ---------------------------------------------------------------------------
// T37: the pinned note and change alerts
// ---------------------------------------------------------------------------

/**
 * Tell the people Going and Maybe (members) about a note or a change, never the one who made it.
 * Returns how many were told now (people with the same alert still waiting are not counted).
 */
export async function alertChange(
  tx: Tx, planId: string, kind: v2.ChangeKind, by: string | null, extra: Record<string, unknown> = {},
  type: "plan_changed" | "plan_note_updated" = "plan_changed",
): Promise<number> {
  const people = await attendees(tx, planId);
  const who = v2.alertAudience(people, by).filter((id) => people.find((p) => p.id === id)?.kind === "member");
  const to = await notWaiting(tx, planId, who, kind, type);
  await notify(tx, to, type, { planId, change: kind, ...extra });
  return to.length;
}

/**
 * No alert spam (T37): a person who still has an alert of the same kind for this plan waiting gets no
 * second one. Waiting means not sent yet (held by quiet hours or the cap, or not picked up), or, for
 * the in-app "Note changed", not opened in the last 12 hours. The words are made from the live plan
 * when the alert goes, so the waiting one already tells the latest. Returns the people to tell.
 */
export async function notWaiting(
  tx: Tx, planId: string, who: string[], kind: v2.ChangeKind, type: "plan_changed" | "plan_note_updated",
): Promise<string[]> {
  if (who.length === 0) return [];
  const rows = await tx<{ userId: string }[]>`
    select distinct user_id from public.notifications
     where user_id = any (${who}::uuid[]) and type = ${type}
       and payload ->> 'planId' = ${planId} and payload ->> 'change' = ${kind}
       and opened_at is null and created_at > now() - interval '12 hours'
       and (state in ('queued', 'sending') or ${type} = 'plan_note_updated')`;
  const waiting = new Set(rows.map((r) => r.userId));
  return who.filter((id) => !waiting.has(id));
}

async function pinNote(tx: Tx, planId: string, by: string, text: string | null) {
  const row = await lockPlanRow(tx, planId, true);
  await requireOrganiser(tx, row, by);
  if (["cancelled", "expired", "happened"].includes(row.status)) throw new ApiError(409, "plan_closed", "This Plan is closed.");
  const note = text?.trim() || null;
  if (note !== null && note.length > 280) throw bad("A note is at most 280 characters.");
  const [p] = await tx<{ pushed: boolean }[]>`
    update public.plans set pinned_note = ${note}, pinned_note_at = ${note ? tx`now()` : null}, updated_at = now() where id = ${planId}
    returning pinned_note_pushed_at is not null as pushed`;
  // Only the Plan's first note is pushed; later ones show in the app.
  const alerted = note ? await alertChange(tx, planId, "note", by, {}, p!.pushed ? "plan_note_updated" : "plan_changed") : 0;
  if (alerted > 0 && !p!.pushed) await tx`update public.plans set pinned_note_pushed_at = now() where id = ${planId}`;
  return { note, alerted };
}

export async function pinnedNoteOf(tx: Tx, planId: string): Promise<{ text: string; at: string } | null> {
  const [r] = await tx<{ text: string | null; at: Date | null }[]>`select pinned_note as text, pinned_note_at as at from public.plans where id = ${planId}`;
  return r?.text && r.at ? { text: r.text, at: r.at.toISOString() } : null;
}

export const nightFlowHandlers: Handlers = {
  nudgeFriends: handler("nudgeFriends", ({ deps, user, params }) => deps.db.service(user.userId, (tx) => nudgeNow(tx, params.planId, user.userId))),
  answerStillComing: handler("answerStillComing", ({ deps, user, params, body }) =>
    deps.db.service(user.userId, (tx) => answerStillComingAs(tx, params.planId, user.userId, body.answer))),
  pinPlanNote: handler("pinPlanNote", ({ deps, user, params, body }) => deps.db.service(user.userId, (tx) => pinNote(tx, params.planId, user.userId, body.text))),
};
