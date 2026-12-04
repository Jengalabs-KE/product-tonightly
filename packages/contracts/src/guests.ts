import { z } from "zod";
import { Uuid } from "./common";
import { OrganiserNoteAnswer } from "./plans";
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
 *  - a guest's Can't (open vote only; one per guest per plan): flags the place for the organiser
 *    ("A guest can't do this one", Keep or Remove) and never removes it. 409 conflict in Simple
 *    mode, when the guest is not in, or on a second Can't; 409 plan_closed once decided. The
 *    reason is never stored;
 *  - a guest's note ("None of these work for me"; Simple mode only; one per guest, 1 to 200
 *    characters, while the plan is open) is private to the organiser. 409 conflict outside Simple
 *    mode or on a second note; 409 plan_closed once decided;
 *  - answer "out" clears the guest's pick, also after the lock, and their votes stop counting (in
 *    the totals, "N in" and the winner) while they are out, and are not shown back as theirs; saying
 *    "in" again keeps no old pick;
 *  - a plan that is locked, booking or booked (every plan the link opens is on the group loop, an
 *    RSVP plan is locked from the moment it is shared) still takes a late join, a name chip claim,
 *    in, out and a name, as for members. Votes are closed (409 plan_closed) once it is decided, and
 *    always refused on an RSVP or pick-a-time plan (409 conflict: "just say you're in"). A happened
 *    plan takes no change (409 plan_closed);
 *  - name chips: a visitor with no token sees the named guests the organiser ticked "they know"
 *    that nobody has claimed (none on an approval-needed plan). A claim gives a token and puts the
 *    visitor in, never out. A claimed name cannot be claimed again until the organiser undoes it;
 *  - the organiser alone adds, ticks, undoes, approves and removes guests and resets the link.
 *    A reset gives the plan a new link code, refuses old tokens and frees claims. On a plan that
 *    is not over it deletes the light guests (their picks go with them), so friends rejoin by
 *    the new link and nobody is counted twice. On a locked, booking or booked plan with a light
 *    guest in, it first needs `{ confirm: true }`: without it the answer is 409 and nothing
 *    changes, and the message says how many will rejoin and what the head count goes to. On a plan
 *    that is over the light guests stay as the record of who came;
 *  - totals per option are returned only after the guest's own vote; first names only to a guest
 *    who is in (and approved), a named guest the organiser has not ticked "they know" is "+1 guest";
 *  - every change locks the plan row first, so it cannot slip in beside a lock;
 *  - errors: 404 link_gone (no such link, link switched off, a party, an old-style plan, cancelled
 *    or expired plan), 401 guest_token_invalid, 409 plan_closed (a vote after the lock, or any
 *    change on a happened plan), 409 plan_full, 409 join_needs_approval, 409 conflict,
 *    429 rate_limited.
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
  /** "Are you Brian?": only for a visitor with no token, and only when there is one to show. */
  chips: z.array(z.strictObject({ chipId: z.uuid(), firstName: z.string() })).optional(),
});
export type GuestCard = z.infer<typeof GuestCard>;

/** A first name: 1 to 40 characters once trimmed (G2: plan_guests.first_name). */
export const GuestFirstName = z.string().trim().min(1).max(40);

export const GuestJoinBody = z.strictObject({ firstName: GuestFirstName.optional() });
export const GuestJoinResult = z.strictObject({ token: z.string().min(16), card: GuestCard });
export const GuestVoteBody = z.strictObject({ pitchId: z.uuid(), value: GuestVoteValue });
export const GuestAnswerBody = z.strictObject({ state: z.enum(["in", "out"]) });
/** A light guest's one Can't. It flags the place for the organiser and never removes it. `reason` is never stored. */
export const GuestCantBody = z.strictObject({ pitchId: z.uuid(), reason: z.string().trim().max(200).optional() });
/** A light guest's one private note to the organiser ("None of these work for me"), Simple mode only. */
export const GuestNoteBody = z.strictObject({ body: z.string().trim().min(1).max(200) });
export const GuestNameBody = z.strictObject({ firstName: GuestFirstName });

export const GuestClaimBody = z.strictObject({ chipId: z.uuid() });

export const PlanGuestsParams = z.strictObject({ planId: Uuid });
export const PlanGuestParams = z.strictObject({ planId: Uuid, guestId: Uuid });
export const AddNamedGuestBody = z.strictObject({ firstName: GuestFirstName, theyKnow: z.boolean().optional() });
export const TheyKnowBody = z.strictObject({ theyKnow: z.boolean() });
/** A guest as the organiser sees them. `claimed`: a named guest who joined from their name chip. */
export const PlanGuest = z.strictObject({
  guestId: z.string(),
  kind: z.enum(["light", "named"]),
  firstName: z.string(),
  state: z.enum(["invited", "in", "out"]),
  theyKnow: z.boolean(),
  claimed: z.boolean(),
  approved: z.boolean(),
});
export type PlanGuest = z.infer<typeof PlanGuest>;
export const PlanGuestList = z.strictObject({ guests: z.array(PlanGuest) });
export const PlanLinkResult = z.strictObject({ linkCode: z.string() });
/**
 * The reset's optional query. No query means `{}`. On a decided plan with light guests who are in,
 * a reset without `confirm=true` is refused (409 conflict) and changes nothing. It is a query, not
 * a body, so a call with nothing keeps working and the typed client can send `?confirm=true`.
 */
export const ResetPlanLinkQuery = z.strictObject({ confirm: z.enum(["true"]).optional() });

const r = <const T extends RouteDef>(def: T): T => def;

export const guestRoutes = {
  getGuestPlan: r({ method: "GET", path: "/guest/plans/:linkCode", access: "public", limit: "read", params: GuestLinkParams,
    response: GuestCard, status: 200, summary: "The guest's card for a plan link; header x-guest-token is optional." }),
  joinGuestPlan: r({ method: "POST", path: "/guest/plans/:linkCode/join", access: "public", limit: "write", params: GuestLinkParams,
    body: GuestJoinBody, response: GuestJoinResult, status: 201, summary: "Join as a light guest: returns the guest token (shown once) and the card." }),
  voteGuestPlan: r({ method: "PUT", path: "/guest/plans/:linkCode/vote", access: "public", limit: "vote", params: GuestLinkParams,
    body: GuestVoteBody, response: GuestCard, status: 200, summary: "A guest's In, Maybe or Pass on an option (header x-guest-token)." }),
  cantGuestPlan: r({ method: "PUT", path: "/guest/plans/:linkCode/cant", access: "public", limit: "vote", params: GuestLinkParams,
    body: GuestCantBody, response: GuestCard, status: 200,
    summary: "A guest's one Can't on an option (header x-guest-token). It flags the place for the organiser; it never removes it." }),
  noteGuestPlan: r({ method: "PUT", path: "/guest/plans/:linkCode/note", access: "public", limit: "write", params: GuestLinkParams,
    body: GuestNoteBody, response: OrganiserNoteAnswer, status: 200,
    summary: "A guest's one private note to the organiser, \"None of these work for me\" (header x-guest-token). Simple mode only." }),
  answerGuestPlan: r({ method: "PUT", path: "/guest/plans/:linkCode/answer", access: "public", limit: "write", params: GuestLinkParams,
    body: GuestAnswerBody, response: GuestCard, status: 200, summary: "A guest says in or out (header x-guest-token). Out clears their pick." }),
  renameGuest: r({ method: "PUT", path: "/guest/plans/:linkCode/name", access: "public", limit: "write", params: GuestLinkParams,
    body: GuestNameBody, response: GuestCard, status: 200, summary: "A guest changes their first name (header x-guest-token)." }),
  claimGuestName: r({ method: "POST", path: "/guest/plans/:linkCode/claim", access: "public", limit: "write", params: GuestLinkParams,
    body: GuestClaimBody, response: GuestJoinResult, status: 201, summary: "Claim a name chip: returns the guest token (shown once) and the card." }),
} as const;

/** The organiser's guest routes (group loop). Every one is the organiser's alone. */
export const guestAdminRoutes = {
  listPlanGuests: r({ method: "GET", path: "/plans/:planId/guests", access: "user", limit: "read", params: PlanGuestsParams,
    response: PlanGuestList, status: 200, summary: "The plan's guests, by name (organiser)." }),
  addNamedGuest: r({ method: "POST", path: "/plans/:planId/guests", access: "user", limit: "write", params: PlanGuestsParams,
    body: AddNamedGuestBody, response: PlanGuestList, status: 201, summary: "Add a named guest (organiser)." }),
  setGuestTheyKnow: r({ method: "PUT", path: "/plans/:planId/guests/:guestId/they-know", access: "user", limit: "write",
    params: PlanGuestParams, body: TheyKnowBody, response: PlanGuestList, status: 200,
    summary: "Tick or untick \"they know\" on a named guest (organiser). Unticking undoes a claim." }),
  undoGuestClaim: r({ method: "DELETE", path: "/plans/:planId/guests/:guestId/claim", access: "user", limit: "write",
    params: PlanGuestParams, response: PlanGuestList, status: 200, summary: "Undo a name chip claim (organiser)." }),
  approveGuest: r({ method: "POST", path: "/plans/:planId/guests/:guestId/approve", access: "user", limit: "write",
    params: PlanGuestParams, response: PlanGuestList, status: 200, summary: "Approve a guest waiting to join (organiser)." }),
  removeGuest: r({ method: "DELETE", path: "/plans/:planId/guests/:guestId", access: "user", limit: "write",
    params: PlanGuestParams, response: PlanGuestList, status: 200, summary: "Remove a guest and their votes (organiser)." }),
  resetPlanLink: r({ method: "POST", path: "/plans/:planId/link/reset", access: "user", limit: "write", params: PlanGuestsParams,
    query: ResetPlanLinkQuery, response: PlanLinkResult, status: 200, summary: "A new plan link; the old one stops working (organiser). Optional query confirm=true, needed on a decided plan with guests in." }),
} as const;
