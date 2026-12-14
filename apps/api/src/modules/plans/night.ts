/**
 * The group flow's messages (ps34, plan/19 3b.3), on engine v2's `night.ts` rules:
 *
 * - T34: reminders to people who have not answered, at half-time and 1 hour before the cutoff, each
 *   once (timer kind `plan_nudge`); the organiser's "Nudge N people", each person at most once an hour.
 * - T35: "Still coming? Yes / No / Late" about 2.5 hours before the table, once (timer kind `reminder`).
 *   A "No" makes the person Can't, the head count drops, and the organiser is offered "Resize the booking?".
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
import { isLoop, lockPlanRow, type PlanRow } from "./engine";
import { loadLoop, requireHost, type Loop } from "./loop";
import { requireMember, requireOrganiser } from "./read";
import { joinLine, takeSeatOr } from "./seats";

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

/** When the reminder timers go for this open plan (between the share and the cutoff). */
export function reminderDueTimes(loop: Loop): number[] {
  const cutoff = v2.cutoffOf(loop.plan);
  if (cutoff === undefined || loop.plan.state !== "open") return [];
  const from = Math.max(loop.plan.sharedAt ?? loop.plan.createdAt, loop.pitchUntil ?? 0);
  return v2.reminderTimes(from, cutoff).map((r) => r.at);
}

/** The `plan_nudge` timer of a group-loop plan: the reminders now due, each to a person once. */
export async function remindLoop(tx: Tx, planId: string): Promise<{ reminded: number; slots: string[] } | { skipped: string }> {
  const loop = await loadLoop(tx, planId, { forUpdate: true });
  if (loop.plan.state !== "open") return { skipped: "closed" };
  const cutoff = v2.cutoffOf(loop.plan);
  if (cutoff === undefined) return { skipped: "no_cutoff" };
  const from = Math.max(loop.plan.sharedAt ?? loop.plan.createdAt, loop.pitchUntil ?? 0);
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
  const rows = await tx<{ userId: string; at: Date }[]>`
    select user_id, max(sent_at) as at from public.plan_reminders_sent where plan_id = ${planId} and slot = 'manual' group by user_id`;
  const last = new Map(rows.map((r) => [r.userId, r.at.getTime()]));
  const mem = members(loop);
  // The older flow saves every vote as kind `vote` on a plan whose mode reads `simple` (the column's
  // default), where the engine looks for a `pick` only: there, any vote on a live place is an answer.
  const answered = new Set(isLoop(loop.row) ? [] : loop.input.votes.map((v) => v.personId));
  const who = v2.nudgeTargets(loop.input, last).filter((id) => mem.has(id) && id !== by && !answered.has(id));
  for (const id of who) {
    await tx`insert into public.plan_reminders_sent (plan_id, user_id, slot) values (${planId}, ${id}, 'manual')`;
  }
  await notify(tx, who, "plan_nudge", { planId, by: "organiser", missing: loop.input.options.length > 0 ? ["vote"] : ["pitch"] });
  return { nudged: who.length };
}

/** How many people the organiser's "Nudge N people" would reach now (organiser view only). */
export async function nudgeCount(tx: Tx, loop: Loop): Promise<number> {
  if (loop.plan.state !== "open") return 0;
  const rows = await tx<{ userId: string; at: Date }[]>`
    select user_id, max(sent_at) as at from public.plan_reminders_sent where plan_id = ${loop.row.id} and slot = 'manual' group by user_id`;
  const mem = members(loop);
  return v2.nudgeTargets(loop.input, new Map(rows.map((r) => [r.userId, r.at.getTime()]))).filter((id) => mem.has(id)).length;
}

// ---------------------------------------------------------------------------
// T35: Going / Maybe / Can't, "Still coming?" and the resize offer
// ---------------------------------------------------------------------------

async function attendees(tx: Tx, planId: string): Promise<v2.Attendee[]> {
  const rows = await tx<{ id: string; state: string; stillComing: v2.StillComing | null }[]>`
    select m.user_id as id, m.state, s.answer as still_coming from public.plan_members m
      left join public.plan_still_coming s on s.plan_id = m.plan_id and s.user_id = m.user_id
     where m.plan_id = ${planId} and m.join_approved`;
  const guests = await tx<{ id: string; kind: "light" | "named"; state: string; reachable: boolean }[]>`
    select id, kind, state, reachable from public.plan_guests where plan_id = ${planId} and join_approved`;
  const att = (s: string): v2.Attendance => (s === "in" ? "going" : s === "maybe" ? "maybe" : "cant");
  return [
    ...rows.map((r) => ({ id: r.id, kind: "member" as const, reachable: true, attendance: att(r.state), ...(r.stillComing ? { stillComing: r.stillComing } : {}) })),
    ...guests.map((g) => ({ id: g.id, kind: g.kind === "light" ? ("light_guest" as const) : ("named_guest" as const), reachable: g.reachable, attendance: att(g.state) })),
  ];
}

/** When "Still coming?" goes for a decided plan, or undefined. */
export function stillComingDue(table: number, decidedAt: number): number | undefined {
  return v2.stillComingAt(table, decidedAt);
}

/** The `reminder` timer of a decided plan: ask the people Going "Still coming?", once each. */
export async function askStillComing(tx: Tx, planId: string): Promise<{ asked: number } | { skipped: string }> {
  const row = await lockPlanRow(tx, planId, true).catch(() => null);
  if (!row) return { skipped: "gone" };
  if (!LIVE.includes(row.status)) return { skipped: row.status };
  const people = await attendees(tx, planId);
  const ask = v2.stillComingAsk(people).filter((id) => people.find((p) => p.id === id)?.kind === "member");
  let asked = 0;
  for (const id of ask) {
    const [r] = await tx<{ id: string }[]>`
      insert into public.plan_reminders_sent (plan_id, user_id, slot) values (${planId}, ${id}, 'still_coming')
      on conflict (plan_id, user_id, slot) where slot <> 'manual' do nothing returning id`;
    if (!r) continue;
    await notify(tx, [id], "plan_still_coming", { planId });
    asked++;
  }
  return { asked };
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
  if (r.offerResize && row.organiserId && row.organiserId !== personId) {
    await queueNotification(tx, {
      userId: row.organiserId, type: "plan_resize_offer", payload: { planId: row.id, ...r.offerResize },
      dedupeKey: `plan_resize_offer:${row.id}:${r.offerResize.to}`,
    });
  }
  return r;
}

/** Can't after the lock (setMyState "out"): the same head-count drop and resize offer as a "No" (T35). */
export async function offerResizeAfterOut(tx: Tx, row: PlanRow, userId: string): Promise<void> {
  if (!LIVE.includes(row.status)) return;
  const people = await attendees(tx, row.id);
  if (people.find((p) => p.id === userId)?.attendance !== "going") return;
  await offerResize(tx, row, people, userId, "no");
}

async function answerStillComingAs(tx: Tx, planId: string, userId: string, answer: v2.StillComing) {
  await requireMember(tx, planId, userId);
  const row = await lockPlanRow(tx, planId, true);
  if (!LIVE.includes(row.status)) throw new ApiError(409, "plan_closed", "\"Still coming?\" is for a decided plan.");
  const before = await attendees(tx, planId);
  const me = before.find((p) => p.id === userId);
  if (!me || me.attendance === "cant") throw new ApiError(409, "conflict", "You said you can't make it. Say you're in first.");
  await tx`insert into public.plan_still_coming (plan_id, user_id, answer) values (${planId}, ${userId}, ${answer})
           on conflict (plan_id, user_id) do update set answer = excluded.answer, answered_at = now()`;
  if (answer === "no") {
    await tx`update public.plan_members set state = 'out', updated_at = now() where plan_id = ${planId} and user_id = ${userId}`;
  } else if (me.attendance === "maybe") {
    // T36: with the most people going, a maybe who says yes waits in line for a seat.
    const seated = await takeSeatOr(tx, (sp) =>
      sp`update public.plan_members set state = 'in', updated_at = now() where plan_id = ${planId} and user_id = ${userId}`);
    if (!seated) await joinLine(tx, planId, { userId });
  }
  if (answer === "late" && row.organiserId && row.organiserId !== userId) {
    await queueNotification(tx, { userId: row.organiserId, type: "plan_running_late", payload: { planId }, dedupeKey: `plan_running_late:${planId}:${userId}` });
  }
  const r = await offerResize(tx, row, before, userId, answer);
  return { answer, headCount: r.headCountAfter, offerResize: r.offerResize ?? null };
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
