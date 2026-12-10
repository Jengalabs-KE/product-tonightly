/**
 * pbp63: a plan from one item ("Plan this"). The phone sends a request with one card (pbp62's
 * `createPlan`), and the card is the first pitch. An event also says when: the plan takes the event's
 * date and time, whatever was sent, and they cannot be changed afterwards.
 *
 * An event longer than the longest window (a fair that runs for days) has no one time. The day and
 * window sent are kept when they fall inside its run, and are fixed from then on.
 *
 * "Plan this" on an event sets `settings.time_from_event`. A plan made from several cards, or from a
 * place, does not, and keeps its time open to change.
 */
import type { PlanRequestInput } from "@tonightly/contracts";
import type { Tx } from "../../lib/db";
import { ApiError, bad } from "../../lib/errors";
import type { PlanRow } from "./engine";
import { EVENT_DEFAULT_LENGTH_MS, loadCards } from "./from-request";

/** The longest time window a plan can have. */
export const MAX_WINDOW_HOURS = 18;

export interface EventTime {
  eventId: string;
  /** The event's city: the plan's days and times are read in it. */
  cityId: string | null;
  planDate: string;
  window: { start: string; end: string };
}

/** The day ("2026-12-12") a moment falls on in a time zone. */
const dayIn = (at: Date, zone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);

/**
 * The date and time a one-event request must have, or null when the request is not one event. A
 * single item that is gone or over is refused here, in its own words.
 */
export async function timeFromEvent(tx: Tx, request: PlanRequestInput, shape: string, nowMs: number): Promise<EventTime | null> {
  if (request.cards.length !== 1) return null;
  await loadCards(tx, request.cards, nowMs, true);
  const eventId = request.cards[0]!.eventId;
  if (!eventId) return null;
  if (shape === "pick_time" || shape === "pick_both") throw bad("An event has its own time, so there is no \"when?\" to vote on.");
  const [e] = await tx<{ title: string; status: string; startsAt: Date; endsAt: Date | null; cityId: string | null; timeZone: string | null }[]>`
    select e.title, e.status, e.starts_at, e.ends_at, e.city_id, c.time_zone
      from public.events e left join public.cities c on c.id = e.city_id
     where e.id = ${eventId}`;
  if (e!.status === "postponed") throw new ApiError(409, "conflict", `${e!.title} was postponed, so there is no date to plan yet.`);
  const start = e!.startsAt.getTime();
  const end = e!.endsAt && e!.endsAt.getTime() > start ? e!.endsAt.getTime() : start + EVENT_DEFAULT_LENGTH_MS;
  if (end - start > MAX_WINDOW_HOURS * 3600_000) {
    if (Date.parse(request.window.start) >= end || Date.parse(request.window.end) <= start)
      throw new ApiError(409, "conflict", `${e!.title} isn't on at that time. Pick a day while it runs.`);
    return { eventId, cityId: e!.cityId, planDate: request.planDate, window: request.window };
  }
  return {
    eventId,
    cityId: e!.cityId,
    planDate: dayIn(e!.startsAt, e!.timeZone ?? "Africa/Nairobi"),
    window: { start: new Date(start).toISOString(), end: new Date(end).toISOString() },
  };
}

/** Refuses a new time on a plan whose time is the event's. Sending the same time again is not a change. */
export function requireSameTime(row: PlanRow, window: { start: string; end: string }): void {
  if (typeof row.settings.time_from_event !== "string") return;
  if (row.wStart?.getTime() === Date.parse(window.start) && row.wEnd?.getTime() === Date.parse(window.end)) return;
  throw new ApiError(409, "conflict", "This plan's date and time come from the event, so they can't be changed.");
}
