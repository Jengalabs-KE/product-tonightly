/**
 * "I decide" (plan/25): the changes. The organiser asks about one place, changes the time or takes a
 * suggestion, and says "It's on". Guests suggest a time or a listed place (or type something:
 * i-decide-words.ts). Nobody votes, and nothing happens by itself at a cutoff.
 *
 * It is a group-loop Plan (createLoopPlan, Simple mode, one place): "It's on" is the same lock as
 * every other plan (lockLoop), so members get the same push, reminders and bookings after it.
 *
 * Every change locks the plan row first and carries the version it was made on (`rev`), so two people,
 * or one person with two phones, cannot overwrite each other without seeing it.
 */
import { randomUUID } from "node:crypto";
import { hourIn, IDECIDE_LENGTH_HOURS, type IDecideWhen } from "@tonightly/contracts";
import { refuseAdultTarget } from "../../lib/age";
import type { Tx } from "../../lib/db";
import { ApiError, bad, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { addLoopPitch } from "../pitches/routes";
import { liveBookings } from "./close";
import { isOpen, lockPlanRow, type PlanRow } from "./engine";
import { EVENT_DEFAULT_LENGTH_MS, loadCards } from "./from-request";
import { iDecideOf, iDecideOver, occasionFor, readIDecide, type IDecideMark, type IDecideRow, type StoredSuggestion } from "./i-decide-state";
import { deleteWords } from "./i-decide-words";
import { loadLoop, lockLoop, requireHost, settleLoop } from "./loop";
import { alertChange } from "./night";
import { readPlanView, requireMember, requireOrganiser } from "./read";
import { createLoopPlan } from "./routes";

const DAY_MS = 86_400_000;
/** As far ahead as a table can be asked for (move.ts). */
const MAX_AHEAD_MS = 90 * DAY_MS;
/** One suggestion per guest, and never more than a full plan could hold. */
const MAX_SUGGESTIONS = 40;

const stale = () => new ApiError(409, "conflict", "This plan changed while you were looking. Here is how it stands now.");
const past = () => bad("That time has passed. Pick a later one.");

/** Minutes the zone's clock is ahead of UTC at this instant. */
function offsetMin(at: number, zone: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(at)).map((x) => [x.type, x.value]),
  );
  return Math.round((Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!) - Math.floor(at / 60_000) * 60_000) / 60_000);
}

/** The instant a clock on the wall of the plan's city shows this day and time. */
export function instantOf(when: IDecideWhen, zone: string): Date {
  const [y, m, d] = when.day.split("-").map(Number) as [number, number, number];
  const [hh, mm] = when.time.split(":").map(Number) as [number, number];
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  // Twice, so a day on which the clocks change is read with the offset of the time itself.
  const first = wall - offsetMin(wall, zone) * 60_000;
  return new Date(wall - offsetMin(first, zone) * 60_000);
}

const dayOf = (at: Date, zone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);

async function clock(tx: Tx): Promise<number> {
  const [r] = await tx<{ now: number }[]>`select (extract(epoch from clock_timestamp()) * 1000)::float8 as now`;
  return r!.now;
}

function checkStart(start: Date, now: number): void {
  if (start.getTime() <= now) throw past();
  if (start.getTime() > now + MAX_AHEAD_MS) throw bad("Pick a day in the next 90 days.");
}

async function saveMark(tx: Tx, planId: string, mark: IDecideMark): Promise<void> {
  await tx`update public.plans set settings = jsonb_set(settings, '{i_decide}', ${tx.json(mark as never)}::jsonb), updated_at = now() where id = ${planId}`;
}

/** The plan and how it stands, locked; 404 on any other plan. */
async function lockIDecide(tx: Tx, planId: string, userId: string): Promise<{ row: PlanRow; now: IDecideRow }> {
  const row = await lockPlanRow(tx, planId, true);
  await requireMember(tx, planId, userId);
  const now = await readIDecide(tx, planId);
  if (!now) throw notFound("No such Plan.");
  return { row, now };
}

function requireGoing(s: IDecideRow): void {
  if (s.facts.phase === "off") throw new ApiError(409, "plan_closed", "This plan was called off.");
  if (s.facts.phase === "over") throw new ApiError(409, "plan_closed", "This plan is over. Start a new one.");
}

/** Asks the group about one place or event. Returns the plan's id. */
export async function createIDecide(
  tx: Tx, userId: string, body: { placeId?: string; eventId?: string; when?: IDecideWhen; showName: boolean },
): Promise<string> {
  const now = await clock(tx);
  const card = body.placeId ? { placeId: body.placeId } : { eventId: body.eventId! };
  // Refuses one that is over, closed or gone, in its own words.
  await loadCards(tx, [card], now, true);
  await refuseAdultTarget(tx, userId, card);
  const [at] = body.placeId
    ? await tx<{ cityId: string | null; zone: string | null; category: string | null; starts: Date | null; ends: Date | null }[]>`
        select p.city_id, c.time_zone as zone, p.category, null::timestamptz as starts, null::timestamptz as ends
          from public.places p left join public.cities c on c.id = p.city_id where p.id = ${body.placeId}`
    : await tx<{ cityId: string | null; zone: string | null; category: string | null; starts: Date | null; ends: Date | null }[]>`
        select e.city_id, coalesce(c.time_zone, e.time_zone) as zone, e.category, e.starts_at as starts, e.ends_at as ends
          from public.events e left join public.cities c on c.id = e.city_id where e.id = ${body.eventId!}`;
  if (!at) throw new ApiError(404, "not_listed", "That place or event isn't listed.");
  const zone = at.zone ?? "Africa/Nairobi";
  let start: Date;
  let end: Date;
  if (body.when) {
    start = instantOf(body.when, zone);
    end = new Date(start.getTime() + IDECIDE_LENGTH_HOURS * 3600_000);
  } else {
    // An event's own time; createLoopPlan reads it again from the event and has the last word.
    start = at.starts!;
    end = at.ends && at.ends > start ? at.ends : new Date(start.getTime() + EVENT_DEFAULT_LENGTH_MS);
    if (end.getTime() - start.getTime() > 18 * 3600_000) throw bad("This runs for days. Pick the day and the time.");
  }
  if (body.placeId || body.when) {
    // An event with its own time replaces `when`, so only a time that will be used is checked.
    const ownTime = at.starts !== null && !(at.ends && at.ends.getTime() - at.starts.getTime() > 18 * 3600_000);
    if (!ownTime) checkStart(start, now);
  }
  const request = { planDate: dayOf(start, zone), window: { start: start.toISOString(), end: end.toISOString() }, cards: [card] };
  return createLoopPlan(
    tx,
    userId,
    {
      occasion: occasionFor(body.placeId ? "place" : "event", at.category, hourIn((at.starts ?? start).toISOString(), zone)),
      planDate: request.planDate,
      proposedWindow: request.window,
      options: [body.placeId ?? body.eventId!],
      ...(at.cityId ? { cityId: at.cityId } : {}),
    },
    undefined,
    request,
    { showName: body.showName },
  );
}

/**
 * "It's on". The organiser's (or a co-organiser's) own word: no vote, no fit rule and no count can
 * stop it, but one thing: an 18+ place while they, or someone who is in, said they are under 18 (lockLoop). A second tap, from this phone or another, finds the plan on and changes nothing.
 * `rev` is left out by the older lock buttons of the app, which show the plan as it is.
 */
export async function sayItsOn(tx: Tx, planId: string, by: string, rev?: number): Promise<void> {
  const { row, now } = await lockIDecide(tx, planId, by);
  const loop = await loadLoop(tx, planId, { forUpdate: true });
  requireHost(loop, by);
  requireGoing(now);
  if (now.facts.phase === "on") return;
  if (now.facts.calledOff) throw new ApiError(409, "conflict", "This event was called off.");
  if (rev !== undefined && rev !== row.stateVersion) throw stale();
  if (!now.pitchId || now.facts.place.name === null)
    throw new ApiError(409, "conflict", "This place isn't listed any more. Take a suggestion, or ask again with another place.");
  const why = { code: "organiser_pick" as const, line: "The organiser said it's on." };
  await lockLoop(tx, loop, { pitchId: now.pitchId, reason: "organiser_pick", why, by },
    { status: "decided", placeId: now.pitchId, why, ranking: [], removed: [], organiserNotes: [] });
}

/**
 * A new start, before or after "It's on". The plan keeps its length. Nobody's answer is thrown away:
 * a yes from before is kept and shown as old until that person answers again.
 */
export async function changeStart(tx: Tx, row: PlanRow, s: IDecideRow, by: string, start: Date, length?: number): Promise<void> {
  requireGoing(s);
  if (s.facts.timeFixed) throw new ApiError(409, "conflict", "This plan's date and time come from the event, so they can't be changed.");
  if ((await liveBookings(tx, row.id)).length > 0)
    throw new ApiError(409, "conflict", "There is a booking on this plan. Cancel the booking first, then change the time.");
  const now = await clock(tx);
  checkStart(start, now);
  const was = Date.parse(s.facts.start);
  const end = new Date(start.getTime() + (length ?? Date.parse(s.facts.end) - was));
  if (start.getTime() === was && end.getTime() === Date.parse(s.facts.end)) return;
  const zone = s.facts.timeZone;
  const window = tx`tstzrange(${start}::timestamptz, ${end}::timestamptz, '[)')`;
  await tx`update public.plans set plan_date = ${dayOf(start, zone)}, proposed_window = ${window},
             agreed_window = case when agreed_window is null then null else ${window} end,
             state_version = state_version + 1, updated_at = now() where id = ${row.id}`;
  // "Still coming?" and the reminders were about the old time, as when a plan moves to another day.
  await tx`delete from public.plan_reminders_sent where plan_id = ${row.id}`;
  await tx`delete from public.plan_still_coming where plan_id = ${row.id}`;
  await tx`delete from public.plan_guest_still_coming where plan_id = ${row.id}`;
  await saveMark(tx, row.id, { ...s.mark, changed: { what: "time", at: new Date(now).toISOString(), rev: row.stateVersion + 1 } });
  await tx`insert into public.plan_changes (plan_id, what, by_user, summary) values (${row.id}, 'time', ${by}, 'The organiser changed the time.')`;
  await settleLoop(tx, row.id);
  await alertChange(tx, row.id, "time", by);
}

/** The app's older time routes (PATCH /plans/:planId, POST .../window) on an "I decide" plan. */
export async function changeWindow(tx: Tx, row: PlanRow, by: string, w: { start: string; end: string }): Promise<void> {
  const s = await readIDecide(tx, row.id);
  if (!s) throw notFound("No such Plan.");
  await changeStart(tx, row, s, by, new Date(w.start), Date.parse(w.end) - Date.parse(w.start));
}

/** Uses a guest's suggestion. The guest still says yes themselves: a suggestion is not an answer. */
async function takeSuggestion(tx: Tx, planId: string, by: string, suggestionId: string, rev: number): Promise<void> {
  const { row, now: s } = await lockIDecide(tx, planId, by);
  await requireOrganiser(tx, row, by);
  requireGoing(s);
  if (rev !== row.stateVersion) throw stale();
  if (!isOpen(row.status)) throw new ApiError(409, "plan_closed", "It's on already. You can still change the time.");
  const pick = s.suggestions.find((x) => x.id === suggestionId);
  if (!pick) throw new ApiError(404, "not_found", "That suggestion is gone.");
  const rest = { ...s.mark, suggestions: s.mark.suggestions.filter((x) => x.id !== suggestionId) };
  if (pick.start !== null) {
    await changeStart(tx, row, { ...s, mark: rest }, by, new Date(pick.start));
    return;
  }
  await changePlace(tx, row, { ...s, mark: rest }, by, pick.placeId!);
}

/** Another listed place, before "It's on". The time stays; answers are kept and shown as old, as with a new time. */
async function changePlace(tx: Tx, row: PlanRow, s: IDecideRow, by: string, placeId: string): Promise<void> {
  const planId = row.id;
  await refuseAdultTarget(tx, by, { placeId });
  await tx`update public.pitches set status = 'withdrawn', updated_at = now() where plan_id = ${planId} and status = 'active'`;
  await tx`delete from public.votes where plan_id = ${planId}`;
  await addLoopPitch(tx, planId, by, { placeId, source: "search" });
  const [to] = await tx<{ category: string | null }[]>`select category from public.places where id = ${placeId}`;
  // The event is not the plan any more, so its time no longer holds the plan.
  await tx`update public.plans set settings = settings - 'time_from_event', state_version = state_version + 1,
             occasion = ${occasionFor("place", to?.category ?? null, hourIn(s.facts.start, s.facts.timeZone))}, updated_at = now() where id = ${planId}`;
  await saveMark(tx, planId, { ...s.mark, changed: { what: "place", at: new Date(await clock(tx)).toISOString(), rev: row.stateVersion + 1 } });
  await tx`insert into public.plan_changes (plan_id, what, by_user, summary) values (${planId}, 'place', ${by}, 'The organiser changed the place.')`;
  await settleLoop(tx, planId);
  await alertChange(tx, planId, "place", by);
}

/** A place this plan can move to: another one, listed, in the plan's own city, and open then. */
async function requirePlace(tx: Tx, s: IDecideRow, placeId: string): Promise<void> {
  if (placeId === s.placeId) throw bad("That is the place already. Pick another.");
  const [pl] = await tx<{ live: boolean; cityId: string | null }[]>`select private.place_is_live(id) as live, city_id from public.places where id = ${placeId}`;
  if (!pl?.live) throw new ApiError(404, "not_listed", "That place isn't listed.");
  // The plan's times are read in its own city.
  if (s.cityId !== null && pl.cityId !== s.cityId) throw bad("That place is in another city. Pick one nearer.");
  await loadCards(tx, [{ placeId }], await clock(tx), true);
}

/**
 * A guest's suggestion. The caller holds the plan and guest rows and has checked the token. One per
 * guest: a new one takes the place of the last, picked or typed.
 */
export async function suggest(tx: Tx, planId: string, guestId: string, body: { when?: IDecideWhen; placeId?: string }): Promise<void> {
  const s = await readIDecide(tx, planId);
  if (!s) throw new ApiError(409, "conflict", "This plan takes no suggestions here.");
  if (s.facts.phase === "over" || s.facts.phase === "off") throw iDecideOver();
  if (s.facts.phase === "on") throw new ApiError(409, "plan_closed", "It's on, so suggestions are closed.");
  const next: StoredSuggestion = { id: randomUUID(), guest_id: guestId };
  if (body.when) {
    if (s.facts.timeFixed) throw new ApiError(409, "conflict", "The event sets the time. You can suggest another place.");
    const start = instantOf(body.when, s.facts.timeZone);
    checkStart(start, await clock(tx));
    if (start.getTime() === Date.parse(s.facts.start)) throw bad("That is the time already. Pick another.");
    next.start = start.toISOString();
  } else {
    await requirePlace(tx, s, body.placeId!);
    next.place_id = body.placeId!;
  }
  // Suggestions of guests who were removed go here too.
  const on = new Set(s.people.map((p) => p.id));
  const others = s.mark.suggestions.filter((x) => x.guest_id !== guestId && on.has(x.guest_id));
  if (others.length >= MAX_SUGGESTIONS) throw new ApiError(409, "conflict", "This plan has all the suggestions it can take.");
  await saveMark(tx, planId, { ...s.mark, suggestions: [...others, next] });
  await deleteWords(tx, guestId);
}

/** An answer to a question that has since changed is not an answer to this one (plan/25). */
export function requireSeen(row: { settings: unknown }, rev: number | undefined): void {
  const changed = iDecideOf(row)?.changed;
  if (rev !== undefined && changed && rev < changed.rev)
    throw new ApiError(409, "conflict", changed.what === "time" ? "The time has just changed. Have a look, then answer." : "The place has just changed. Have a look, then answer.");
}

export const iDecideHandlers: Handlers = {
  createIDecide: handler("createIDecide", async ({ deps, user, body }) => {
    if (!deps.config.iDecide) throw notFound("We couldn't find that.");
    const id = await deps.db.service(user.userId, (tx) => createIDecide(tx, user.userId, body));
    return readPlanView(deps, id, user.userId);
  }),
  confirmIDecide: handler("confirmIDecide", async ({ deps, user, params, body }) => {
    await deps.db.service(user.userId, (tx) => sayItsOn(tx, params.planId, user.userId, body.rev));
    return readPlanView(deps, params.planId, user.userId);
  }),
  changeIDecideTime: handler("changeIDecideTime", async ({ deps, user, params, body }) => {
    await deps.db.service(user.userId, async (tx) => {
      const { row, now } = await lockIDecide(tx, params.planId, user.userId);
      await requireOrganiser(tx, row, user.userId);
      requireGoing(now);
      if (body.rev !== row.stateVersion) throw stale();
      await changeStart(tx, row, now, user.userId, instantOf(body.when, now.facts.timeZone));
    });
    return readPlanView(deps, params.planId, user.userId);
  }),
  changeIDecidePlace: handler("changeIDecidePlace", async ({ deps, user, params, body }) => {
    await deps.db.service(user.userId, async (tx) => {
      const { row, now } = await lockIDecide(tx, params.planId, user.userId);
      await requireOrganiser(tx, row, user.userId);
      requireGoing(now);
      if (body.rev !== row.stateVersion) throw stale();
      if (!isOpen(row.status)) throw new ApiError(409, "plan_closed", "It's on already. You can still change the time.");
      await requirePlace(tx, now, body.placeId);
      await changePlace(tx, row, now, user.userId, body.placeId);
    });
    return readPlanView(deps, params.planId, user.userId);
  }),
  takeIDecideSuggestion: handler("takeIDecideSuggestion", async ({ deps, user, params, body }) => {
    await deps.db.service(user.userId, (tx) => takeSuggestion(tx, params.planId, user.userId, params.suggestionId, body.rev));
    return readPlanView(deps, params.planId, user.userId);
  }),
};
