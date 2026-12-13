/**
 * ps34 T45: who may book, and which venues Plansy may ask for a table. Pure rules; the server reads the counts
 * from the database and enforces the answer (apps/api/src/modules/bookings/self/trust.ts).
 *
 * B1  An organiser holds at most `maxOpenBookings` tables at once across their other plans: a request still on
 *     the go, or a confirmed table that has not happened yet. A new one past that is refused.
 * B2  Each no-show the venue reports counts against the organiser for `noShowWindowMs`. At `noShowWalkInOnlyAt`
 *     they may only walk in (no table held for them); at `noShowBlockAt` they may not record a booking at all.
 * B3  A venue's reply record is counted from the requests sent to it: how many it answered and how fast
 *     (the median). With fewer than `venueMinAsked` requests the record is "new" and the venue stays bookable.
 * B4  A venue is bookable by Plansy (the agent sends the request) when it answers at least `bookableReplyRate`
 *     of requests with a median reply inside `bookableMedianReplyMs`. Otherwise the line says "Call them
 *     yourself" and the agent goes to the next best place instead of waiting.
 */

export const BOOKING_TRUST = {
  maxOpenBookings: 2,
  noShowWindowMs: 90 * 24 * 3600_000,
  noShowWalkInOnlyAt: 2,
  noShowBlockAt: 3,
  venueMinAsked: 3,
  bookableReplyRate: 0.6,
  bookableMedianReplyMs: 45 * 60_000,
} as const;

export interface OrganiserRecord {
  /** Tables held on the organiser's other plans (B1). */
  openBookings: number;
  /** No-shows reported inside the window (B2). */
  noShows: number;
}

export type BookingRefusal = "too_many_open" | "no_shows_walk_in_only" | "no_shows_blocked";

export type MayBook = { ok: true } | { ok: false; reason: BookingRefusal; message: string };

/** B1 and B2. `walkIn` is true when the organiser is recording a walk-in (no table is held for them). */
export function mayBook(r: OrganiserRecord, walkIn: boolean): MayBook {
  if (r.noShows >= BOOKING_TRUST.noShowBlockAt)
    return { ok: false, reason: "no_shows_blocked", message: `${r.noShows} no-shows in the last 90 days: bookings are paused for now.` };
  if (r.openBookings >= BOOKING_TRUST.maxOpenBookings)
    return { ok: false, reason: "too_many_open", message: `You already hold ${r.openBookings} tables on other plans. Free one first.` };
  if (!walkIn && r.noShows >= BOOKING_TRUST.noShowWalkInOnlyAt)
    return { ok: false, reason: "no_shows_walk_in_only", message: `${r.noShows} no-shows in the last 90 days: walk in for now, no table is held.` };
  return { ok: true };
}

/** One request sent to a venue: when it went, and when the venue first answered (null: no answer). */
export interface VenueAsk {
  sentAt: Date;
  repliedAt: Date | null;
}

export interface VenueRecord {
  asked: number;
  replied: number;
  /** 0..1, null when nothing was asked. */
  replyRate: number | null;
  /** Median minutes to the first answer, null when nothing was answered. */
  medianReplyMin: number | null;
  /** B3: under `venueMinAsked` requests. */
  isNew: boolean;
  /** B4. */
  bookable: boolean;
  /** The line under the place: what the record means to the organiser. */
  line: string;
}

function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** B3 and B4. */
export function venueRecord(asks: readonly VenueAsk[]): VenueRecord {
  const asked = asks.length;
  const waits = asks.filter((a) => a.repliedAt).map((a) => a.repliedAt!.getTime() - a.sentAt.getTime());
  const replied = waits.length;
  const replyRate = asked ? replied / asked : null;
  const med = median(waits);
  const medianReplyMin = med === null ? null : Math.round(med / 60_000);
  const isNew = asked < BOOKING_TRUST.venueMinAsked;
  const bookable = isNew || ((replyRate ?? 0) >= BOOKING_TRUST.bookableReplyRate && med !== null && med <= BOOKING_TRUST.bookableMedianReplyMs);
  const usually = medianReplyMin === null ? "" : medianReplyMin < 1 ? "usually within a minute" : `usually in ${medianReplyMin} min`;
  let line: string;
  if (isNew) line = "Plansy can ask for a table here. New to Plansy: no reply record yet.";
  else if (bookable) line = `Plansy can ask for a table here. Answers ${replied} of ${asked} requests, ${usually}.`;
  else if (replied === 0) line = `Call them yourself: they have not answered any of ${asked} requests.`;
  else line = `Call them yourself: they answer ${replied} of ${asked} requests, ${usually}.`;
  return { asked, replied, replyRate, medianReplyMin, isNew, bookable, line };
}
