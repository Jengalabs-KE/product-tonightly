/**
 * The group loop's timers that flag or close a plan (plan/12 1.6; part plg3t):
 *
 *   K3  suggestions close   a rule checked when a friend suggests a place (no timer row)
 *   K4  RSVP by (shape D)   a prompt to the organiser: "11 are in. Give the place the final number?"
 *   K13 walk-in offer       2 hours before the table, from `locked` or `booking`; at the lock if later
 *   K22 plan expires        48 hours after the table with no check-in and no answer (T17)
 *
 * Every number comes from the engine (`v2.K`, `v2.k3SuggestionsClose`, `v2.k13WalkInAt`,
 * `v2.cutoffOf`, `v2.rsvpByOf`). Every function here runs with the service key, in the API or the
 * worker.
 *
 * A booking step bumps `plans.state_version`, so these handlers never compare `expected_version`:
 * they read the plan again when the timer fires and decide from its status and table time. A timer
 * that no longer applies does nothing; the worker's sweep has already marked it fired, so no
 * group-loop timer stays pending or is retried.
 */
import { v2 } from "@tonightly/huddle-engine";
import type { Tx } from "../../lib/db";
import { ApiError } from "../../lib/errors";
import { changeBooking, stopSelfChecks, type BookingRow } from "../bookings/self/routes";
import { lockPlanRow, zoneOffset, type PlanRow } from "./engine";

/** Every timer kind the group loop schedules on a Plan. */
export const LOOP_TIMER_KINDS = [
  "plan_deadline",
  "plan_nudge",
  "plan_lock_confirm",
  "plan_rsvp_by",
  "walkin_offer",
  "plan_expire",
] as const;
export type LoopTimerKind = (typeof LOOP_TIMER_KINDS)[number];

/** The two timers of the night: K13 and K22. */
const NIGHT_KINDS = ["walkin_offer", "plan_expire"] as const;

/** Statuses of a decided plan that is still going (T17's `from`). */
const LIVE = ["locked", "booking", "booked"];
const CLOSED = ["cancelled", "expired", "happened"];

/** The table time: the agreed window's start, else the proposed one's (as `loop.ts` reads it). */
export function tableTimeOf(row: PlanRow): number {
  return (row.aStart ?? row.wStart ?? row.createdAt).getTime();
}

/** The parts of the v2 Plan that the clock rules (K1, K3, K4) read. */
function clockPlan(row: PlanRow): v2.Plan {
  const table = tableTimeOf(row);
  const zone = row.timeZone ?? "Africa/Nairobi";
  const plan: v2.Plan = {
    id: row.id,
    mode: row.mode,
    shape: row.shape,
    state: "open",
    organiserId: row.organiserId ?? "",
    createdAt: row.createdAt.getTime(),
    sharedAt: row.createdAt.getTime(),
    tableTime: table,
    utcOffsetMin: Math.round(zoneOffset(zone, table) / 60_000),
  };
  if (row.settings.custom_deadline === true && row.deadline) plan.cutoffOverride = row.deadline.getTime();
  return plan;
}

/** K3: when friends stop suggesting. Undefined when the plan has no cutoff (shape D). */
export function suggestionsCloseAt(row: PlanRow): number | undefined {
  const cutoff = v2.cutoffOf(clockPlan(row));
  return cutoff === undefined ? undefined : v2.k3SuggestionsClose(row.createdAt.getTime(), cutoff);
}

/**
 * When K13 and K22 are due for a plan in this status, or none when it is not decided yet or is
 * closed. K13 is not offered once the table time has passed. K22 is never skipped: a plan locked
 * after its own expiry time expires at the next sweep.
 */
export function nightTimes(status: string, table: number, now: number, lockedAt: number = now): { walkIn?: number; expire?: number } {
  if (!LIVE.includes(status)) return {};
  const out: { walkIn?: number; expire?: number } = { expire: Math.max(table + v2.K.K22.afterTableMs, now) };
  if (table > now) out.walkIn = Math.max(v2.k13WalkInAt(table, lockedAt), now);
  return out;
}

/**
 * Replaces the Plan's K13 and K22 with ones for its status and table time now. K13 is set for a
 * `booked` plan too: its booking can still fall back to `locked` before the offer is due, and the
 * handler decides from the status when it fires.
 */
export async function scheduleNightTimers(tx: Tx, planId: string, status: string, table: number, now: number, version: number): Promise<void> {
  await tx`update public.job_timers set fired_at = now(), result = 'replaced', updated_at = now()
            where target_id = ${planId} and kind = any(${[...NIGHT_KINDS]}::text[]) and fired_at is null`;
  const t = nightTimes(status, table, now);
  const add = async (kind: (typeof NIGHT_KINDS)[number], at: number | undefined) => {
    if (at === undefined) return;
    await tx`insert into public.job_timers (kind, target_id, due_at, expected_version)
             values (${kind}, ${planId}, ${new Date(at)}, ${version})`;
  };
  await add("walkin_offer", t.walkIn);
  await add("plan_expire", t.expire);
}

/** The Plan, locked for update; null when it is gone (a timer outlives a deleted plan). */
async function planForTimer(tx: Tx, planId: string): Promise<PlanRow | null> {
  try {
    return await lockPlanRow(tx, planId, true);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

async function dbNow(tx: Tx): Promise<number> {
  const [r] = await tx<{ now: number }[]>`select (extract(epoch from now()) * 1000)::float8 as now`;
  return r!.now;
}

/**
 * Writes the once-per-plan notification to the organiser. The `dedupe_key` and the unique index
 * `notifications_dedupe_idx (user_id, dedupe_key)` make a second send a no-op, with no table scan.
 * True when this call wrote it.
 */
async function sendOnce(tx: Tx, userId: string, type: string, planId: string): Promise<boolean> {
  const rows = await tx`
    insert into public.notifications (user_id, type, payload, dedupe_key)
    values (${userId}, ${type}, ${tx.json({ planId } as never)}, ${`${type}:${planId}`})
    on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing
    returning 1`;
  return rows.length > 0;
}

/**
 * K4 (shape D): "N are in. Give the place the final number?" A prompt to the organiser and nothing
 * else: no state change. Once per plan, whoever the organiser is: the key is `<type>:<planId>` and
 * the index is per user, so a plan handed to a new organiser (`fork.ts`) can prompt that person
 * once more. Plan-wide once is a founder choice, if wanted. The words are the notify service's (plg3n1).
 */
export async function rsvpPrompt(tx: Tx, planId: string): Promise<Record<string, unknown>> {
  const row = await planForTimer(tx, planId);
  if (!row) return { action: "gone" };
  if (row.shape !== "rsvp" || CLOSED.includes(row.status)) return { action: "not_applicable", status: row.status };
  if (!row.organiserId) return { action: "no_organiser" };
  if (!(await sendOnce(tx, row.organiserId, "plan_rsvp_prompt", planId))) return { action: "already_sent" };
  return { action: "prompted" };
}

/**
 * K13: walk-in places, 2 hours before the table (or at the lock, if later). Only from `locked` or
 * `booking`; an open plan, a confirmed table or a closed plan gets nothing. Once per plan for each
 * organiser (the dedupe index is per user); making it plan-wide is a founder choice. Known and
 * left (needs `bookings/self/routes.ts`): the booking log says cause `'user'` for K22, and no
 * walk-in offer follows when `booked` falls back to `locked` after the K13 time. Rows sent
 * before the key existed have no `dedupe_key` (no migration here).
 */
export async function walkInOffer(tx: Tx, planId: string): Promise<Record<string, unknown>> {
  const row = await planForTimer(tx, planId);
  if (!row) return { action: "gone" };
  if (row.status !== "locked" && row.status !== "booking") return { action: "not_applicable", status: row.status };
  const now = await dbNow(tx);
  const table = tableTimeOf(row);
  if (now >= table) return { action: "table_passed" };
  if (now < table - v2.K.K13.beforeTableMs) {
    // The table moved later after this timer was set: arm the right one.
    await scheduleNightTimers(tx, planId, row.status, table, now, row.stateVersion);
    return { action: "early" };
  }
  if (!row.organiserId) return { action: "no_organiser" };
  if (!(await sendOnce(tx, row.organiserId, "plan_walkin_offer", planId))) return { action: "already_sent" };
  return { action: "offered" };
}

/**
 * K22 / T17: 48 hours after the table, a plan still `locked`, `booking` or `booked` becomes
 * `expired`. A self-route booking nobody answered ends `expired` too (booking-log row, its "Did
 * they say yes?" checks stopped). A confirmed table and a hold are left alone (K21 and K7 own
 * them). Nothing happens to a plan that was checked in, happened or was cancelled.
 */
export async function expirePlan(tx: Tx, planId: string): Promise<Record<string, unknown>> {
  const row = await planForTimer(tx, planId);
  if (!row) return { action: "gone" };
  if (!LIVE.includes(row.status)) return { action: "not_applicable", status: row.status };
  const [arrived] = await tx<{ n: number }[]>`
    select count(*)::int as n from public.bookings where plan_id = ${planId} and arrived_at is not null`;
  if (arrived!.n > 0) return { action: "checked_in" };
  const now = await dbNow(tx);
  const table = tableTimeOf(row);
  if (now < table + v2.K.K22.afterTableMs) {
    await scheduleNightTimers(tx, planId, row.status, table, now, row.stateVersion);
    return { action: "early" };
  }
  const unanswered = await tx<BookingRow[]>`
    select * from public.bookings
     where plan_id = ${planId} and arrived_at is null
       and (state = 'handed_off' or (awaiting_approval is not null and state in ('draft', 'counter_offered')))
       and route in ('call_self', 'self_whatsapp', 'walk_in')
     for update`;
  for (const b of unanswered) {
    await stopSelfChecks(tx, b.id, "expired");
    // A booking still waiting for the organiser's OK ends expired too; both approval columns are
    // cleared together (the table's check ties them).
    await changeBooking(tx, b, { state: "expired", awaitingApproval: null, approvalReasons: null }, "plan_expired");
  }
  await tx`update public.plans set status = 'expired', state_version = state_version + 1, updated_at = now() where id = ${planId}`;
  await tx`update public.job_timers set fired_at = now(), result = 'expired', updated_at = now()
            where target_id = ${planId} and kind = any(${[...LOOP_TIMER_KINDS]}::text[]) and fired_at is null`;
  return { action: "expired", bookingsExpired: unanswered.length };
}
