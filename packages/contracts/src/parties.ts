/**
 * Private parties (B31; docs/product/09 "Private parties", screens 37-39, flow F-8).
 *
 * A party is a Plan of kind "party". The host makes it in the app, shares the link, and guests
 * answer on the web without the app. The address and the venue are never in the preview: a guest
 * sees them only once the host has accepted their RSVP. Guests see who else is going only if the
 * host allows it. Party routes live here; `routes.ts` spreads `partyRoutes` into the route table.
 */
import { z } from "zod";
import { IsoDate, IsoTime, TimeRange, Uuid } from "./common";
import type { RouteDef } from "./routes";

export const PartyType = z.enum([
  "birthday",
  "house_party",
  "dinner_party",
  "baby_shower",
  "graduation",
  "nyama_choma",
  "braai",
  "office_party",
  "other",
]);
export type PartyType = z.infer<typeof PartyType>;

/** Covers from the set the apps draw. */
export const PartyCover = z.enum(["confetti", "candles", "balloons", "grill", "disco", "garden"]);
export const RsvpAnswer = z.enum(["going", "maybe", "cant"]);
export type RsvpAnswer = z.infer<typeof RsvpAnswer>;

/** "open" until the party ends (answers close at the start or the RSVP deadline); then "over". "cancelled" when the host calls it off. */
export const PartyStatus = z.enum(["open", "over", "cancelled"]);

export const LinkCode = z.string().regex(/^[A-Za-z0-9_-]{6,16}$/);
const Question = z.string().trim().min(2).max(120);
const Questions = z
  .array(Question)
  .max(5)
  .refine((q) => new Set(q.map((x) => x.toLowerCase())).size === q.length, { message: "each question once" });

const PartyFields = {
  title: z.string().trim().min(1).max(80),
  type: PartyType,
  /** The day it happens, in the city's time. */
  planDate: IsoDate,
  /** When it starts and ends (at most 24 hours). */
  window: TimeRange,
  cityId: Uuid,
  /** The area guests see before they are accepted ("Kilimani"). */
  areaId: Uuid.nullable(),
  /** A venue we list. Guests see it only once accepted. */
  placeId: Uuid.nullable(),
  /** A private address (5-300 characters). Sealed at once; guests see it only once accepted. */
  address: z.string().trim().min(5).max(300).nullable(),
  cover: PartyCover.nullable(),
  plusOnesAllowed: z.number().int().min(0).max(5),
  /** Going guests plus their plus-ones. */
  maxGuests: z.number().int().min(2).max(500).nullable(),
  rsvpDeadline: IsoTime.nullable(),
  /** Up to 5 questions for guests (dietary needs, song requests). */
  questions: Questions,
  /** 18+: shown as "18+, bring ID". The host checks at the door (J10). */
  adultsOnly: z.boolean(),
  /** The host accepts each guest before they see the address. */
  approvalNeeded: z.boolean(),
  /** Accepted guests see the first names of who else is going. */
  showGuestList: z.boolean(),
};

export const CreatePartyBody = z.strictObject({
  ...PartyFields,
  cityId: PartyFields.cityId.optional(),
  areaId: PartyFields.areaId.optional(),
  placeId: PartyFields.placeId.optional(),
  address: PartyFields.address.optional(),
  cover: PartyFields.cover.optional(),
  plusOnesAllowed: PartyFields.plusOnesAllowed.default(0),
  maxGuests: PartyFields.maxGuests.optional(),
  rsvpDeadline: PartyFields.rsvpDeadline.optional(),
  questions: PartyFields.questions.default([]),
  adultsOnly: PartyFields.adultsOnly.default(false),
  approvalNeeded: PartyFields.approvalNeeded.default(false),
  showGuestList: PartyFields.showGuestList.default(false),
});

/** Change anything; send only what changes. `address: null` removes the address. */
export const UpdatePartyBody = z
  .strictObject({
    title: PartyFields.title,
    type: PartyFields.type,
    planDate: PartyFields.planDate,
    window: PartyFields.window,
    areaId: PartyFields.areaId,
    placeId: PartyFields.placeId,
    address: PartyFields.address,
    cover: PartyFields.cover,
    plusOnesAllowed: PartyFields.plusOnesAllowed,
    maxGuests: PartyFields.maxGuests,
    rsvpDeadline: PartyFields.rsvpDeadline,
    questions: PartyFields.questions,
    adultsOnly: PartyFields.adultsOnly,
    approvalNeeded: PartyFields.approvalNeeded,
    showGuestList: PartyFields.showGuestList,
    /** Switch the share link off (people who answered keep their place) or back on. */
    linkOn: z.boolean(),
  })
  .partial()
  .refine((b) => (b.planDate === undefined) === (b.window === undefined), { message: "change the date and the time together" });

/** What the link shows before anyone signs in. Never the address or the venue. */
export const PartyPreview = z.object({
  planId: Uuid,
  title: z.string(),
  type: PartyType,
  hostFirstName: z.string().nullable(),
  planDate: IsoDate,
  window: TimeRange,
  /** The area only; the street address comes after an accepted RSVP. */
  areaName: z.string().nullable(),
  cover: PartyCover.nullable(),
  adultsOnly: z.boolean(),
  plusOnesAllowed: z.number().int(),
  rsvpDeadline: IsoTime.nullable(),
  questions: z.array(z.string()),
  approvalNeeded: z.boolean(),
  /** Can a new guest answer? False after the RSVP deadline or the start, when full, or when the link is off. */
  joinable: z.boolean(),
  /** Can a guest who already answered change it? False after the RSVP deadline or the start, or when called off. */
  rsvpOpen: z.boolean(),
  /** Accepted guests going, plus their plus-ones. */
  goingCount: z.number().int(),
  status: PartyStatus,
});
export type PartyPreview = z.infer<typeof PartyPreview>;

export const MyRsvp = z.object({
  answer: RsvpAnswer,
  /** The host let you in (always true when the party needs no approval). */
  accepted: z.boolean(),
  /** The host said no. */
  declined: z.boolean(),
  answers: z.record(z.string(), z.string()),
  plusOnes: z.number().int(),
  updatedAt: IsoTime,
});

export const PartyVenue = z.object({ placeId: Uuid, name: z.string(), areaName: z.string().nullable() });

export const PartyCounts = z.object({
  going: z.number().int(),
  maybe: z.number().int(),
  cant: z.number().int(),
  /** Waiting for the host to accept (going or maybe). */
  waiting: z.number().int(),
  plusOnes: z.number().int(),
});

/** Only for the host and co-hosts. */
export const PartyHostDetails = z.object({
  linkCode: z.string(),
  linkOn: z.boolean(),
  maxGuests: z.number().int().nullable(),
  showGuestList: z.boolean(),
  counts: PartyCounts,
});

/**
 * The party for whoever asks: the host sees everything; an accepted guest sees the address, the
 * venue and (if the host allows) who is going; anyone else sees the preview and their own RSVP.
 */
export const PartyView = z.object({
  party: PartyPreview,
  role: z.enum(["host", "guest"]),
  rsvp: MyRsvp.nullable(),
  address: z.string().nullable(),
  venue: PartyVenue.nullable(),
  /** First names of accepted guests who are going, when the host shows the guest list. */
  whoIsGoing: z.array(z.string()).nullable(),
  host: PartyHostDetails.nullable(),
});
export type PartyView = z.infer<typeof PartyView>;

export const RsvpBody = z.strictObject({
  /** The share link's code. Needed the first time you answer. */
  linkCode: LinkCode.optional(),
  answer: RsvpAnswer,
  /** Answers to the host's questions, keyed by the question as written. */
  answers: z.record(z.string().max(120), z.string().trim().max(300)).default({}),
  plusOnes: z.number().int().min(0).max(5).default(0),
  /** Never needed. Pages from before pxanyage still send it. */
  confirmed18Plus: z.boolean().default(false),
});

export const PartyGuest = z.object({
  userId: Uuid,
  firstName: z.string().nullable(),
  kind: z.enum(["member", "guest"]),
  answer: RsvpAnswer,
  accepted: z.boolean(),
  declined: z.boolean(),
  plusOnes: z.number().int(),
  answers: z.record(z.string(), z.string()),
  confirmed18Plus: z.boolean(),
  answeredAt: IsoTime,
});
export const PartyGuestList = z.object({ guests: z.array(PartyGuest), counts: PartyCounts });

/** Where a guest stands with the host: not decided yet, let in, or told "not this time". */
export const GuestStanding = z.enum(["waiting", "let_in", "refused"]);
export type GuestStanding = z.infer<typeof GuestStanding>;

export const DecideGuestBody = z.strictObject({
  accept: z.boolean(),
  /**
   * How the guest stood on the page that was tapped. When the answer has been given from another phone
   * meanwhile, the tap is refused (409) instead of turning that answer round. Not given: not checked.
   */
  was: GuestStanding.optional(),
});

export const PartyMessage = z.object({ id: Uuid, body: z.string(), createdAt: IsoTime });
export const PartyMessageList = z.object({ messages: z.array(PartyMessage) });
export const PostPartyMessageBody = z.strictObject({ body: z.string().trim().min(1).max(1000) });

export const ReportPartyBody = z.strictObject({
  reason: z.enum(["spam", "safety", "harassment", "other"]),
  details: z.string().trim().max(500).optional(),
  /** Needed if you have not answered the invite (you have only the link). */
  linkCode: LinkCode.optional(),
});
export const ReportResponse = z.object({ reportId: Uuid });

export const MyPartyItem = z.object({
  planId: Uuid,
  title: z.string(),
  planDate: IsoDate,
  window: TimeRange,
  status: PartyStatus,
  role: z.enum(["host", "guest"]),
  answer: RsvpAnswer.nullable(),
});
export const MyPartyList = z.object({ parties: z.array(MyPartyItem) });

const r = <const T extends RouteDef>(def: T): T => def;
const PartyParams = z.strictObject({ planId: Uuid });

export const partyRoutes = {
  createParty: r({ method: "POST", path: "/parties", access: "member", limit: "plan_create", body: CreatePartyBody,
    response: PartyView, status: 201, summary: "Host a party. Returns the share link code; the address is sealed at once." }),
  listMyParties: r({ method: "GET", path: "/parties", access: "user", limit: "read", response: MyPartyList, status: 200,
    summary: "Parties you host or have answered, soonest first." }),
  partyPreview: r({ method: "GET", path: "/parties/link/:linkCode", access: "public", limit: "preview",
    params: z.strictObject({ linkCode: LinkCode }), response: PartyPreview, status: 200,
    summary: "What a party link shows before you sign in. Never the address or the venue." }),
  getMyParty: r({ method: "GET", path: "/parties/:planId", access: "user", limit: "read", params: PartyParams,
    query: z.strictObject({ linkCode: LinkCode.optional() }), response: PartyView, status: 200,
    summary: "The party as you may see it: the address and venue only for the host and accepted guests. Before your first answer, send the link code." }),
  updateParty: r({ method: "PATCH", path: "/parties/:planId", access: "user", limit: "write", params: PartyParams,
    body: UpdatePartyBody, response: PartyView, status: 200,
    summary: "Change the party (host). Guests who are coming hear about a new time or place." }),
  cancelParty: r({ method: "POST", path: "/parties/:planId/cancel", access: "user", limit: "write", params: PartyParams,
    response: PartyView, status: 200, summary: "Call the party off (host). Those who answered going or maybe get a notice, if they have the app and notices on." }),
  rsvpParty: r({ method: "PUT", path: "/parties/:planId/rsvp", access: "user", limit: "write", params: PartyParams,
    body: RsvpBody, response: PartyView, status: 200,
    summary: "Going, maybe or can't go, with plus-ones and answers. The first answer needs the link code." }),
  listPartyGuests: r({ method: "GET", path: "/parties/:planId/guests", access: "user", limit: "read", params: PartyParams,
    response: PartyGuestList, status: 200, summary: "Everyone who answered, with their answers (host)." }),
  decidePartyGuest: r({ method: "POST", path: "/parties/:planId/guests/:userId/decision", access: "user", limit: "write",
    params: z.strictObject({ planId: Uuid, userId: Uuid }), body: DecideGuestBody, response: PartyGuest, status: 200,
    summary: "Let a guest in, or say no (host). An accepted guest then sees the address." }),
  listPartyMessages: r({ method: "GET", path: "/parties/:planId/messages", access: "user", limit: "read",
    params: PartyParams, response: PartyMessageList, status: 200,
    summary: "The host's messages to guests, newest first (host and accepted guests)." }),
  postPartyMessage: r({ method: "POST", path: "/parties/:planId/messages", access: "user", limit: "chat",
    params: PartyParams, body: PostPartyMessageBody, response: PartyMessage, status: 201,
    summary: "Message every accepted guest who is going or maybe (host)." }),
  reportParty: r({ method: "POST", path: "/parties/:planId/report", access: "user", limit: "write", params: PartyParams,
    body: ReportPartyBody, response: ReportResponse, status: 201, summary: "Report a party (spam, a safety worry)." }),
} as const;

