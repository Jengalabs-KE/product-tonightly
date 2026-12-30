import { z } from "zod";
import { CurrencyCode, Uuid } from "./common";
import { GuestIDecide, GuestSuggestBody, GuestWordsBody } from "./i-decide";
import type { RouteDef } from "./routes";

/**
 * People who can join one plan from its link in an hour, whoever they are. The one place it is set
 * (Nilay, 22 Dec 2026: "we can do 20"). Each join counts for its hour, also when that guest has since
 * deleted their data or was removed. A new link starts a new count.
 */
export const GUEST_JOINS_PER_HOUR = 20;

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
 *  - joining: at most GUEST_JOINS_PER_HOUR link joins per plan per hour (counted per plan, not per address, because
 *    the guest page's server is the only caller): the next one is 429 rate_limited, says
 *    when to try again and writes nothing. On a plan where the organiser approves joins, a link join is refused with
 *    409 join_needs_approval and writes nothing: no route lets the organiser approve a guest yet;
 *  - a vote of In also marks the guest as in; in Simple mode "In" on an option is the guest's pick
 *    and moves it from any other option; a vote is In, Maybe or Pass only, and only on an option
 *    that is still active and not `gone`; an out guest can vote In only (it brings them back);
 *  - answer "out" clears the guest's pick, also after the lock, and their votes stop counting (in
 *    the totals, "N in" and the winner) while they are out, and are not shown back as theirs; saying
 *    "in" again keeps no old pick; it clears their time-slot taps too;
 *  - time slots (shapes B and C only): PUT /slots replaces the guest's taps with the slots sent (an
 *    empty list clears them) and a tap also marks the guest in; a slot of another plan is 400; any
 *    other shape is 409 conflict; a decided plan is 409 plan_closed. The card lists the slots; the
 *    count per slot shows only after the guest's own tap, and counts people who are in;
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
 *  - totals per option are returned only after the guest's own vote, or once the plan is decided; first names only to a guest
 *    who is in (and approved), a named guest the organiser has not ticked "they know" is "+1 guest";
 *  - "We're here" (plan/12 T11): a guest who is in (and approved) on a decided plan; the plan has
 *    happened. No visit and no mark for the guest is kept. A second tap changes nothing; a plan that
 *    is not decided, a guest who is not in, or a tap before the night opens (2 hours before the table
 *    time; see apps/api plans/night-window.ts) is 409 conflict and changes nothing;
 *  - suggesting a place (GET /spots to find it, POST /pitches to add it) follows the member's
 *    rules: an open plan, one active place per person, the list's room, "Suggest another" in Simple
 *    mode, suggestions closing before the cutoff, never on an RSVP or pick-a-time plan, listed
 *    places only. A guest who is out cannot suggest. The organiser's Tilly's picks setting does not
 *    change this: a guest's place can be added and counts with picks off, and its hard limits are
 *    still checked. The answer never says whose needs a place does or does not fit.
 *    No free text comes with a suggested place. Removing a guest, or taking back their token, withdraws
 *    their place (a winning place stays). The card's `suggest` says whether this reader can suggest;
 *  - an "I decide" plan (plan/25; `iDecide` on the card) has one place and no vote: a vote and a pitch
 *    are 409 conflict. The first answer can be No (`state` on the join), and a No needs no room on a
 *    full plan. POST /suggest keeps one time or one listed place per guest. POST /words keeps, in
 *    its place, up to 140 characters the guest types: plain text, at most 5 per guest per plan, seen by
 *    the organiser and that guest only, never read by code. DELETE /words takes it back, for as long as
 *    the link works, whatever the guest answered. The organiser's name is on the card only if they agreed to it. Past its end time it takes no answer (409 plan_closed);
 *  - asking Tilly (POST /ask): any guest of the plan with a token (in or out), until it has
 *    happened. Answered from our listings with the rules only: no model call, nothing booked,
 *    nothing stored but the daily count. It searches the plan's own area and time; no member's
 *    needs, budget, place or history is read. A fair daily limit per guest and per plan (429
 *    rate_limited, nothing runs);
 *  - someone signed in is not a guest: the page joins them with `joinPlan`, which also takes over the guest
 *    place this browser holds (header `x-guest-tokens`; apps/api plans/guest-place.ts);
 *  - a cancelled plan can still be read until two days after its end, so everyone who opened the link sees
 *    that it is off; it takes no change (409 plan_closed). `organiser` is then who called it off, or null
 *    when the link may not say. A cancelled vote plan has no places, counts or names;
 *  - every change locks the plan row first, so it cannot slip in beside a lock;
 *  - errors: 404 link_gone (no such link, link switched off, a party, an old-style plan, an
 *    expired plan, or a cancelled one past its two days), 401 guest_token_invalid, 409 plan_closed (a vote after the lock, or any
 *    change on a happened or cancelled plan), 409 plan_full, 409 join_needs_approval, 409 conflict,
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
  /** Sent only when its place, event or thing to do is hidden or taken down: it takes no vote. */
  gone: z.literal(true).optional(),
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

/**
 * Whether the reader can suggest a place now. `used`: their one is on the list. `out`: say "I'm in"
 * first. `full`: the list has no room. `organiser`: only the organiser adds places here. `closed`:
 * the plan is decided or suggestions have closed.
 */
export const GuestSuggest = z.enum(["open", "used", "out", "full", "organiser", "closed"]);
export type GuestSuggest = z.infer<typeof GuestSuggest>;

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
    .strictObject({ pitchId: z.string(), name: z.string(), meta: z.string().nullable(), photoUrl: z.string().nullable(), why: z.string().nullable(), eventStatus: z.string().nullable().optional(), placeStatus: z.string().nullable().optional() })
    .nullable(),
  you: z.strictObject({ firstName: z.string(), state: z.enum(["invited", "in", "out"]) }).nullable(),
  names: z.array(z.string()).nullable(),
  plusGuests: Count,
  /** Shapes B and C only: the time slots in order. Left out on the other shapes. */
  slots: z.array(GuestSlot).optional(),
  /** "Are you Brian?": only for a visitor with no token, and only when there is one to show. */
  chips: z.array(z.strictObject({ chipId: z.uuid(), firstName: z.string() })).optional(),
  suggest: GuestSuggest.optional(),
  /** T35 "Still coming? Yes / No / Late" on a decided plan, for a guest with a token. Left out otherwise. */
  stillComing: z.strictObject({ open: z.boolean(), answer: z.enum(["yes", "no", "late"]).nullable() }).optional(),
  /** T39: the organiser hides votes until the vote closes. Counts are null while it is true. */
  votesHidden: z.boolean().optional(),
  /** The closing time has passed and, as the votes stand, no place can win. */
  timeUpNoWinner: z.literal(true).optional(),
  /** The organiser this guest knew has gone and someone else runs the plan. `organiser` is the new one. */
  newOrganiser: z.literal(true).optional(),
  /**
   * T36, "Most people": the limit and how many are going and waiting. `you` is this guest's own place
   * in the line, with the time an offered seat is held until. Left out when the plan has no limit and
   * nobody waits.
   */
  seats: z
    .strictObject({
      limit: Count.nullable(),
      going: Count,
      waiting: Count,
      you: z.strictObject({ position: z.number().int().min(1), offerUntil: z.string().nullable() }).nullable(),
    })
    .optional(),
  /** Only on an "I decide" plan (plan/25). Such a plan takes no vote and no pitch. */
  iDecide: GuestIDecide.optional(),
});
export type GuestCard = z.infer<typeof GuestCard>;
/** PUT /guest/plans/:linkCode/still-coming. "No" is for a light guest only. */
export const GuestStillComingBody = z.strictObject({ answer: z.enum(["yes", "no", "late"]) });

/** A first name: 1 to 40 characters once trimmed (G2: plan_guests.first_name). */
export const GuestFirstName = z.string().trim().min(1).max(40);

/** pt38: a guest's own limits. Only they can read or change them (header x-guest-token). */
export const GuestLimits = z.strictObject({
  diet: z.array(z.string()),
  allergies: z.array(z.string()),
  maxSpendMinor: z.number().int().nonnegative().nullable(),
  currency: CurrencyCode.nullable(),
  cantTravelAreaIds: z.array(z.uuid()),
});
export const PutGuestLimitsBody = z.strictObject({
  diet: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  allergies: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
  maxSpendMinor: z.number().int().nonnegative().max(100_000_000).nullable().optional(),
  currency: CurrencyCode.nullable().optional(),
  cantTravelAreaIds: z.array(z.uuid()).max(20).optional(),
  /** The guest says yes to keeping this. Needed to save a diet, an allergy, a spend or an area. */
  consent: z.boolean().optional(),
});
export const GuestLimitsResponse = z.strictObject({ limits: GuestLimits.nullable() });
export const GuestJoinBody = z.strictObject({
  firstName: GuestFirstName.optional(),
  limits: PutGuestLimitsBody.optional(),
  /** "I decide" plans only: the first answer. "invited" joins to suggest, with no answer yet. Left out: in. */
  state: z.enum(["in", "out", "invited"]).optional(),
  /** "I decide" plans: the `rev` the guest was looking at. Older than the last change: 409 conflict. */
  rev: z.number().int().min(0).optional(),
});
export const GuestJoinResult = z.strictObject({ token: z.string().min(16), card: GuestCard });
export const GuestVoteBody = z.strictObject({ pitchId: z.uuid(), value: GuestVoteValue });
export const GuestAnswerBody = z.strictObject({
  state: z.enum(["in", "out"]),
  /** As on the join: the `rev` of the "I decide" question this answers. */
  rev: z.number().int().min(0).optional(),
});
export const GuestNameBody = z.strictObject({ firstName: GuestFirstName });
/** The slots that work for this guest. Replaces their earlier taps; an empty list clears them. */
export const GuestSlotsBody = z.strictObject({ slotIds: z.array(z.uuid()).max(3) });

export const GuestClaimBody = z.strictObject({ chipId: z.uuid() });

/** A guest looks a place up by name to suggest it. */
export const GuestSpotsQuery = z.strictObject({ q: z.string().trim().min(2).max(60) });
export const GuestSpotList = z.strictObject({
  spots: z.array(z.strictObject({ placeId: z.uuid(), name: z.string(), meta: z.string().nullable() })),
});
export type GuestSpotList = z.infer<typeof GuestSpotList>;

/** A guest suggests one listed place or event. No note goes with it. */
export const GuestPitchBody = z
  .strictObject({ placeId: z.uuid().optional(), eventId: z.uuid().optional() })
  .refine((b) => (b.placeId === undefined) !== (b.eventId === undefined), "Send one of placeId or eventId.");

export const GuestAskBody = z.strictObject({ question: z.string().trim().min(2).max(200) });
/**
 * Tilly's answer to a guest. `picks`: listings that fit. `nothing`: none found (`picks` may hold the
 * closest). `unsure`: Tilly could not tell what was asked. `refused`: not about going out.
 */
export const GuestAskResult = z.strictObject({
  kind: z.enum(["picks", "nothing", "unsure", "refused"]),
  message: z.string(),
  picks: z.array(
    z.strictObject({
      kind: z.enum(["place", "event"]),
      refId: z.uuid(),
      name: z.string(),
      meta: z.string().nullable(),
      cautions: z.array(z.string()),
    }),
  ),
  /** The quiet lines under the picks: 18 and over with a ride home, and an allergy. Shown whole. */
  goodToKnow: z.array(z.string()).optional(),
});
export type GuestAskResult = z.infer<typeof GuestAskResult>;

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
  getGuestLimits: r({ method: "GET", path: "/guest/plans/:linkCode/limits", access: "public", limit: "read", params: GuestLinkParams,
    response: GuestLimitsResponse, status: 200, summary: "The guest's own limits: food needs, allergies, max spend, areas (header x-guest-token; theirs alone)." }),
  putGuestLimits: r({ method: "PUT", path: "/guest/plans/:linkCode/limits", access: "public", limit: "write", params: GuestLinkParams,
    body: PutGuestLimitsBody, response: GuestLimitsResponse, status: 200, summary: "A guest sets, changes or clears their limits (header x-guest-token). Needs consent: true to save a need." }),
  deleteGuestLimits: r({ method: "DELETE", path: "/guest/plans/:linkCode/limits", access: "public", limit: "write", params: GuestLinkParams,
    response: GuestLimitsResponse, status: 200, summary: "A guest clears all their limits (header x-guest-token)." }),
  voteGuestPlan: r({ method: "PUT", path: "/guest/plans/:linkCode/vote", access: "public", limit: "vote", params: GuestLinkParams,
    body: GuestVoteBody, response: GuestCard, status: 200, summary: "A guest's In, Maybe or Pass on an option (header x-guest-token)." }),
  answerGuestPlan: r({ method: "PUT", path: "/guest/plans/:linkCode/answer", access: "public", limit: "write", params: GuestLinkParams,
    body: GuestAnswerBody, response: GuestCard, status: 200, summary: "A guest says in or out (header x-guest-token). Out clears their pick." }),
  answerGuestSlots: r({ method: "PUT", path: "/guest/plans/:linkCode/slots", access: "public", limit: "vote", params: GuestLinkParams,
    body: GuestSlotsBody, response: GuestCard, status: 200,
    summary: "A guest taps the time slots that work (header x-guest-token). Shapes B and C only; a tap also marks them in." }),
  answerGuestStillComing: r({ method: "PUT", path: "/guest/plans/:linkCode/still-coming", access: "public", limit: "write", params: GuestLinkParams,
    body: GuestStillComingBody, response: GuestCard, status: 200,
    summary: "A guest's \"Still coming?\" Yes, No or Late on a decided plan (header x-guest-token). No drops the head count (T35)." }),
  renameGuest: r({ method: "PUT", path: "/guest/plans/:linkCode/name", access: "public", limit: "write", params: GuestLinkParams,
    body: GuestNameBody, response: GuestCard, status: 200, summary: "A guest changes their first name (header x-guest-token)." }),
  claimGuestName: r({ method: "POST", path: "/guest/plans/:linkCode/claim", access: "public", limit: "write", params: GuestLinkParams,
    body: GuestClaimBody, response: GuestJoinResult, status: 201, summary: "Claim a name chip: returns the guest token (shown once) and the card." }),
  hereGuestPlan: r({ method: "POST", path: "/guest/plans/:linkCode/here", access: "public", limit: "write", params: GuestLinkParams,
    response: GuestCard, status: 200, summary: "A guest's \"We're here\" (header x-guest-token). The plan has happened; no visit is kept." }),
  findGuestSpots: r({ method: "GET", path: "/guest/plans/:linkCode/spots", access: "public", limit: "read", params: GuestLinkParams,
    query: GuestSpotsQuery, response: GuestSpotList, status: 200, summary: "Listed places by name, for a guest to suggest (header x-guest-token)." }),
  pitchGuestPlan: r({ method: "POST", path: "/guest/plans/:linkCode/pitches", access: "public", limit: "write", params: GuestLinkParams,
    body: GuestPitchBody, response: GuestCard, status: 201, summary: "A guest suggests a place or event (header x-guest-token)." }),
  suggestGuestPlan: r({ method: "POST", path: "/guest/plans/:linkCode/suggest", access: "public", limit: "write", params: GuestLinkParams,
    body: GuestSuggestBody, response: GuestCard, status: 200,
    summary: "\"I decide\" plans: a guest suggests another time or another listed place (header x-guest-token). Replaces their last." }),
  sayGuestWords: r({ method: "POST", path: "/guest/plans/:linkCode/words", access: "public", limit: "write", params: GuestLinkParams,
    body: GuestWordsBody, response: GuestCard, status: 200,
    summary: "\"I decide\" plans: a guest suggests something in their own words, for the organiser only (header x-guest-token). Replaces their last." }),
  deleteGuestWords: r({ method: "DELETE", path: "/guest/plans/:linkCode/words", access: "public", limit: "write", params: GuestLinkParams,
    response: GuestCard, status: 200, summary: "\"I decide\" plans: a guest deletes what they typed (header x-guest-token)." }),
  takeGuestSeat: r({ method: "POST", path: "/guest/plans/:linkCode/seat", access: "public", limit: "write", params: GuestLinkParams,
    response: GuestCard, status: 200, summary: "A guest in line takes the seat offered to them (header x-guest-token; T36)." }),
  leaveGuestLine: r({ method: "DELETE", path: "/guest/plans/:linkCode/line", access: "public", limit: "write", params: GuestLinkParams,
    response: GuestCard, status: 200, summary: "A guest leaves the line, or turns down the seat offered (header x-guest-token; T36)." }),
  askGuestPlan: r({ method: "POST", path: "/guest/plans/:linkCode/ask", access: "public", limit: "write", params: GuestLinkParams,
    body: GuestAskBody, response: GuestAskResult, status: 200, summary: "A guest asks Tilly about the plan's area and time (header x-guest-token)." }),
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
