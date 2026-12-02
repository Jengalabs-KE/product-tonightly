/**
 * The Seen contract (plan/13 V13): the Seen feed and follow-by-invite-link.
 *
 * Same shape as `packages/contracts/src/routes.ts`, so the integrator can move this file to
 * `packages/contracts/src/seen.ts` unchanged and spread `seenRoutes` into `routes` (README,
 * "Hand-over"). It imports only zod and shared contract pieces, never API code.
 *
 * Find friends from your crews uses the existing `GET /me/planned-with` (B42); this module adds no
 * second list. No route here reads, uploads or matches a contact book (decision 31).
 */
import { IsoTime, Uuid, type RouteDef } from "@tonightly/contracts";
import { z } from "zod";
import { Take } from "../takes/contract";

const r = <const T extends RouteDef>(def: T): T => def;

/** Page size of the Seen feed. */
export const SEEN_PAGE = 20;
/** Highest page a client may ask for (20 a page: the newest 1,000 items). */
export const SEEN_MAX_PAGE = 49;
/** How long an invite link lasts. */
export const INVITE_DAYS = 30;

/** An invite token: 20 bytes of payload and a 16-byte signature, both base64url. */
export const INVITE_TOKEN = /^[A-Za-z0-9_-]{27}\.[A-Za-z0-9_-]{22}$/;

export const SeenPerson = z.object({
  id: Uuid,
  handle: z.string().nullable(),
  firstName: z.string().nullable(),
  photoPath: z.string().nullable(),
});

export const SeenItem = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("take"),
    id: Uuid,
    at: IsoTime,
    take: Take,
    /** The place or event, for the card's context line and illustration. */
    name: z.string(),
    category: z.string().nullable(),
    /** Why a person you don't follow is here: "In your crew Friday lot". Null for people you follow. */
    why: z.string().nullable(),
  }),
  z.object({
    kind: z.literal("visit"),
    id: Uuid,
    at: IsoTime,
    who: SeenPerson,
    target: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("place"), placeId: Uuid }),
      z.object({ kind: z.literal("event"), eventId: Uuid }),
    ]),
    name: z.string(),
    category: z.string().nullable(),
    /** "Street food · Westlands". */
    meta: z.string().nullable(),
    /** How many others from the Plan went (never who). */
    withCount: z.number().int().min(0),
    /** The day only. */
    visitDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    why: z.string().nullable(),
  }),
]);
export type SeenItem = z.infer<typeof SeenItem>;

export const SeenFeed = z.object({
  items: z.array(SeenItem),
  /**
   * You follow nobody and share no crew yet, so the feed is empty. The screen shows ways to find
   * friends instead. Seen never fills itself with strangers.
   */
  coldStart: z.boolean(),
  /** Pass back as `page` for more; null on the last page. */
  nextPage: z.number().int().nullable(),
});
export type SeenFeed = z.infer<typeof SeenFeed>;

export const SeenQuery = z.strictObject({
  page: z.coerce.number().int().min(0).max(SEEN_MAX_PAGE).default(0),
});

export const InviteLink = z.object({
  token: z.string().regex(INVITE_TOKEN),
  /** The web page that opens the invite: `/seen/invite/<token>`. */
  path: z.string(),
  expiresAt: IsoTime,
});

export const InviteParams = z.strictObject({ token: z.string().regex(INVITE_TOKEN, "That invite link is not complete.") });

export const InvitePreview = z.object({
  inviter: SeenPerson,
  expiresAt: IsoTime,
  /** Signed in: whether you follow them already. Signed out: null. */
  following: z.boolean().nullable(),
  /** The link is your own. */
  mine: z.boolean(),
});

export const InviteAccepted = z.object({ following: z.literal(true), user: SeenPerson });

export const seenRoutes = {
  getSeenFeed: r({ method: "GET", path: "/me/seen", access: "member", limit: "read", query: SeenQuery, response: SeenFeed, status: 200,
    summary: "Takes and shared visits from people you follow or share a crew with, newest first." }),
  createInviteLink: r({ method: "POST", path: "/me/seen/invite-link", access: "member", limit: "write", response: InviteLink, status: 201,
    summary: "A link friends open to follow you. Lasts 30 days. No contacts are read." }),
  getInvite: r({ method: "GET", path: "/seen/invites/:token", access: "public", limit: "preview", params: InviteParams, response: InvitePreview, status: 200,
    summary: "Who sent this invite link, and whether you follow them." }),
  acceptInvite: r({ method: "POST", path: "/seen/invites/:token/accept", access: "member", limit: "follow", params: InviteParams, response: InviteAccepted, status: 200,
    summary: "Follow the person who sent the invite link." }),
} as const;
export type SeenRoutes = typeof seenRoutes;
export type SeenRouteName = keyof SeenRoutes;
