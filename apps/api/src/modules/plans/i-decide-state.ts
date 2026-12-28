/**
 * "I decide" (plan/25): what the plan is now, and what each reader sees of it. A group-loop Plan in
 * Simple mode with one place is one of these when its settings carry `i_decide`. No new table: the
 * marker keeps the organiser's yes to showing their name, the last change, and one suggestion per
 * guest (a time or a listed place). What a guest types is not in the marker, because others on the plan
 * can read its settings: it has its own table and its own file, i-decide-words.ts.
 *
 * Everything here runs with the service key and only reads. The changes are in i-decide.ts.
 */
import {
  hourIn, wallpaperFor, type GuestIDecide, type IDecideChange, type IDecideFacts, type IDecideSuggestion, type IDecideView, type Occasion,
} from "@tonightly/contracts";
import type { z } from "zod";
import type { Tx } from "../../lib/db";
import { ApiError } from "../../lib/errors";
import { blockedWith } from "../blocks/between";
import { bookedWindow, toldWindow } from "./booked-time";
import { closedIn } from "./engine";

export interface StoredSuggestion {
  id: string;
  guest_id: string;
  start?: string;
  place_id?: string;
}

export interface IDecideMark {
  show_name: boolean;
  /** The last change to the time or the place: `rev` is the plan's version from then on. */
  changed?: { what: IDecideChange; at: string; rev: number };
  suggestions: StoredSuggestion[];
}

/**
 * How long after its end a called-off plan's page can still be read. Any other plan expires two days after
 * its start time, and the link ends with it. A plan that happened keeps its page.
 */
export const READABLE_AFTER_END_MS = 48 * 3600_000;

type WithSettings = { settings: unknown };

export function iDecideOf(row: WithSettings): IDecideMark | null {
  const m = (row.settings as Record<string, unknown> | undefined)?.i_decide as Partial<IDecideMark> | undefined;
  if (typeof m !== "object" || m === null) return null;
  return { show_name: m.show_name === true, ...(m.changed ? { changed: m.changed } : {}), suggestions: Array.isArray(m.suggestions) ? m.suggestions : [] };
}

export const isIDecide = (row: WithSettings): boolean => iDecideOf(row) !== null;

/** Refuses what an "I decide" plan does not have: a vote, a list of places, a cutoff. */
export function noVoteHere(row: WithSettings): void {
  if (isIDecide(row)) throw new ApiError(409, "conflict", "The organiser decides this one, so there is no vote and no list of places.");
}

export const iDecideOver = () => new ApiError(409, "plan_closed", "This plan is over. Answers are closed.");

/** An "I decide" plan takes no answer once its time has passed; nothing else closes it then. */
export function requireTime(row: WithSettings, end: Date | number | null): void {
  if (isIDecide(row) && end !== null && Number(end) <= Date.now()) throw iDecideOver();
}

/** The same for a signed-in person's answer: a confirmed table can run past the plan's own end. Service key only. */
export async function requireToldTime(tx: Tx, row: WithSettings & { id: string; aEnd: Date | null; wEnd: Date | null }): Promise<void> {
  if (!isIDecide(row)) return;
  requireTime(row, (await bookedWindow(tx, row.id))?.end ?? row.aEnd ?? row.wEnd);
}

export interface IDecideRow {
  mark: IDecideMark;
  facts: IDecideFacts;
  organiserId: string | null;
  coOrganiserId: string | null;
  /** The one place or event, or null when it was taken off. */
  pitchId: string | null;
  placeId: string | null;
  cityId: string | null;
  people: { id: string; guest: boolean; name: string | null; state: "invited" | "in" | "out"; beforeChange: boolean }[];
  full: boolean;
  suggestions: (IDecideSuggestion & { guestId: string; placeId: string | null })[];
}

const DECIDED = ["locked", "booking", "booked"];

/** Closed at the plan's time by the hours we hold, or marked closed. An event sets its own time, so only a place is checked. */
async function closedNow(tx: Tx, p: { placeId: string | null; placeStatus: string | null; start: Date; end: Date }): Promise<IDecideFacts["closed"]> {
  if (!p.placeId) return undefined;
  if (p.placeStatus === "closed_permanently" || p.placeStatus === "closed_temporarily") return "all";
  return (await closedIn(tx, [p.placeId], { start: p.start.getTime(), end: p.end.getTime() })).get(p.placeId);
}

/** Null on any other plan. Times are read against the server's clock. */
export async function readIDecide(tx: Tx, planId: string): Promise<IDecideRow | null> {
  const [p] = await tx<{
    status: string; stateVersion: number; settings: Record<string, unknown>; organiserId: string | null; coOrganiserId: string | null; maxMembers: number;
    start: Date | null; end: Date | null; now: Date; timeZone: string | null; cityId: string | null;
    pitchId: string | null; placeId: string | null; placeStatus: string | null; eventId: string | null; eventStatus: string | null; name: string | null; category: string | null; subcategory: string | null; area: string | null;
  }[]>`
    select p.status, p.state_version, p.settings, p.organiser_id, p.co_organiser_id, p.max_members, p.city_id, c.time_zone, now() as now,
           lower(${toldWindow(tx, "p")}) as start, upper(${toldWindow(tx, "p")}) as "end",
           x.id as pitch_id, x.place_id, pl.status as place_status, x.event_id, ev.status as event_status, coalesce(pl.name, ev.title) as name, coalesce(pl.category, ev.category) as category,
           pl.subcategory, coalesce(pl.locality, evp.locality) as area
      from public.plans p
      left join public.cities c on c.id = p.city_id
      left join lateral (select id, place_id, event_id from public.pitches
                          where plan_id = p.id and status = 'active' order by created_at desc, id limit 1) x on true
      left join public.places pl on pl.id = x.place_id and private.place_is_live(pl.id)
      left join public.events ev on ev.id = x.event_id and private.event_is_live(ev.id)
      left join public.places evp on evp.id = ev.place_id and private.place_is_live(evp.id)
     where p.id = ${planId}`;
  const mark = p ? iDecideOf(p) : null;
  if (!p || !mark || !p.start || !p.end) return null;
  const changedAt = mark.changed ? Date.parse(mark.changed.at) : null;
  const rows = await tx<{ id: string; guest: boolean; name: string | null; state: "invited" | "in" | "maybe" | "out"; at: Date }[]>`
    select m.user_id as id, false as guest, u.first_name as name, m.state, coalesce(m.answered_at, m.created_at) as at, m.created_at as joined
      from public.plan_members m left join public.users u on u.id = m.user_id where m.plan_id = ${planId} and m.join_approved
    union all
    select g.id, true, g.first_name, g.state, coalesce(g.answered_at, g.created_at), g.created_at
      from public.plan_guests g where g.plan_id = ${planId} and g.join_approved
     order by joined, id`;
  const people = rows.map((r) => ({
    id: r.id, guest: r.guest, name: r.name,
    state: r.state === "maybe" ? ("invited" as const) : r.state,
    // The organiser made the change, so their own yes is never old.
    beforeChange: changedAt !== null && r.state !== "invited" && r.state !== "maybe" && r.id !== p.organiserId && r.at.getTime() < changedAt,
  }));
  const now = p.now.getTime();
  const phase = p.status === "cancelled" ? "off"
    : p.status === "happened" || p.status === "expired" || p.end.getTime() <= now ? "over"
    : DECIDED.includes(p.status) ? "on" : "asking";
  const timeZone = p.timeZone ?? "Africa/Nairobi";
  const kind = p.eventId ? "event" as const : "place" as const;
  const start = p.start.toISOString();

  // By person, not only by guest: a guest who has since joined as themself keeps their suggestion (guest-place.ts).
  const byGuest = new Map(rows.map((r) => [r.id, r.name ?? "Guest"]));
  const kept = mark.suggestions.filter((s) => byGuest.has(s.guest_id));
  const placeIds = kept.flatMap((s) => (s.place_id ? [s.place_id] : []));
  const placeNames = new Map(placeIds.length === 0 ? [] : (await tx<{ id: string; name: string }[]>`
    select id, name from public.places where id = any(${placeIds}::uuid[]) and private.place_is_live(id)`).map((r) => [r.id, r.name] as const));
  // One that can no longer be taken (its time has gone by, its place is off the list) is not shown.
  const suggestions = kept
    .map((s) => ({ id: s.id, by: byGuest.get(s.guest_id)!, guestId: s.guest_id, start: s.start ?? null, placeId: s.place_id ?? null, placeName: s.place_id ? placeNames.get(s.place_id) ?? null : null }))
    .filter((s) => (s.start !== null ? Date.parse(s.start) > now && s.start !== start : s.placeName !== null && s.placeId !== p.placeId));

  const closed = (phase === "asking" || phase === "on") && p.name !== null ? await closedNow(tx, { ...p, start: p.start, end: p.end }) : undefined;

  return {
    mark,
    organiserId: p.organiserId,
    coOrganiserId: p.coOrganiserId,
    pitchId: p.pitchId,
    placeId: p.placeId,
    cityId: p.cityId,
    people,
    full: people.filter((x) => x.state !== "out").length >= p.maxMembers,
    suggestions,
    facts: {
      phase,
      rev: p.stateVersion,
      place: { name: p.name, area: p.area, kind },
      start,
      end: p.end.toISOString(),
      timeZone,
      timeFixed: typeof p.settings.time_from_event === "string",
      wallpaper: wallpaperFor({ kind, category: p.category, subcategory: p.subcategory, hour: hourIn(start, timeZone) }),
      inCount: people.filter((x) => x.state === "in" && !x.beforeChange).length,
      inBeforeChange: people.filter((x) => x.state === "in" && x.beforeChange).length,
      changed: mark.changed?.what ?? null,
      ...(closed ? { closed } : {}),
      ...((phase === "asking" || phase === "on") && p.eventStatus === "cancelled" ? { calledOff: true } : {}),
    },
  };
}

const shown = (s: IDecideRow["suggestions"][number]): IDecideSuggestion => ({ id: s.id, by: s.by, start: s.start, placeName: s.placeName });

/** The block on `plan.loop`. Names and suggestions go to the organiser (and a co-organiser) only. */
export async function iDecideView(tx: Tx, planId: string, callerId: string): Promise<IDecideView | null> {
  const r = await readIDecide(tx, planId);
  if (!r) return null;
  const host = callerId === r.organiserId || callerId === r.coOrganiserId;
  const across = host ? await blockedWith(tx, callerId, r.people.filter((p) => !p.guest).map((p) => p.id)) : new Set<string>();
  return {
    ...r.facts,
    showName: r.mark.show_name,
    people: host ? r.people.map((p) => ({ name: (across.has(p.id) ? null : p.name) ?? "Someone", state: p.state, you: p.id === callerId, beforeChange: p.beforeChange })) : null,
    suggestions: host ? r.suggestions.map(shown) : null,
  };
}

/** The block on the guest card. */
export function guestIDecide(r: IDecideRow, guestId: string | null): GuestIDecide {
  const me = guestId === null ? undefined : r.people.find((p) => p.id === guestId);
  const mine = guestId === null ? undefined : r.suggestions.find((s) => s.guestId === guestId);
  return { ...r.facts, askAgain: me?.beforeChange === true, full: r.full, mySuggestion: mine ? shown(mine) : null };
}

/** The word for the plan in lists and messages ("dinner", "drinks"), from the kind of place and the hour. */
export function occasionFor(kind: "place" | "event", category: string | null, hour: number): z.infer<typeof Occasion> {
  if (kind === "event" || category === "events") return "event";
  if (category === "nightlife") return "night_out";
  if (category === "drinks") return "drinks";
  if (hour >= 5 && hour < 11) return "breakfast";
  if (hour >= 11 && hour < 16) return "lunch";
  if (hour >= 16 && hour < 18) return "coffee";
  return "dinner";
}
