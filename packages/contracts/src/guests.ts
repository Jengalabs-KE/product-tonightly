import { z } from "zod";
import type { RouteDef } from "./routes";

/**
 * Guest-token routes (guest plan page v2). A guest has no account. They get a browser token the
 * first time they say "I'm in" (a light guest: `plan_guests` with a hashed token, G2 schema). The
 * token travels in the header `x-guest-token`; the guest web page's own server passes it on.
 *
 * Rules the API keeps:
 *  - a guest sees only the plan their link or token names; a token of another plan, a header that
 *    is not a guest token, or a token made before the link was reset is 401, on reads too;
 *  - the link opens plans on the group loop only (`kind` is `plan`, `settings.loop` is `v2`); a
 *    party, an old-style plan, or a link the organiser switched off, is 404 on all five routes,
 *    for guests who joined earlier too;
 *  - joining: at most 20 link joins per plan per hour (counted per plan, not per address, because
 *    the guest page's server is the only caller): the next one is 429 rate_limited and writes
 *    nothing. On a plan where the organiser approves joins, a link join is refused with
 *    409 join_needs_approval and writes nothing: no route lets the organiser approve a guest yet;
 *  - a vote of In also marks the guest as in; in Simple mode "In" on an option is the guest's pick
 *    and moves it from any other option; a vote is In, Maybe or Pass only, and only on an option
 *    that is still active; an out guest can vote In only (it brings them back);
 *  - answer "out" clears the guest's pick and their votes stop counting (in the totals, "N in" and
 *    the winner) while they are out, and are not shown back as theirs; saying "in" again keeps no
 *    old pick; it clears their time-slot taps too;
 *  - time slots (shapes B and C only): PUT /slots replaces the guest's taps with the slots sent (an
 *    empty list clears them) and a tap also marks the guest in; a slot of another plan is 400; any
 *    other shape is 409 conflict; a decided plan is 409 plan_closed. The card lists the slots; the
 *    count per slot shows only after the guest's own tap, and counts people who are in;
 *  - a decided plan is read-only (409 plan_closed), except an RSVP plan: it is locked from the
 *    moment it is shared, so join, answer and name keep working while it is locked, booking or
 *    booked. Votes are refused (409 conflict) on RSVP and pick-a-time plans;
 *  - totals per option are returned only after the guest's own vote; first names only to a guest
 *    who is in (and approved), a named guest the organiser has not ticked "they know" is "+1 guest";
 *  - every change locks the plan row first, so it cannot slip in beside a lock;
 *  - errors: 404 link_gone (no such link, link switched off, a party, an old-style plan,
 *    plan ended),
 *    401 guest_token_invalid, 409 plan_closed (locked or ended: no more answers), 409 plan_full,
 *    409 join_needs_approval, 409 conflict, 429 rate_limited.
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

/**
 * A time slot on a "when?" plan (shapes B and C). `works` is the count of people who are in and said
 * it works, shown only after the guest's own answer (null before), like the option totals.
 */
export const GuestSlot = z.strictObject({
  slotId: z.string(),
  startsAt: z.string(),
  works: Count.nullable(),
  mine: z.boolean(),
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
  /** Shapes B and C only: the time slots in order. Left out on the other shapes. */
  slots: z.array(GuestSlot).optional(),
});
export type GuestCard = z.infer<typeof GuestCard>;

/** A first name: 1 to 40 characters once trimmed (G2: plan_guests.first_name). */
export const GuestFirstName = z.string().trim().min(1).max(40);

export const GuestJoinBody = z.strictObject({ firstName: GuestFirstName.optional() });
export const GuestJoinResult = z.strictObject({ token: z.string().min(16), card: GuestCard });
export const GuestVoteBody = z.strictObject({ pitchId: z.uuid(), value: GuestVoteValue });
export const GuestAnswerBody = z.strictObject({ state: z.enum(["in", "out"]) });
export const GuestNameBody = z.strictObject({ firstName: GuestFirstName });
/** The slots that work for this guest. Replaces their earlier taps; an empty list clears them. */
export const GuestSlotsBody = z.strictObject({ slotIds: z.array(z.uuid()).max(3) });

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
  answerGuestSlots: r({ method: "PUT", path: "/guest/plans/:linkCode/slots", access: "public", limit: "vote", params: GuestLinkParams,
    body: GuestSlotsBody, response: GuestCard, status: 200,
    summary: "A guest taps the time slots that work (header x-guest-token). Shapes B and C only; a tap also marks them in." }),
  renameGuest: r({ method: "PUT", path: "/guest/plans/:linkCode/name", access: "public", limit: "write", params: GuestLinkParams,
    body: GuestNameBody, response: GuestCard, status: 200, summary: "A guest changes their first name (header x-guest-token)." }),
} as const;
