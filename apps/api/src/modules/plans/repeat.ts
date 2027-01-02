/**
 * T15 and K23 (plan/12 G3): repeat a Plan, "same as last time", the three presets, and the weekly
 * prompt to a Crew.
 *
 * Repeat: anyone in a Plan that is over starts a new Plan from it. The new Plan keeps the Crew,
 * the mode and the shape; its picks are fresh (no votes, nobody's old answers) and the place that
 * won last time is not offered again, so it cannot lead. `repeat_of_plan_id` records the link.
 * A live Plan is never repeated (use "Start my own plan from this one", T14, for that).
 *
 * Every function here runs with the service key, inside the API or the worker.
 */
import type { CreatePlanBody, RepeatDraft } from "@tonightly/contracts";
import type { z } from "zod";
import { adultIds, saidUnder18 } from "../../lib/age";
import type { Tx } from "../../lib/db";
import { ApiError, bad, notFound } from "../../lib/errors";
import { canInvite } from "../crews/routes";

export type CreateBody = z.infer<typeof CreatePlanBody>;
/** A create body once the preset and the repeat have filled what was left out. */
export type ResolvedCreateBody = Omit<CreateBody, "occasion"> & { occasion: NonNullable<CreateBody["occasion"]> };

/** A Plan in one of these is over: it can be repeated. Everything else is live (or never started). */
export const PAST_STATUSES = ["happened", "cancelled", "expired"] as const;

/** Simple mode offers 2 or 3 places, the open vote up to 6. */
const SIMPLE_MAX = 3;
const OPEN_MAX = 6;

/** ISO weekday (Monday = 1 to Sunday = 7) of a date in a time zone, from its local calendar date. */
export function isoWeekday(at: number, zone: string): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "short" }).format(new Date(at));
  const day = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(name) + 1;
  if (day === 0) throw new Error(`unknown weekday: ${name}`);
  return day;
}

/** The local calendar date (year, month, day) of an instant in a time zone. */
function localDate(at: number, zone: string): { y: number; m: number; d: number } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(at));
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return { y: get("year"), m: get("month"), d: get("day") };
}

/** The offset of a zone from UTC at an instant, in minutes (east is positive). */
function offsetMinutes(at: number, zone: string): number {
  const l = localDate(at, zone);
  const t = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(new Date(at));
  const [h, mi, s] = t.split(":").map(Number) as [number, number, number];
  const asUtc = Date.UTC(l.y, l.m - 1, l.d, h, mi, s);
  return Math.round((asUtc - Math.floor(at / 1000) * 1000) / 60_000);
}

/** The UTC instant of a local wall-clock time on a calendar date in a zone. */
function zonedTime(y: number, m: number, d: number, hour: number, zone: string): number {
  // Two passes: the offset at the first guess may differ from the offset at the real instant (a clock change).
  let guess = Date.UTC(y, m - 1, d, hour, 0, 0);
  for (let i = 0; i < 2; i++) guess = Date.UTC(y, m - 1, d, hour, 0, 0) - offsetMinutes(guess, zone) * 60_000;
  return guess;
}

/**
 * K23: the next weekly prompt for a Crew. It is 18:00 (the crew's local time) the day before the
 * usual day, and always in the future. `usualDay` is an ISO weekday. Never earlier than `after`.
 */
export function nextWeeklyPrompt(usualDay: number, after: number, zone: string): number {
  if (!Number.isInteger(usualDay) || usualDay < 1 || usualDay > 7) throw new Error("usual day must be 1 to 7");
  const eve = usualDay === 1 ? 7 : usualDay - 1; // the weekday of the evening before
  const today = localDate(after, zone);
  for (let ahead = 0; ahead <= 7; ahead++) {
    const noon = Date.UTC(today.y, today.m - 1, today.d + ahead, 12, 0, 0); // a calendar day, by its noon
    if (isoWeekday(noon, "UTC") !== eve) continue;
    const day = new Date(noon);
    const at = zonedTime(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), 18, zone);
    if (at > after) return at;
  }
  throw new Error("no weekly prompt time found");
}

// Presets ----------------------------------------------------------------------------------------

/**
 * Fills what a preset stands for and the caller left out. The preset's occasion is a default, and
 * `mode` and `shape` too: anything the caller sent wins. "I've picked, who's in?" is shape D.
 * Without a preset the body comes back unchanged.
 */
export function applyPreset(body: CreateBody): CreateBody {
  switch (body.preset) {
    case "dinner":
      return { ...body, occasion: body.occasion ?? "dinner", mode: body.mode ?? "simple", shape: body.shape ?? "pick_place" };
    case "drinks":
      return { ...body, occasion: body.occasion ?? "drinks", mode: body.mode ?? "simple", shape: body.shape ?? "pick_place" };
    case "picked":
      return { ...body, mode: body.mode ?? "simple", shape: body.shape ?? "rsvp" };
    default:
      return body;
  }
}

// Repeat -----------------------------------------------------------------------------------------

interface SourcePlan {
  id: string;
  kind: string;
  status: string;
  title: string | null;
  occasion: string | null;
  crewId: string | null;
  cityId: string | null;
  areaId: string | null;
  mode: "simple" | "open";
  shape: "pick_place" | "pick_time" | "pick_both" | "rsvp";
  headCount: number | null;
  decidedPitchId: string | null;
}

/**
 * The Plan to repeat, if the caller is in it and it is over. A stranger sees "no such Plan".
 *
 * With `lock` (a create) the source row is locked until the transaction ends, so two members who
 * repeat the same Plan at once are taken one after the other: the second one sees the first one's
 * new Plan and is refused. Without it (the read-only draft) nothing is locked.
 *
 * A live repeat of the same Plan (`repeat_of_plan_id` set, status not over) refuses with 409; the
 * live Plan's id is in `issues` (path `livePlanId`) so the app can open it.
 */
async function loadSource(tx: Tx, planId: string, by: string, lock: boolean): Promise<SourcePlan> {
  const [p] = await tx<SourcePlan[]>`
    select p.id, p.kind, p.status, p.title, p.occasion, p.crew_id, p.city_id, p.area_id, p.mode, p.shape,
           p.head_count, p.decided_pitch_id
      from public.plans p
     where p.id = ${planId}
       and exists (select 1 from public.plan_members m where m.plan_id = p.id and m.user_id = ${by} and m.join_approved)
     ${lock ? tx`for update of p` : tx``}`;
  if (!p || p.kind !== "plan") throw notFound("No such Plan.");
  if (!(PAST_STATUSES as readonly string[]).includes(p.status))
    throw new ApiError(409, "conflict", "This Plan is still on. You can repeat it once it is over, or start your own from it.");
  // A separate statement, after the lock: it sees every repeat committed by a call that held the lock before us.
  const [live] = await tx<{ id: string; inLive: boolean }[]>`
    select l.id,
           exists (select 1 from public.plan_members lm where lm.plan_id = l.id and lm.user_id = ${by} and lm.join_approved) as "inLive"
      from public.plans l
     where l.repeat_of_plan_id = ${p.id} and l.status <> all(${PAST_STATUSES as unknown as string[]})
     order by l.created_at limit 1`;
  if (live) {
    // Only someone in the live repeat is told which Plan it is; others learn nothing about who went again.
    if (!live.inLive) throw new ApiError(409, "conflict", "This Plan has already been repeated and that one is still on.");
    throw new ApiError(409, "conflict", "This Plan has already been repeated and that one is still on. Open it instead.", undefined,
      [{ path: "livePlanId", message: live.id }]);
  }
  return p;
}

/** The place that won, if the Plan locked on a place. An event has no place to leave out. */
async function lastWinnerPlace(tx: Tx, source: SourcePlan): Promise<string | null> {
  if (!source.decidedPitchId) return null;
  const [r] = await tx<{ placeId: string | null }[]>`select place_id from public.pitches where id = ${source.decidedPitchId}`;
  return r?.placeId ?? null;
}

/**
 * The Crew to keep: it must still exist and the caller must still be in it. Someone who joined by the
 * Crew link (and does not own the Crew) may not start a Plan for the whole Crew, so for them the Crew is
 * not kept: the repeat falls back to the old Plan's people, each through `canInvite`.
 */
async function keptCrew(tx: Tx, crewId: string | null, by: string): Promise<string | null> {
  if (!crewId) return null;
  const [c] = await tx<{ id: string }[]>`
    select c.id from public.crews c join public.crew_members m on m.crew_id = c.id and m.user_id = ${by}
     where c.id = ${crewId} and c.deleted_at is null
       and (m.joined_via is distinct from 'link' or m.role = 'owner')`;
  return c?.id ?? null;
}

/**
 * "Same as last time": what the create screen is filled with. Only the caller's own view of a Plan
 * they are in. Guests are not carried over (no consent, no contact), and only people the caller may
 * invite today are listed (a block or a lost link is respected). With a Crew kept, the Crew is the
 * people, so no separate list.
 */
export async function buildRepeatDraft(tx: Tx, planId: string, by: string, opts: { lock?: boolean } = {}): Promise<RepeatDraft> {
  const source = await loadSource(tx, planId, by, opts.lock ?? false);
  const crewId = await keptCrew(tx, source.crewId, by);
  const lastWinnerPlaceId = await lastWinnerPlace(tx, source);

  let memberIds: string[] = [];
  if (!crewId) {
    const old = await tx<{ userId: string }[]>`
      select user_id from public.plan_members where plan_id = ${planId} and join_approved and user_id <> ${by}
       order by created_at, user_id`;
    for (const o of old) if (await canInvite(tx, by, o.userId)) memberIds.push(o.userId);
    memberIds = memberIds.slice(0, 39);
  }

  const limit = source.mode === "simple" ? SIMPLE_MAX : OPEN_MAX;
  // Shape D has one place, the host's. Suggest it so a repeat needs no `options` (one tap), if it still lists.
  const offered = source.shape === "rsvp"
    ? lastWinnerPlaceId && (await tx<{ id: string }[]>`select id from public.places where id = ${lastWinnerPlaceId} and listing_status = 'live'`).length > 0
      ? [lastWinnerPlaceId]
      : []
    : (await tx<{ placeId: string }[]>`
        select place_id from (
          select distinct on (p.place_id) p.place_id, p.created_at
            from public.pitches p join public.places pl on pl.id = p.place_id and pl.listing_status = 'live' and not private.place_rule_hidden(pl.id)
           where p.plan_id = ${planId} and p.status = 'active' and p.place_id is not null
             and p.place_id is distinct from ${lastWinnerPlaceId}::uuid
           order by p.place_id, p.created_at) x
         order by created_at, place_id limit ${limit}`)
        .map((r) => r.placeId);
  // Someone who said they are under 18 is not offered last time's 18+ places again.
  const adult = (await saidUnder18(tx, by)) ? await adultIds(tx, offered) : new Set<string>();
  const suggestedOptions = offered.filter((id) => !adult.has(id));

  return {
    repeatOfPlanId: source.id,
    title: source.title,
    occasion: (source.occasion ?? "dinner") as RepeatDraft["occasion"],
    crewId,
    cityId: source.cityId,
    areaId: source.areaId,
    mode: source.mode,
    shape: source.shape,
    headCount: source.headCount,
    memberIds,
    suggestedOptions,
    lastWinnerPlaceId,
  };
}

/**
 * Turns a repeat request into a full create body. What the caller sent wins; what they left out
 * comes from the old Plan. The place that won last time is dropped from `options` (except on shape D,
 * where the organiser's one place is the whole Plan and the host chose it). A body with no
 * `repeatOfPlanId` comes back as it was.
 */
export async function applyRepeat(
  tx: Tx,
  by: string,
  body: CreateBody,
): Promise<{ body: CreateBody; repeatOfPlanId: string | null }> {
  if (!body.repeatOfPlanId) return { body, repeatOfPlanId: null };
  const draft = await buildRepeatDraft(tx, body.repeatOfPlanId, by, { lock: true });
  const shape = body.shape ?? draft.shape;
  const merged: CreateBody = {
    ...body,
    title: body.title ?? draft.title ?? undefined,
    occasion: body.occasion ?? draft.occasion,
    mode: body.mode ?? draft.mode,
    shape,
  };
  // The Crew, area, city and head count only fill in when the caller left them out.
  if (!body.crewId && draft.crewId) merged.crewId = draft.crewId;
  if (!body.areaId && draft.areaId) merged.areaId = draft.areaId;
  if (!body.cityId && draft.cityId) merged.cityId = draft.cityId;
  if (body.headCount === undefined && draft.headCount != null) merged.headCount = draft.headCount;
  if (!body.memberIds && !merged.crewId && draft.memberIds.length > 0) merged.memberIds = draft.memberIds;
  if (body.options && shape !== "rsvp" && draft.lastWinnerPlaceId) {
    const fresh = body.options.filter((id) => id !== draft.lastWinnerPlaceId);
    // Only the last winner was sent: say so, rather than start a Plan with no places.
    if (fresh.length === 0 && body.options.length > 0)
      throw bad("Pick at least one place other than the one that won last time.", [{ path: "options", message: "only the last winner was sent" }]);
    merged.options = fresh;
  }
  // Shape D, no `options`: the host's one place from last time is the Plan.
  if (shape === "rsvp" && body.options === undefined && draft.suggestedOptions.length > 0) merged.options = draft.suggestedOptions;
  // A fresh vote: the repeat never carries votes, picks or slots of its own across.
  return { body: merged, repeatOfPlanId: draft.repeatOfPlanId };
}

// Weekly prompt (K23) ------------------------------------------------------------------------------

/**
 * Sets or clears the crew's weekly prompt timer for its usual day. Any timer still waiting is closed
 * as replaced. No usual day: no timer. The timer's `target_id` is the Crew's id, and its
 * `expected_version` carries the usual day it was set for, so a timer for an old day is ignored.
 */
export async function scheduleWeeklyPrompt(tx: Tx, crewId: string, usualDay: number | null): Promise<void> {
  await tx`update public.job_timers set fired_at = now(), result = 'replaced', updated_at = now()
            where target_id = ${crewId} and kind = 'weekly_prompt' and fired_at is null`;
  if (usualDay === null) return;
  const [c] = await tx<{ zone: string | null; now: number }[]>`
    select (select ci.time_zone from public.cities ci where ci.id = c.city_id) as zone,
           (extract(epoch from now()) * 1000)::float8 as now
      from public.crews c where c.id = ${crewId} and c.deleted_at is null`;
  if (!c) return;
  const due = nextWeeklyPrompt(usualDay, c.now, c.zone ?? "Africa/Nairobi");
  await tx`insert into public.job_timers (kind, target_id, due_at, expected_version)
           values ('weekly_prompt', ${crewId}, ${new Date(due)}, ${usualDay})`;
}

/**
 * K23 fired for a Crew: tell each member the evening before the usual day, then set next week's.
 * Nothing is sent when the Crew is gone, has no usual day now, or the timer was for another day (the
 * owner changed it since). Members only; never a web guest. The notice is crew-bound, not plan-bound.
 *
 * Type id: `crew_weekly_prompt`, from plg3n1's table (plan/G3-PARTS.md, notifications). Delivery and
 * its daily limits are plg3n1's.
 */
export async function weeklyPrompt(tx: Tx, crewId: string, expectedUsualDay: number | null): Promise<{ sent: number; next: boolean }> {
  const [c] = await tx<{ id: string; name: string; usualDay: number | null }[]>`
    select id, name, usual_day from public.crews where id = ${crewId} and deleted_at is null for update`;
  if (!c || c.usualDay === null) return { sent: 0, next: false };
  if (expectedUsualDay !== null && expectedUsualDay !== c.usualDay) return { sent: 0, next: false };
  // The timer that woke us (the sweep has closed it as queued) was due at 18:00 the evening before.
  // Six hours later it is the usual day, and "your usual day is tomorrow" is no longer true: skip this
  // week's send and still set next week's timer.
  const [woke] = await tx<{ late: boolean }[]>`
    select (now() >= due_at + interval '6 hours') as late from public.job_timers
     where target_id = ${c.id} and kind = 'weekly_prompt' and result = 'queued'
     order by fired_at desc limit 1`;
  if (woke?.late) {
    await scheduleWeeklyPrompt(tx, c.id, c.usualDay);
    return { sent: 0, next: true };
  }
  // The Crew's last finished Plan, so the app can open "repeat it" without searching for it.
  const [last] = await tx<{ id: string }[]>`
    select id from public.plans
     where crew_id = ${c.id} and kind = 'plan' and status = any(${PAST_STATUSES as unknown as string[]})
     order by created_at desc limit 1`;
  const sent = await tx`
    insert into public.notifications (user_id, type, payload)
    select m.user_id, 'crew_weekly_prompt', ${tx.json({ crewId: c.id, crewName: c.name, usualDay: c.usualDay, lastPlanId: last?.id ?? null })}
      from public.crew_members m join public.users u on u.id = m.user_id
     where m.crew_id = ${c.id} and u.kind = 'member' and u.status = 'active' and u.deleted_at is null
    returning user_id`;
  await scheduleWeeklyPrompt(tx, c.id, c.usualDay);
  return { sent: sent.length, next: true };
}
