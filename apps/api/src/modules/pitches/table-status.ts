/**
 * The table status on a suggestion (plan/17 T44). It says only what the data holds: a request for
 * this plan that has no yes yet, or that the place is normally open at the plan's time. Nothing here
 * knows whether a table is free, so no status says one is.
 */
import { openFor } from "@tonightly/huddle-engine";
import type { z } from "zod";
import type { TableStatus } from "@tonightly/contracts";
import type { Tx } from "../../lib/db";
import { lockPlanRow, openingAround } from "../plans/engine";
import { membership } from "../plans/read";

export type Status = z.infer<typeof TableStatus>;

/** A request that went to the venue and has no table yet. Not handed_off: the organiser was given the
 * means to ask, and nothing records that they did. */
const ASKED = ["sent", "delivered", "read", "waiting", "followed_up", "clarifying", "needs_info", "counter_offered",
  "deposit_info", "human_review"];
/** The venue said yes or is holding: the booking screen says so, the suggestion says nothing. */
const HAS_TABLE = ["confirmed", "held", "completed"];
/** A request nobody closed stops counting this long after the time asked for. */
const STALE_AFTER_MS = 2 * 3600_000;

export function tableStatus(input: {
  bookings: { state: string; requestedSlot: Date }[];
  hours: unknown;
  /** `places.status`. */
  placeStatus: string;
  zone: string;
  window: { start: number; end: number } | undefined;
  now: number;
}): Status | undefined {
  const { bookings, hours, placeStatus, zone, window, now } = input;
  const live = bookings.filter((b) => b.requestedSlot.getTime() > now - STALE_AFTER_MS);
  if (live.some((b) => HAS_TABLE.includes(b.state))) return undefined;
  if (live.some((b) => ASKED.includes(b.state))) return "asked_venue";
  if (placeStatus === "closed_temporarily" || placeStatus === "closed_permanently") return "unknown";
  const opening = window ? openingAround(hours, zone, window) : undefined;
  return opening && openFor(opening, window!) ? "typical_hours" : "unknown";
}

/** Adds the status to each listed place, for an approved member of the plan; booking facts are theirs only. */
export async function withTableStatus<T extends { placeId: string | null; target: object | null }>(
  tx: Tx,
  planId: string,
  userId: string,
  pitches: T[],
): Promise<(T & { tableStatus?: Status })[]> {
  const ids = pitches.flatMap((p) => (p.placeId && p.target ? [p.placeId] : []));
  if (ids.length === 0 || !(await membership(tx, planId, userId))?.joinApproved) return pitches;
  const row = await lockPlanRow(tx, planId, false);
  const [start, end] = row.aStart && row.aEnd ? [row.aStart, row.aEnd] : [row.wStart, row.wEnd];
  const window = start && end ? { start: start.getTime(), end: end.getTime() } : undefined;
  const places = await tx<{ id: string; hours: unknown; status: string }[]>`select id, hours, status from public.places where id = any(${ids}::uuid[])`;
  const bookings = await tx<{ placeId: string; state: string; requestedSlot: Date }[]>`
    select place_id, state, coalesce(confirmed_slot, requested_slot) as requested_slot
      from public.bookings where plan_id = ${planId} and place_id = any(${ids}::uuid[])`;
  const now = Date.now();
  return pitches.map((p) => {
    const place = p.target ? places.find((x) => x.id === p.placeId) : undefined;
    if (!place) return p;
    const status = tableStatus({
      bookings: bookings.filter((b) => b.placeId === place.id),
      hours: place.hours,
      placeStatus: place.status,
      zone: row.timeZone ?? "Africa/Nairobi",
      window,
      now,
    });
    return status ? { ...p, tableStatus: status } : p;
  });
}
