import { z } from "zod";
import type { RouteDef } from "./routes";

/**
 * Guest plan-link routes (plg3g guest). A friend without the app opens a plan link and can join,
 * vote In / Maybe / Pass, say "I can't make it" and set a first name. No phone, no code, no account.
 *
 * A guest gets a browser token when they join (a light guest: a `plan_guests` row, G2 schema; only
 * the token's SHA-256 is stored). The token travels in the header `x-guest-token`. The guest web
 * page's own server passes it on; the browser never calls these routes with another site's cookies.
 *
 * The shapes match the guest page's contract comment (apps/web/app/(guest)/_lib/guest/contract.ts on
 * oracle/pguest): the card, the join result and the five calls below.
 *
 *   GET  /guest/plans/:linkCode            x-guest-token (optional)   -> GuestPlanCard
 *   POST /guest/plans/:linkCode/join       { firstName? }             -> { token, card }
 *   PUT  /guest/plans/:linkCode/vote       { pitchId, value }         -> GuestPlanCard
 *   PUT  /guest/plans/:linkCode/answer     { state: "in" | "out" }    -> GuestPlanCard
 *   PUT  /guest/plans/:linkCode/name       { firstName }              -> GuestPlanCard
 *
 * Rules the API keeps:
 *  - A guest token opens ONE plan. It never lists other plans and never shows a phone number (the
 *    card holds first names only). A token of plan A on plan B is 401 `guest_token_invalid`.
 *  - A link that is garbled, unknown, reset, switched off, or whose plan is a draft, cancelled,
 *    expired or over is 404 `link_gone`. A switched-off link stops tokens too: a guest who joined
 *    earlier gets 404 on every call (reads as well as changes). A token made before the link was
 *    reset is 401 `guest_token_invalid`.
 *  - While the plan is open (gathering, voting) a guest can change their answer. Once it is locked,
 *    booking or booked the card still reads (it shows the winner) and every change is
 *    409 `plan_closed`. One exception: an RSVP plan (shape D) is locked from the moment it is
 *    shared and its whole job is the in or out, so join, answer and name keep working on it while
 *    it is decided (votes stay closed there, as they do for members).
 *  - Joining is one tap: the first name is optional ("Guest" if left out). A plan holds at most its
 *    `max_members` people (members and guests together): 409 `plan_full`. If the organiser asks to
 *    approve joins, the guest is held: their answers are kept but do not count, and they see no
 *    names, until the organiser approves.
 *  - Simple mode: "In" on an option is the guest's pick and moves it from any other option; any
 *    other value clears their pick. Open mode: In, Maybe or Pass on each option. A vote of In also
 *    marks the guest as in. An out guest can only vote In (which brings them back in).
 *  - Answer "out" clears the guest's pick. While out, the guest's votes stop counting: not in the
 *    option totals, not in "N in", not for the winner. Saying "in" again keeps no old pick.
 *  - Totals per option are returned only after the guest's own vote, so the list is not read
 *    top-down. First names of who is in are returned only to a guest who is in (and approved); a
 *    named guest the organiser has not ticked "they know" is counted as "+1 guest".
 *
 * Errors are `{ error: { code, message } }`. Two codes, `link_gone` and `guest_token_invalid`, are
 * not yet in `ErrorCode` (common.ts is not this part's file); the API sends them as plain strings.
 */
export const GuestPlanParams = z.strictObject({ linkCode: z.string().min(1).max(200) });

export const GuestPlanVoteValue = z.enum(["in", "maybe", "pass"]);
export const GuestPlanStatus = z.enum(["gathering", "voting", "locked", "booking", "booked", "happened", "cancelled", "expired"]);

const Count = z.number().int().min(0);
export const GuestPlanOption = z.strictObject({
  pitchId: z.string(),
  name: z.string(),
  meta: z.string().nullable(),
  photoUrl: z.string().nullable(),
  /** Null until this guest has voted. */
  counts: z.strictObject({ in: Count, maybe: Count, pass: Count }).nullable(),
  mine: GuestPlanVoteValue.nullable(),
  picked: z.boolean(),
});

export const GuestPlanCard = z.strictObject({
  planId: z.string(),
  status: GuestPlanStatus,
  mode: z.enum(["simple", "open"]),
  shape: z.enum(["pick_place", "pick_time", "pick_both", "rsvp"]),
  title: z.string().nullable(),
  area: z.string().nullable(),
  date: z.string().nullable(),
  window: z.strictObject({ start: z.string(), end: z.string() }).nullable(),
  cutoff: z.string().nullable(),
  organiser: z.string().nullable(),
  inCount: Count,
  options: z.array(GuestPlanOption),
  winner: z
    .strictObject({ pitchId: z.string(), name: z.string(), meta: z.string().nullable(), photoUrl: z.string().nullable(), why: z.string().nullable() })
    .nullable(),
  you: z.strictObject({ firstName: z.string(), state: z.enum(["invited", "in", "out"]) }).nullable(),
  names: z.array(z.string()).nullable(),
  plusGuests: Count,
});
export type GuestPlanCard = z.infer<typeof GuestPlanCard>;

/** A first name: 1 to 40 characters once trimmed, no control characters (G2: plan_guests.first_name). */
export const GuestPlanFirstName = z
  .string()
  // eslint-disable-next-line no-control-regex
  .transform((s) => s.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim())
  .pipe(z.string().min(1).max(40));

export const GuestPlanJoinBody = z.strictObject({ firstName: GuestPlanFirstName.optional() });
export const GuestPlanJoinResult = z.strictObject({ token: z.string().min(16), card: GuestPlanCard });
export const GuestPlanVoteBody = z.strictObject({ pitchId: z.uuid(), value: GuestPlanVoteValue });
export const GuestPlanAnswerBody = z.strictObject({ state: z.enum(["in", "out"]) });
export const GuestPlanNameBody = z.strictObject({ firstName: GuestPlanFirstName });

const r = <const T extends RouteDef>(def: T): T => def;

export const guestPlanRoutes = {
  guestPlanGet: r({ method: "GET", path: "/guest/plans/:linkCode", access: "public", limit: "read", params: GuestPlanParams,
    response: GuestPlanCard, status: 200,
    summary: "The guest's card for a plan link (header x-guest-token is optional): options, counts, no phone numbers." }),
  guestPlanJoin: r({ method: "POST", path: "/guest/plans/:linkCode/join", access: "public", limit: "write", params: GuestPlanParams,
    body: GuestPlanJoinBody, response: GuestPlanJoinResult, status: 201,
    summary: "Join as a light guest with an optional first name: returns the guest token (shown once) and the card." }),
  guestPlanVote: r({ method: "PUT", path: "/guest/plans/:linkCode/vote", access: "public", limit: "vote", params: GuestPlanParams,
    body: GuestPlanVoteBody, response: GuestPlanCard, status: 200,
    summary: "A guest's In, Maybe or Pass on an option (header x-guest-token)." }),
  guestPlanAnswer: r({ method: "PUT", path: "/guest/plans/:linkCode/answer", access: "public", limit: "write", params: GuestPlanParams,
    body: GuestPlanAnswerBody, response: GuestPlanCard, status: 200,
    summary: "A guest says in or out (header x-guest-token). Out clears their pick and stops their votes counting." }),
  guestPlanName: r({ method: "PUT", path: "/guest/plans/:linkCode/name", access: "public", limit: "write", params: GuestPlanParams,
    body: GuestPlanNameBody, response: GuestPlanCard, status: 200,
    summary: "A guest sets or changes their first name (header x-guest-token)." }),
} as const;
