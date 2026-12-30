import { z } from "zod";
import { CurrencyCode, IsoDate, IsoTime, Platform, Uuid } from "./common";
import { UserKind } from "./auth";
import { readLink } from "./shareLink";

export const UpdateMeBody = z
  .strictObject({
    firstName: z.string().trim().min(1).max(40),
    handle: z.string().regex(/^[a-z0-9_.]{3,30}$/),
    cityId: Uuid.nullable(),
    language: z.string().regex(/^[a-z]{2}(-[A-Z]{2})?$/),
    /** Apps from before pxanyage only: a "no" is kept as `saidUnder18`. */
    declared18Plus: z.boolean(),
    saidUnder18: z.boolean(),
    /** An object in the user's own folder: "<user id>/<file>". */
    photoPath: z.string().max(300).nullable(),
  })
  .partial();

export const Audience = z.enum(["everyone", "friends", "only_me"]);
export const Privacy = z.strictObject({
  visits: Audience,
  takes: Audience,
  plans: Audience,
  hideFromSearch: z.boolean(),
});
export const Persona = z.enum(["student", "young_professional", "founder_exec", "family", "visitor"]);

export const Profile = z.object({
  bio: z.string().nullable(),
  favouriteCuisine: z.string().nullable(),
  homeAreaId: Uuid.nullable(),
  persona: Persona.nullable(),
  privacy: Privacy,
});
export const UpdateProfileBody = z
  .strictObject({
    bio: z.string().max(300).nullable(),
    favouriteCuisine: z.string().max(60).nullable(),
    homeAreaId: Uuid.nullable(),
    persona: Persona.nullable(),
    privacy: Privacy.partial(),
  })
  .partial();

const Tag = z.string().trim().min(1).max(40);

/**
 * The taste pick at sign-up (pb2, prototype v3 "taste"): tile ids from packages/ranking TASTE_TILES,
 * in the order tapped. Unknown ids are ignored. It becomes the person's starting taste profile, which
 * the suggestion engine reads only while their personalisation consent is yes.
 */
export const PutTasteBody = z.strictObject({
  tiles: z.array(z.string().regex(/^[a-z0-9-]{2,40}$/)).max(24),
  persona: Persona.optional(),
});
export const TasteResponse = z.object({
  /** False when a profile learned from what the person did already exists: it is kept. */
  saved: z.boolean(),
  categoryWeights: z.record(z.string(), z.number()),
  topTags: z.array(z.string()),
  /** Whether suggestions use it now (the personalisation consent). */
  personalised: z.boolean(),
});
/** The picks the account holds, as tile ids. Null: it holds none (never picked, or cleared by a no to personalisation). */
export const MyTasteResponse = z.object({ tiles: z.array(z.string()).nullable() });
/** Sensitive: owner only. Needs the sensitive_profile consent, except maxSpendMinor, currency and cantTravelAreaIds. */
export const Sensitive = z.object({
  allergies: z.array(Tag).max(30),
  intolerances: z.array(Tag).max(30),
  diet: z.array(Tag).max(10),
  faithRules: z.array(Tag).max(10),
  dateOfBirth: IsoDate.nullable(),
  usualStartAreas: z.array(Uuid).max(5),
  usualSpendMinor: z.number().int().nonnegative().nullable(),
  currency: CurrencyCode.nullable(),
  /** pt38: the most this person wants to spend per head. A hard limit on every plan unless they set one for the plan. */
  maxSpendMinor: z.number().int().nonnegative().max(100_000_000).nullable(),
  /** pt38: areas this person can't travel to. A hard limit. */
  cantTravelAreaIds: z.array(Uuid).max(20),
});
/** The food facts alone: allergies, diet and faith rules. */
export const FoodFacts = Sensitive.pick({ allergies: true, diet: true, faithRules: true });
/**
 * Each list that is sent replaces the one on the account. `was`: the food facts the sender read before it changed them.
 * If the account holds others by now, nothing is saved (409 conflict), so the sender reads again first. Builds from
 * before it do not send it.
 */
export const PutSensitiveBody = Sensitive.partial().extend({ was: FoodFacts.strict().optional() }).strict();
export const SensitiveResponse = z.object({ sensitive: Sensitive.nullable() });

export const PublicProfile = z.object({
  id: Uuid,
  handle: z.string().nullable(),
  firstName: z.string().nullable(),
  photoPath: z.string().nullable(),
  cityId: Uuid.nullable(),
  kind: UserKind,
  bio: z.string().nullable(),
  favouriteCuisine: z.string().nullable(),
  persona: Persona.nullable(),
});
export const PublicProfileList = z.object({ users: z.array(PublicProfile) });

export const RegisterDeviceBody = z.strictObject({
  pushToken: z.string().min(10).max(300),
  platform: Platform,
  appVersion: z.string().max(30).optional(),
});
export const Device = z.object({
  id: Uuid,
  platform: Platform,
  appVersion: z.string().nullable(),
  lastSeen: IsoTime,
});
export const DeviceResponse = z.object({ device: Device });

export const ConsentType = z.enum([
  "location",
  "contacts",
  "microphone",
  "notifications",
  "sensitive_profile",
  "personalisation",
  "marketing",
  "whatsapp_reminders",
  "ai_assistant",
]);
export const Consent = z.object({
  type: ConsentType,
  granted: z.boolean(),
  wordingVersion: z.string(),
  surface: z.string(),
  at: IsoTime,
});
export const ConsentList = z.object({ consents: z.array(Consent) });
export const RecordConsentBody = z.strictObject({
  type: ConsentType,
  granted: z.boolean(),
  wordingVersion: z.string().regex(/^[a-z0-9_.-]{1,40}$/),
  surface: z.string().regex(/^[a-z0-9_.-]{1,40}$/),
  /**
   * The `at` of the last answer for this consent that the client had got from the API when the person answered; null: it
   * knew of none. With it, a yes is refused (409 answered_since) when a no was saved since, on another device or late.
   * A no is never refused. Left out: saved as it comes.
   */
  lastKnownAt: IsoTime.nullable().optional(),
});
export const ConsentResponse = z.object({ consent: Consent });

export const SaveTarget = z
  .strictObject({
    placeId: Uuid.optional(),
    eventId: Uuid.optional(),
    /** pf23: a thing to do. */
    activityId: Uuid.optional(),
    folder: z.string().trim().min(1).max(40).optional(),
    /** T27: a TikTok or Instagram link kept as the person's own private note on a place save. */
    sourceLink: z.string().max(2000).optional(),
  })
  .refine((b) => b.sourceLink === undefined || readLink(b.sourceLink).ok, {
    message: "That link isn't from TikTok or Instagram.",
    path: ["sourceLink"],
  })
  .refine((b) => b.sourceLink === undefined || !!b.placeId, {
    message: "A link goes with a place.",
    path: ["sourceLink"],
  })
  .refine((b) => [b.placeId, b.eventId, b.activityId].filter(Boolean).length === 1, {
    message: "send exactly one of placeId, eventId or activityId",
  });
export const Save = z.object({
  id: Uuid,
  placeId: Uuid.nullable(),
  eventId: Uuid.nullable(),
  collectionId: Uuid.nullable(),
  /** pf23: set when the saved thing is a thing to do. */
  activityId: Uuid.nullable().optional(),
  folder: z.string().nullable(),
  /** The link this save came from. Only ever sent to its owner. */
  sourceLink: z.string().nullable().optional(),
  createdAt: IsoTime,
});
export const SaveResponse = z.object({ save: Save });
export const SaveList = z.object({ saves: z.array(Save) });
/** An app that can open a saved thing to do asks with things=1. An older one is sent places and events only. */
export const SaveListQuery = z.object({ things: z.literal("1").optional() });

export const FollowResponse = z.object({ following: z.boolean() });
