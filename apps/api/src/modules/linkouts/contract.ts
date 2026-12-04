/**
 * The link-out contract (plan/13 row LO): the redirect that counts a tap, and the two staff reads.
 *
 * Same shape as the route tables in `packages/contracts`, so the integrator can move this file there
 * unchanged. One difference: `linkOut` answers with a redirect, not JSON, so it names no response
 * schema (`redirect: true`, status 302). It imports only zod and the shared pieces of the contract,
 * never API code. The handlers are in `index.ts` (`mountLinkouts`); this table says what they do.
 */
import { StaffRole, Uuid, type RouteDef } from "@tonightly/contracts";
import { z } from "zod";

/** What a link-out belongs to. */
export const LinkoutKind = z.enum(["place", "event"]);
/** Where the tap goes. `ticket` is for events only. */
export const LinkoutTargetName = z.enum(["ticket", "venue_site", "directions", "ride"]);
/** Map apps a `directions` link can open. Default: google. */
export const LinkoutMap = z.enum(["google", "apple", "osm"]);
/** Ride apps a `ride` link can open. Default: uber. */
export const LinkoutRide = z.enum(["uber"]);

/** A kind, target or id that is not one of these answers 404 "No such link", not 400. */
export const LinkOutParams = z.strictObject({ kind: LinkoutKind, id: Uuid, target: LinkoutTargetName });

/** There is no `to`: a request that sends one (even empty) answers 400, because the destination is never the caller's. */
export const LinkOutQuery = z.object({
  map: LinkoutMap.optional(),
  ride: LinkoutRide.optional(),
  /** A visitor token the API signed for the app, so one person counts once. A bad one never blocks the link. */
  v: z.string().optional(),
});

export const LinkoutCountsQuery = z.object({
  /** How many days back, today included. */
  days: z.coerce.number().int().min(1).max(90).default(30),
});

const Count = z.number().int().nonnegative();

export const LinkoutCounts = z.object({
  subject: z.object({ kind: LinkoutKind, id: Uuid }),
  /** First and last day of the window, in the listing's own time zone. */
  from: z.iso.date(),
  to: z.iso.date(),
  /** Only days and targets with at least one tap. */
  days: z.array(z.object({ day: z.iso.date(), target: LinkoutTargetName, clicks: Count })),
  totals: z.object({ ticket: Count, venue_site: Count, directions: Count, ride: Count }),
});
export type LinkoutCounts = z.infer<typeof LinkoutCounts>;

/** A JSON route, or a redirect (no response schema). */
export type LinkoutRouteDef = Omit<RouteDef, "response" | "status"> &
  ({ response: z.ZodType; status: 200 } | { redirect: true; status: 302 });

const r = <const T extends LinkoutRouteDef>(def: T): T => def;

/** The counts are for staff: any staff role may read them (`requireStaff` in index.ts). */
const ANY_STAFF: readonly StaffRole[] = StaffRole.options;

/**
 * All three routes use the `read` limit, counted per caller IP (signed in or not).
 * The staff reads also need the staff gateway header where one is set, like every staff route.
 */
export const linkoutRoutes = {
  linkOut: r({ method: "GET", path: "/out/:kind/:id/:target", access: "public", limit: "read", params: LinkOutParams,
    query: LinkOutQuery, redirect: true, status: 302,
    summary: "Count the tap, then send the person to the link held on the place or event (ticket, venue site, directions, ride)." }),
  getPlaceLinkouts: r({ method: "GET", path: "/places/:placeId/linkouts", access: "staff", staffRoles: ANY_STAFF, limit: "read",
    params: z.strictObject({ placeId: Uuid }), query: LinkoutCountsQuery, response: LinkoutCounts, status: 200,
    summary: "Daily link-out counts for a live place, by target. Staff only." }),
  getEventLinkouts: r({ method: "GET", path: "/events/:eventId/linkouts", access: "staff", staffRoles: ANY_STAFF, limit: "read",
    params: z.strictObject({ eventId: Uuid }), query: LinkoutCountsQuery, response: LinkoutCounts, status: 200,
    summary: "Daily link-out counts for a live event, by target. Staff only." }),
} as const;

export type LinkoutRoutes = typeof linkoutRoutes;
export type LinkoutRouteName = keyof LinkoutRoutes;
