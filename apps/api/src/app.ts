import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { configWarnings } from "./config";
import type { Deps } from "./deps";
import { ApiError } from "./lib/errors";
import { errorResponse, mountRoutes, type Handlers } from "./lib/http";
import { venueOutlet } from "./lib/venue-guard";
import { adminActionRoutes, mountAdmin } from "./modules/admin";
import { advisoryHandlers } from "./modules/advisory/routes";
import { approvalHandlers } from "./modules/approvals/routes";
import { authHandlers } from "./modules/auth/routes";
import { markRotationSeen } from "./modules/auth/sessions";
import { mountSelfBookings, selfBookingRoutes } from "./modules/bookings/self";
import { mountTillyBookings, tillyBookingRoutes } from "./modules/bookings/agent";
import { buzzHandlers } from "./modules/buzz/routes";
import { chatHandlers } from "./modules/chat/routes";
import { consentHandlers } from "./modules/consents/routes";
import { askRoutes, askStreamRoutes, mountAsk } from "./modules/ask";
import { crewHandlers, plannedWithHandlers } from "./modules/crews/routes";
import { followHandlers } from "./modules/follows/routes";
import { freedAlertHandlers } from "./modules/alerts/routes";
import { areaHandlers } from "./modules/freshness/routes";
import { nightHandlers } from "./modules/night/routes";
import { albumHandlers } from "./modules/night/album";
import { guestHandlers } from "./modules/guests/routes";
import { guestDataHandlers } from "./modules/guests/my-data";
import { linkoutRoutes, mountLinkouts } from "./modules/linkouts";
import { listingHandlers } from "./modules/listings/routes";
import { feedbackHandlers } from "./modules/feedback/routes";
import { termsHandlers } from "./modules/terms/routes";
import { partiesOffGate } from "./modules/parties/off";
import { partyHandlers } from "./modules/parties/routes";
import { pitchHandlers } from "./modules/pitches/routes";
import { activityHandlers } from "./modules/activities/routes";
import { discoveryHandlers } from "./modules/places/discovery";
import { todayHandlers } from "./modules/places/today";
import { placeHandlers } from "./modules/places/routes";
import { planHandlers } from "./modules/plans/routes";
import { iDecideHandlers } from "./modules/plans/i-decide";
import { iDecideWordsHandlers } from "./modules/plans/i-decide-words";
import { saveHandlers } from "./modules/saves/routes";
import { mountSeen, seenRoutes } from "./modules/seen";
import { squareUpHandlers } from "./modules/squareup/routes";
import { submissionHandlers } from "./modules/submissions/routes";
import { notifyHandlers, systemHandlers, uploadHandlers } from "./modules/system/routes";
import { mountPrivacy, privacyRoutes } from "./modules/privacy";
import { mountTakes, takeRoutes } from "./modules/takes";
import { userHandlers } from "./modules/users/routes";
import { tierHandlers } from "./modules/tiers/routes";
import { mountVenue, venueListingRoutes } from "./modules/venue";
import { voteHandlers } from "./modules/votes/routes";
// ps29 editorial lane
import { editorialHandlers } from "./modules/editorial/routes";

/**
 * The route table. One line per module. Modules owned by other workstreams (whatsapp B22,
 * ask B28, bookings B29, takes B30, parties and submissions B31, privacy B37) add their
 * handlers here with a one-line change through B09's owner (after B42: the integrator).
 * `test/route-table.test.ts` fails on a duplicate route or a module with routes that is neither
 * mounted here nor listed in `PENDING_MODULES`.
 */
export const allHandlers: Handlers = {
  ...systemHandlers,
  ...authHandlers,
  ...userHandlers,
  ...consentHandlers,
  ...crewHandlers,
  ...planHandlers,
  ...iDecideHandlers, // plan/25 "I decide": ask the group about one place
  ...iDecideWordsHandlers, // plan/25: what guests typed, for the organiser
  ...pitchHandlers,
  ...voteHandlers,
  ...chatHandlers,
  ...saveHandlers,
  ...followHandlers,
  ...placeHandlers,
  ...activityHandlers, // things to do: list and page
  ...areaHandlers, // ps25 GET /areas
  ...buzzHandlers, // pui41 buzz on place and event, and its sheet
  ...discoveryHandlers, // B25 search and feeds, wired in B42
  ...todayHandlers, // pb3: Today rows from the one engine
  ...approvalHandlers,
  ...guestHandlers, // guest page v2
  ...partyHandlers, // B31
  ...submissionHandlers, // B31
  ...notifyHandlers, // B24 settings, Activity, opened, staff dry run (B42 step 2)
  ...nightHandlers, // B16 "We're here", home safe, "Did you go?" (B42 step 2)
  ...squareUpHandlers, // B16 and B23 Square up (B42 step 2)
  ...uploadHandlers, // private buckets, one-time upload links (B42 step 2)
  ...plannedWithHandlers, // "people you planned with" (B42 step 2)
  ...advisoryHandlers, // ps30 area advisories: GET /advisories

  ...editorialHandlers, // ps29 editorial lane: GET /editorial
  ...tierHandlers, // pb2b the Plansy plan page and "Tell me when it opens"
  ...albumHandlers, // pt41 the shared album on a happened Plan, members and guests
  ...freedAlertHandlers, // pt28 "tell me if a table or ticket frees up"
  ...listingHandlers, // pf22 "Report a problem" and "Claim this page"
  ...feedbackHandlers, // pt5 the testers' feedback button
  ...termsHandlers, // pxterms proof of which terms an account agreed to
  ...guestDataHandlers, // pfgdel a guest with only a link: see and delete what we keep
};

/**
 * Modules mounted with their own contract table, until their routes move into packages/contracts
 * (each module's README, "Hand-over to B09"). They use the same rules as `mountRoutes`.
 */
export const extraRouteTables = {
  takes: takeRoutes, // B30
  ask: askRoutes, // B28, mounted by mountAsk
  askStream: askStreamRoutes, // B28's streamed POST /ask, mounted by mountAsk
  privacy: privacyRoutes, // B37r data rights, mounted by mountPrivacy
  linkouts: linkoutRoutes, // LO link-out redirect and staff counts, mounted by mountLinkouts
  admin: adminActionRoutes, // the admin console's staff actions, mounted by mountAdmin
  selfBookings: selfBookingRoutes, // G4 self-booking, mounted by mountSelfBookings
  tillyBookings: tillyBookingRoutes, // pb5 Tilly books on demo venues, mounted by mountTillyBookings
  seen: seenRoutes, // the Seen feed and invite links, mounted by mountSeen
  venue: venueListingRoutes, // ps2010 venue listing (claims as a source), mounted by mountVenue
} as const;

/**
 * Module folders with routes that `buildApp` does not mount yet, and why. Anything here is a gap the
 * route-table test allows on purpose; everything else under src/modules with routes must be mounted.
 */
export const PENDING_MODULES: Record<string, string> = {
  whatsapp: "Mounted elsewhere on purpose: B22's venue claims, WhatsApp settings and the Meta webhook need WhatsApp config at start-up; mounted by modules/whatsapp/server-main.ts until the integrator adds mountWhatsapp to buildApp",
};

export interface AppOptions {
  corsOrigins?: string[];
}

export function buildApp(deps: Deps, opts: AppOptions = {}): Hono {
  if (deps.config) for (const w of configWarnings(deps.config)) deps.log.warn(w, {});
  const app = new Hono();
  app.use("*", async (c, next) => {
    await next();
    c.header("cache-control", "no-store");
    c.header("x-content-type-options", "nosniff");
    c.header("referrer-policy", "no-referrer");
  });
  app.use(
    "*",
    cors({
      origin: opts.corsOrigins ?? Array.from({ length: 10 }, (_, i) => `http://127.0.0.1:${5180 + i}`),
      allowHeaders: ["authorization", "content-type", "x-device-id"],
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      maxAge: 600,
    }),
  );
  const limitTo = (maxSize: number) =>
    bodyLimit({ maxSize, onError: (c) => errorResponse(deps, c, new ApiError(413 as 400, "bad_request", "That request is too big.")) });
  const usual = limitTo(64 * 1024);
  const withPicture = limitTo(256 * 1024); // pt5: a tester's feedback can carry one small picture
  app.use("*", (c, next) => (c.req.path === "/feedback" ? withPicture : usual)(c, next));
  app.use("*", venueOutlet(deps)); // pt4: with testers on, no answer or redirect carries a real venue's contact
  app.use("*", markRotationSeen(deps)); // pxrefresh; before every route, whoever mounts it
  partiesOffGate(app, deps); // PARTIES off: no party route, and no party through a plan route; before every mount
  mountLinkouts(app, deps); // LO link-outs (extraRouteTables.linkouts); before mountRoutes, as the module asks
  mountRoutes(app, deps, allHandlers);
  mountTakes(app, deps); // B30's table (extraRouteTables.takes)
  mountSeen(app, deps); // the Seen feed and invite links (extraRouteTables.seen)
  mountAsk(app, deps); // B28's table and the /ask stream (extraRouteTables.ask, askStream)
  mountSelfBookings(app, deps); // G4's table (extraRouteTables.selfBookings)
  mountTillyBookings(app, deps); // pb5's table (extraRouteTables.tillyBookings)
  mountPrivacy(app, deps); // B37r data rights (extraRouteTables.privacy)
  mountAdmin(app, deps); // staff actions (extraRouteTables.admin); closed until ADMIN_AUTH_* is set
  mountVenue(app, deps); // ps2010 venue listing (extraRouteTables.venue)
  app.notFound((c) => errorResponse(deps, c, new ApiError(404, "not_found", "No such endpoint.")));
  app.onError((e, c) => errorResponse(deps, c, e));
  return app;
}
