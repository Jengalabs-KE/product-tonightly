/**
 * The guest-token contract for the guest plan page (guest page v2).
 *
 * A guest is someone with no app and no account. They get a browser token the first time they say
 * "I'm in" (a light guest, G2: `plan_guests` with a hashed token). The token lives in an httpOnly
 * cookie set by this site; this site's own routes (`/guest-api/<code>/...`) pass it on to the API.
 *
 * The API's routes are in `packages/contracts/src/guests.ts` (built in `apps/api/src/modules/guests`).
 * The shape of the card is `private.guest_plan_card` of the G2 schema (supabase migration 20261203140000),
 * widened with the few fields the v2 screens need (title, area, option details, the winner).
 *
 *   GET  /guest/plans/:linkCode                 header x-guest-token (optional)  -> GuestCard
 *   POST /guest/plans/:linkCode/join            { firstName? }                   -> { token, card }
 *   PUT  /guest/plans/:linkCode/vote            { pitchId, value }               -> GuestCard
 *   PUT  /guest/plans/:linkCode/answer          { state: "in" | "out" }          -> GuestCard
 *   PUT  /guest/plans/:linkCode/name            { firstName }                    -> GuestCard
 *   GET  /guest/plans/:linkCode/spots?q=        listed places by name            -> { spots }
 *   POST /guest/plans/:linkCode/pitches         { placeId } or { eventId }       -> GuestCard
 *   POST /guest/plans/:linkCode/suggest         { when } or { placeId }          -> GuestCard ("I decide")
 *   POST /guest/plans/:linkCode/words           { text }                         -> GuestCard ("I decide", own words)
 *   DELETE /guest/plans/:linkCode/words                                          -> GuestCard
 *   POST /guest/plans/:linkCode/ask             { question }                     -> AskAnswer
 *
 * Every call after join carries `x-guest-token`. Errors are `{ error: { code, message } }`:
 *   404 link_gone           the link never existed, was reset, switched off, or the plan ended
 *   401 guest_token_invalid the token is not a guest of this plan (reset, removed, wrong plan)
 *   409 plan_closed         the plan is locked or ended: no more votes
 *   400 bad_request         a malformed body
 * Rules the API keeps (and the local mock copies): a vote of In also marks the guest as in; in Simple
 * mode "In" on an option is the guest's pick and moves it from any other option; a guest's vote is
 * In, Maybe or Pass only; totals per option are shown only after the guest's own vote; names appear
 * only for a guest who is in; answer "out" clears the guest's pick and their votes stop counting (in
 * the option totals, "N in" and the winner) while they are out.
 */

import type { GuestIDecide, IDecideWhen } from "@tonightly/contracts";

export type VoteValue = "in" | "maybe" | "pass";
export const VOTE_VALUES: readonly VoteValue[] = ["in", "maybe", "pass"];

export type PlanStatus = "gathering" | "voting" | "locked" | "booking" | "booked" | "happened" | "cancelled" | "expired";
export type GuestState = "invited" | "in" | "out";

export type GuestOption = {
  pitchId: string;
  name: string;
  /** "Indian grill · KSh 2,400". */
  meta: string | null;
  /** A licensed photo of the place, when there is one. Otherwise the page draws a calm tile. */
  photoUrl: string | null;
  /** Totals for this option. Only after the guest's own vote, so the list is not read top-down. */
  counts: { in: number; maybe: number; pass: number } | null;
  /** The guest's own vote on this option. */
  mine: VoteValue | null;
  /** Simple mode: this option is the guest's pick. */
  picked: boolean;
  /** Hidden or taken down since it was pitched: it takes no vote. */
  gone?: true;
};

export type GuestCard = {
  planId: string;
  status: PlanStatus;
  /** Simple mode: one tap is the RSVP and the pick. Open: In / Maybe / Pass on each option. */
  mode: "simple" | "open";
  shape: "pick_place" | "pick_time" | "pick_both" | "rsvp";
  /** "Dinner" (the occasion), when the organiser set one. */
  title: string | null;
  area: string | null;
  date: string | null;
  window: { start: string; end: string } | null;
  /** When picks close. */
  cutoff: string | null;
  /** The organiser's first name. */
  organiser: string | null;
  inCount: number;
  options: GuestOption[];
  /** Set once the plan is locked. */
  winner: { pitchId: string; name: string; meta: string | null; photoUrl: string | null; why: string | null; eventStatus?: string | null; placeStatus?: string | null } | null;
  /** Null until this browser has joined (no token, or the link alone). */
  you: { firstName: string; state: GuestState } | null;
  /** First names of who is in. Null until this guest is in: a stranger never gets names. */
  names: string[] | null;
  /** Named guests the organiser has not ticked "they know": shown as "+1 guest". */
  plusGuests: number;
  /** Can this reader suggest a place now? Left out by an API without pitching and Ask, so the page offers neither. */
  suggest?: Suggest;
  /** T35 "Still coming? Yes / No / Late" on a decided plan (API only for now; the page does not show it yet). */
  stillComing?: { open: boolean; answer: "yes" | "no" | "late" | null };
  /** T39: the organiser hides votes until the vote closes; counts are null meanwhile. */
  votesHidden?: boolean;
  /** The closing time has passed and, as the votes stand, no place can win. */
  timeUpNoWinner?: true;
  /** The organiser this guest knew has gone and someone else runs the plan. `organiser` is the new one. */
  newOrganiser?: true;
  /** T36, "Most people": the limit, who is going and waiting, and this guest's own place in line. */
  seats?: GuestSeats;
  /** plan/25 "I decide": one place, yes, no or a suggestion. Only on such a plan. */
  iDecide?: GuestIDecide;
};

export type GuestSeats = {
  limit: number | null;
  going: number;
  waiting: number;
  /** This guest's place in line (1 is first); `offerUntil` is set while a seat is held for them. */
  you: { position: number; offerUntil: string | null } | null;
};

/** What a guest sends back to an "I decide" question. `rev` is the version of the question they saw. */
export type JoinAnswer = { state: GuestState; rev: number };
export type IDecideSuggest = { when: IDecideWhen } | { placeId: string };

export type Suggest = "open" | "used" | "out" | "full" | "organiser" | "closed";

export type Spot = { placeId: string; name: string; meta: string | null };
export type PitchTarget = { placeId: string } | { eventId: string };
export type AskPick = { kind: "place" | "event"; refId: string; name: string; meta: string | null; cautions: string[] };
export type AskAnswer = { kind: "picks" | "nothing" | "unsure" | "refused"; message: string; picks: AskPick[]; /** Quiet lines under the picks. */ goodToKnow?: string[] };

export type JoinResult = { token: string; card: GuestCard };

export type GuestErrorCode =
  "link_gone" | "guest_token_invalid" | "plan_closed" | "plan_full" | "bad_request" | "unavailable" | "rate_limited" | "conflict" | "seats_full";

/** The longest question a guest may ask, and the longest place name to look for (the API's limits). */
export const MAX_QUESTION = 200;
export const MAX_SPOT_QUERY = 60;

const STATUSES: readonly string[] = ["gathering", "voting", "locked", "booking", "booked", "happened", "cancelled", "expired"];
const STATES: readonly string[] = ["invited", "in", "out"];

const isStr = (v: unknown): v is string => typeof v === "string";
const strOrNull = (v: unknown): boolean => v === null || isStr(v);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isCount = (v: unknown): boolean => typeof v === "number" && Number.isInteger(v) && v >= 0;

function optionOk(o: unknown): o is GuestOption {
  if (!isObj(o)) return false;
  const c = o.counts;
  return (
    isStr(o.pitchId) && isStr(o.name) && strOrNull(o.meta) && strOrNull(o.photoUrl) &&
    (c === null || (isObj(c) && isCount(c.in) && isCount(c.maybe) && isCount(c.pass))) &&
    (o.mine === null || VOTE_VALUES.includes(o.mine as VoteValue)) && typeof o.picked === "boolean" &&
    (o.gone === undefined || o.gone === true)
  );
}

/** Is this what the API sent? Anything else is an outage, never shown as a plan. */
export function isGuestCard(v: unknown): v is GuestCard {
  if (!isObj(v)) return false;
  const win = v.window;
  const you = v.you;
  const win2 = win === null || (isObj(win) && isStr(win.start) && isStr(win.end));
  const you2 = you === null || (isObj(you) && isStr(you.firstName) && STATES.includes(you.state as string));
  const w = v.winner;
  const winnerOk = w === null || (isObj(w) && isStr(w.pitchId) && isStr(w.name) && strOrNull(w.meta) && strOrNull(w.photoUrl) && strOrNull(w.why));
  return (
    isStr(v.planId) && STATUSES.includes(v.status as string) && (v.mode === "simple" || v.mode === "open") &&
    ["pick_place", "pick_time", "pick_both", "rsvp"].includes(v.shape as string) &&
    strOrNull(v.title) && strOrNull(v.area) && strOrNull(v.date) && win2 && strOrNull(v.cutoff) && strOrNull(v.organiser) &&
    isCount(v.inCount) && Array.isArray(v.options) && v.options.every(optionOk) && winnerOk && you2 &&
    (v.names === null || (Array.isArray(v.names) && v.names.every(isStr))) && isCount(v.plusGuests) &&
    (v.suggest === undefined || SUGGEST.includes(v.suggest as string)) &&
    (v.votesHidden === undefined || typeof v.votesHidden === "boolean") &&
    (v.seats === undefined || seatsOk(v.seats)) &&
    (v.iDecide === undefined || iDecideOk(v.iDecide))
  );
}

const isIso = (v: unknown): boolean => isStr(v) && !Number.isNaN(Date.parse(v));

function iDecideOk(d: unknown): d is GuestIDecide {
  if (!isObj(d) || !isObj(d.place)) return false;
  const s = d.mySuggestion;
  const w = d.words;
  return (
    (w === undefined || (isObj(w) && typeof w.open === "boolean" && isCount(w.left) && strOrNull(w.mine))) &&
    ["asking", "on", "off", "over"].includes(d.phase as string) && isCount(d.rev) &&
    strOrNull(d.place.name) && strOrNull(d.place.area) && (d.place.kind === "place" || d.place.kind === "event") &&
    isIso(d.start) && isIso(d.end) && isStr(d.timeZone) && isStr(d.wallpaper) && /^[a-z-]{1,40}$/.test(d.wallpaper) &&
    isCount(d.inCount) && isCount(d.inBeforeChange) && (d.changed === null || d.changed === "time" || d.changed === "place") &&
    (d.closed === undefined || d.closed === "all" || d.closed === "part") &&
    (d.calledOff === undefined || typeof d.calledOff === "boolean") &&
    [d.timeFixed, d.askAgain, d.full].every((b) => typeof b === "boolean") &&
    (s === null || (isObj(s) && isStr(s.id) && (s.start === null || isIso(s.start)) && strOrNull(s.placeName)))
  );
}

function seatsOk(s: unknown): s is GuestSeats {
  if (!isObj(s)) return false;
  const y = s.you;
  return (s.limit === null || isCount(s.limit)) && isCount(s.going) && isCount(s.waiting) &&
    (y === null || (isObj(y) && isCount(y.position) && strOrNull(y.offerUntil)));
}

const SUGGEST: readonly string[] = ["open", "used", "out", "full", "organiser", "closed"];

export const isSpot = (v: unknown): v is Spot => isObj(v) && isStr(v.placeId) && isStr(v.name) && strOrNull(v.meta);

export const isSpotList = (v: unknown): v is { spots: Spot[] } => isObj(v) && Array.isArray(v.spots) && v.spots.every(isSpot);

const pickOk = (v: unknown): boolean =>
  isObj(v) && (v.kind === "place" || v.kind === "event") && isStr(v.refId) && isStr(v.name) && strOrNull(v.meta) &&
  Array.isArray(v.cautions) && v.cautions.every(isStr);

export const isAskAnswer = (v: unknown): v is AskAnswer =>
  isObj(v) && ["picks", "nothing", "unsure", "refused"].includes(v.kind as string) && isStr(v.message) &&
  Array.isArray(v.picks) && v.picks.every(pickOk) && (v.goodToKnow === undefined || (Array.isArray(v.goodToKnow) && v.goodToKnow.every(isStr)));

/** Link codes are 6 to 16 letters, digits, dash or underscore (same as the share link's). */
export const LINK_CODE = /^[A-Za-z0-9_-]{6,16}$/;
export const isLinkCode = (code: string): boolean => LINK_CODE.test(code);

/** A first name: 1 to 40 characters once trimmed, no control characters (G2: plan_guests.first_name). */
export function cleanFirstName(raw: unknown): string | null {
  if (!isStr(raw)) return null;
  // eslint-disable-next-line no-control-regex
  const s = raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  return s.length >= 1 && s.length <= 40 ? s : null;
}

/** The name a guest gets when they tap "I'm in" without typing one (the prototype's name is optional). */
export const DEFAULT_GUEST_NAME = "Guest";

/** Open for answers: gathering and voting. Everything else is read-only. */
export const isOpenStatus = (s: PlanStatus): boolean => s === "gathering" || s === "voting";
export const isDecidedStatus = (s: PlanStatus): boolean => s === "locked" || s === "booking" || s === "booked" || s === "happened";
export const isEndedStatus = (s: PlanStatus): boolean => s === "cancelled" || s === "expired";
