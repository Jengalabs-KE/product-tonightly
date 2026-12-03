import { z } from "zod";
import type { RouteDef } from "./routes";

/**
 * Guest-token routes (guest plan page v2). A guest has no account. They get a browser token the
 * first time they say "I'm in" (a light guest: `plan_guests` with a hashed token, G2 schema). The
 * token travels in the header `x-guest-token`; the guest web page's own server passes it on.
 *
 * Rules the API keeps:
 *  - a guest sees only the plan their link or token names; a token of another plan is 401;
 *  - a vote of In also marks the guest as in; in Simple mode "In" on an option is the guest's pick
 *    and moves it from any other option; a vote is In, Maybe or Pass only;
 *  - while a guest is out their votes do not count (in the totals, "N in" and the winner). While
 *    the vote is open, answer "out" also clears their pick, so saying "in" again keeps no old pick;
 *    after the lock the vote rows stay, as for a member's "Can't make it";
 *  - after the lock (locked, booking, booked) a guest can still say in or out and set a name, and a
 *    group-loop plan (an RSVP plan is one, locked from the start) takes a late joiner; votes are
 *    closed, and an RSVP plan never takes one; a happened plan takes no change;
 *  - totals per option are returned only after the guest's own vote; first names only to a guest
 *    who is in (and approved), a named guest the organiser has not ticked "they know" is "+1 guest";
 *  - errors: 404 link_gone (no such link, link reset or switched off, plan ended), 401
 *    guest_token_invalid, 409 plan_closed (a vote after the lock, any change on a happened plan, or
 *    a join on a decided plan that is not a group-loop plan), 409 plan_full.
 */
export const GuestLinkParams = z.strictObject({ linkCode: z.string().regex(/^[A-Za-z0-9_-]{6,16}$/) });

export const GuestVoteValue = z.enum(["in", "maybe", "pass"]);
export const GuestStatus = z.enum(["gathering", "voting", "locked", "booking", "booked", "happened", "cancelled", "expired"]);

const Count = z.number().int().min(0);
const GuestOption = z.strictObject({
  pitchId: z.string(),
  name: z.string(),
  meta: z.string().nullable(),
  photoUrl: z.string().nullable(),
  counts: z.strictObject({ in: Count, maybe: Count, pass: Count }).nullable(),
  mine: GuestVoteValue.nullable(),
  picked: z.boolean(),
});

export const GuestCard = z.strictObject({
  planId: z.string(),
  status: GuestStatus,
  mode: z.enum(["simple", "open"]),
  shape: z.enum(["pick_place", "pick_time", "pick_both", "rsvp"]),
  title: z.string().nullable(),
  area: z.string().nullable(),
  date: z.string().nullable(),
  window: z.strictObject({ start: z.string(), end: z.string() }).nullable(),
  cutoff: z.string().nullable(),
  organiser: z.string().nullable(),
  inCount: Count,
  options: z.array(GuestOption),
  winner: z
    .strictObject({ pitchId: z.string(), name: z.string(), meta: z.string().nullable(), photoUrl: z.string().nullable(), why: z.string().nullable() })
    .nullable(),
  you: z.strictObject({ firstName: z.string(), state: z.enum(["invited", "in", "out"]) }).nullable(),
  names: z.array(z.string()).nullable(),
  plusGuests: Count,
});
export type GuestCard = z.infer<typeof GuestCard>;

/** A first name: 1 to 40 characters once trimmed (G2: plan_guests.first_name). */
export const GuestFirstName = z.string().trim().min(1).max(40);

export const GuestJoinBody = z.strictObject({ firstName: GuestFirstName.optional() });
export const GuestJoinResult = z.strictObject({ token: z.string().min(16), card: GuestCard });
export const GuestVoteBody = z.strictObject({ pitchId: z.uuid(), value: GuestVoteValue });
export const GuestAnswerBody = z.strictObject({ state: z.enum(["in", "out"]) });
export const GuestNameBody = z.strictObject({ firstName: GuestFirstName });

const r = <const T extends RouteDef>(def: T): T => def;

export const guestRoutes = {
  getGuestPlan: r({ method: "GET", path: "/guest/plans/:linkCode", access: "public", limit: "read", params: GuestLinkParams,
    response: GuestCard, status: 200, summary: "The guest's card for a plan link; header x-guest-token is optional." }),
  joinGuestPlan: r({ method: "POST", path: "/guest/plans/:linkCode/join", access: "public", limit: "write", params: GuestLinkParams,
    body: GuestJoinBody, response: GuestJoinResult, status: 201, summary: "Join as a light guest: returns the guest token (shown once) and the card." }),
  voteGuestPlan: r({ method: "PUT", path: "/guest/plans/:linkCode/vote", access: "public", limit: "vote", params: GuestLinkParams,
    body: GuestVoteBody, response: GuestCard, status: 200, summary: "A guest's In, Maybe or Pass on an option (header x-guest-token)." }),
  answerGuestPlan: r({ method: "PUT", path: "/guest/plans/:linkCode/answer", access: "public", limit: "write", params: GuestLinkParams,
    body: GuestAnswerBody, response: GuestCard, status: 200, summary: "A guest says in or out (header x-guest-token). Out clears their pick." }),
  renameGuest: r({ method: "PUT", path: "/guest/plans/:linkCode/name", access: "public", limit: "write", params: GuestLinkParams,
    body: GuestNameBody, response: GuestCard, status: 200, summary: "A guest changes their first name (header x-guest-token)." }),
} as const;
