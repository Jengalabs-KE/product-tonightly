/**
 * Send us an event or a missing place (B31; J2, O16; screen 46).
 *
 * 1. Optional: `startPosterUpload` gives a one-time link to upload a poster photo (events only).
 * 2. `createSubmission` with a link, pasted text, the poster, or nothing (fill it in by hand).
 *    Tonightly reads what it can and returns the fields it found, for you to check.
 * 3. `confirmSubmission` with the checked fields. A person on our team checks it before anyone
 *    sees it; you get a notification when they decide.
 * Routes live here; `routes.ts` spreads `submissionRoutes` into the route table.
 */
import { z } from "zod";
import { CurrencyCode, IsoTime, Ok, Uuid } from "./common";
import type { RouteDef } from "./routes";

export const SubmissionKind = z.enum(["event", "place"]);
export const SubmissionChannel = z.enum(["app", "web"]);
/** The top-level categories (B08 seed). */
export const SubmissionCategory = z.enum([
  "food", "drinks", "nightlife", "events", "hospitality", "business", "family", "culture", "wellness", "getaways",
]);
/** draft: waiting for you to check the fields (kept 7 days). in_review: with our team. */
export const SubmissionStatus = z.enum(["draft", "in_review", "accepted", "rejected"]);
export const ReadFrom = z.enum(["poster", "link", "text", "nothing"]);

const HttpsUrl = z.url({ protocol: /^https?$/ }).max(500);
const Short = (max: number) => z.string().trim().min(1).max(max);

/** Event fields. In a draft any may be missing; `confirmSubmission` needs the four marked. */
export const EventFields = z.strictObject({
  /** Needed. */
  title: Short(120),
  /** Needed. */
  category: SubmissionCategory,
  /** Needed. With the offset, for example 2027-02-12T21:00:00+03:00. */
  startsAt: IsoTime,
  endsAt: IsoTime,
  /** Needed: the venue as written ("Pulse Club, Westlands"). */
  venueName: Short(120),
  /** The venue, if it is a place we list. */
  placeId: Uuid,
  /** A business or promoter name, never a private person's. */
  organiser: Short(120),
  priceFromMinor: z.number().int().min(0).max(100_000_000),
  currency: CurrencyCode,
  ticketUrl: HttpsUrl,
  ageLimit: z.number().int().min(0).max(25),
  dressCode: Short(80),
  performers: z.array(Short(80)).max(10),
  description: Short(600),
}).partial();
export type EventFields = z.infer<typeof EventFields>;

/** Place fields. `confirmSubmission` needs a name, a category, an address or an area, and the map pin (lat, lng). */
export const PlaceFields = z.strictObject({
  name: Short(120),
  category: SubmissionCategory,
  subcategory: Short(60),
  address: Short(200),
  areaName: Short(60),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  /** The business's own number. */
  phone: z.string().trim().min(7).max(20).regex(/^\+?[0-9 ()-]+$/),
  website: HttpsUrl,
  instagram: z.string().trim().regex(/^@?[A-Za-z0-9_.]{1,30}$/),
  description: Short(600),
}).partial();
export type PlaceFields = z.infer<typeof PlaceFields>;

export const StartPosterUploadBody = z.strictObject({
  contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  /** File size in bytes; at most 5 MB. */
  bytes: z.number().int().min(1).max(5 * 1024 * 1024),
});
export const PosterUpload = z.object({
  /** Send this back as `posterPath` in createSubmission. */
  posterPath: z.string(),
  /** PUT the file here, with the same content type. Works once. */
  uploadUrl: z.url(),
  expiresAt: IsoTime,
});

export const CreateSubmissionBody = z
  .strictObject({
    kind: SubmissionKind,
    channel: SubmissionChannel,
    /** A ticket page, venue site or post about it. */
    link: HttpsUrl.optional(),
    /** Pasted or forwarded text (an invite, a caption). */
    text: z.string().trim().min(3).max(2000).optional(),
    /** From startPosterUpload (events only). */
    posterPath: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/).optional(),
  })
  .refine((b) => !(b.kind === "place" && b.posterPath), { message: "posters are for events", path: ["posterPath"] });

export const Submission = z.object({
  id: Uuid,
  kind: SubmissionKind,
  status: SubmissionStatus,
  readFrom: ReadFrom,
  /** The fields as they stand: what we read, then what you checked. */
  fields: z.union([EventFields, PlaceFields]),
  /** Fields still needed before you can send it. */
  missing: z.array(z.string()),
  /** How sure the reading was (0 to 1), when something was read. */
  confidence: z.number().min(0).max(1).nullable(),
  hasPoster: z.boolean(),
  consentReusePoster: z.boolean(),
  createdAt: IsoTime,
  sentAt: IsoTime.nullable(),
  decidedAt: IsoTime.nullable(),
});
export type Submission = z.infer<typeof Submission>;
export const SubmissionList = z.object({ submissions: z.array(Submission) });

/** For staff: a short-lived link to a submission's poster in the private bucket. */
export const PosterLink = z.object({ url: z.url(), expiresAt: IsoTime });

export const ConfirmSubmissionBody = z.union([
  z.strictObject({
    kind: z.literal("event"),
    fields: EventFields,
    /** You may share this with us: you made it, or it is public. */
    hasRights: z.literal(true),
    /** We may show the poster on the event page. Off: it is deleted 30 days after the decision. */
    consentReusePoster: z.boolean().default(false),
  }),
  z.strictObject({ kind: z.literal("place"), fields: PlaceFields, hasRights: z.literal(true) }),
]);

const r = <const T extends RouteDef>(def: T): T => def;
const SubmissionParams = z.strictObject({ submissionId: Uuid });

export const submissionRoutes = {
  startPosterUpload: r({ method: "POST", path: "/submissions/poster-uploads", access: "user", limit: "write",
    body: StartPosterUploadBody, response: PosterUpload, status: 201,
    summary: "A one-time link to upload a poster photo (5 MB at most)." }),
  createSubmission: r({ method: "POST", path: "/submissions", access: "user", limit: "write", body: CreateSubmissionBody,
    response: Submission, status: 201, summary: "Send a link, text or poster. Returns what we read, for you to check." }),
  listMySubmissions: r({ method: "GET", path: "/submissions", access: "user", limit: "read", response: SubmissionList,
    status: 200, summary: "What you sent us and where each one is." }),
  getSubmission: r({ method: "GET", path: "/submissions/:submissionId", access: "user", limit: "read",
    params: SubmissionParams, response: Submission, status: 200, summary: "One of your submissions." }),
  confirmSubmission: r({ method: "POST", path: "/submissions/:submissionId/confirm", access: "user", limit: "write",
    params: SubmissionParams, body: ConfirmSubmissionBody, response: Submission, status: 200,
    summary: "Send the checked fields to our team. A person checks every one." }),
  staffPosterLink: r({ method: "GET", path: "/staff/submissions/:submissionId/poster", access: "staff",
    staffRoles: ["curator", "moderator", "ops", "founder"], limit: "staff", params: SubmissionParams, response: PosterLink,
    status: 200, summary: "A 10-minute link to a submitted poster, for the verification queue (staff)." }),
  withdrawSubmission: r({ method: "DELETE", path: "/submissions/:submissionId", access: "user", limit: "write",
    params: SubmissionParams, response: Ok, status: 200, summary: "Take back a submission we have not decided yet." }),
} as const;
