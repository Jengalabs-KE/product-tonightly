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
  winner: { pitchId: string; name: string; meta: string | null; photoUrl: string | null; why: string | null } | null;
  /** Null until this browser has joined (no token, or the link alone). */
  you: { firstName: string; state: GuestState } | null;
  /** First names of who is in. Null until this guest is in: a stranger never gets names. */
  names: string[] | null;
  /** Named guests the organiser has not ticked "they know": shown as "+1 guest". */
  plusGuests: number;
};

export type JoinResult = { token: string; card: GuestCard };

export type GuestErrorCode = "link_gone" | "guest_token_invalid" | "plan_closed" | "plan_full" | "bad_request" | "unavailable";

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
    (o.mine === null || VOTE_VALUES.includes(o.mine as VoteValue)) && typeof o.picked === "boolean"
  );
}

const orNull = (o: Record<string, unknown>, k: string): void => { if (o[k] === undefined) o[k] = null; };

/**
 * Fills a field the API left out (instead of sending null) so one missing field does not turn every
 * link into "We can't open this right now". Only absent fields are filled; a field of the wrong kind
 * still fails `isGuestCard`. Returns a copy; anything that is not an object comes back as it is.
 */
export function normaliseCard(v: unknown): unknown {
  if (!isObj(v)) return v;
  const c: Record<string, unknown> = { ...v };
  for (const k of ["title", "area", "date", "window", "cutoff", "organiser", "winner", "you", "names"]) orNull(c, k);
  if (c.plusGuests === undefined) c.plusGuests = 0;
  if (isObj(c.winner)) {
    const w: Record<string, unknown> = { ...c.winner };
    for (const k of ["meta", "photoUrl", "why"]) orNull(w, k);
    c.winner = w;
  }
  if (Array.isArray(c.options)) {
    c.options = c.options.map((o: unknown) => {
      if (!isObj(o)) return o;
      const x: Record<string, unknown> = { ...o };
      for (const k of ["meta", "photoUrl", "counts", "mine"]) orNull(x, k);
      if (x.picked === undefined) x.picked = false;
      return x;
    });
  }
  return c;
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
    (v.names === null || (Array.isArray(v.names) && v.names.every(isStr))) && isCount(v.plusGuests)
  );
}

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
