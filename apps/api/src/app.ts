import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import type { Deps } from "./deps";
import { ApiError } from "./lib/errors";
import { errorResponse, mountRoutes, type Handlers } from "./lib/http";
import { approvalHandlers } from "./modules/approvals/routes";
import { authHandlers } from "./modules/auth/routes";
import { chatHandlers } from "./modules/chat/routes";
import { consentHandlers } from "./modules/consents/routes";
import { askRoutes, askStreamRoutes, mountAsk } from "./modules/ask";
import { crewHandlers, plannedWithHandlers } from "./modules/crews/routes";
import { followHandlers } from "./modules/follows/routes";
import { nightHandlers } from "./modules/night/routes";
import { guestHandlers } from "./modules/guests/routes";
import { partyHandlers } from "./modules/parties/routes";
import { pitchHandlers } from "./modules/pitches/routes";
import { discoveryHandlers } from "./modules/places/discovery";
import { placeHandlers } from "./modules/places/routes";
import { planHandlers } from "./modules/plans/routes";
import { saveHandlers } from "./modules/saves/routes";
import { squareUpHandlers } from "./modules/squareup/routes";
import { submissionHandlers } from "./modules/submissions/routes";
import { notifyHandlers, systemHandlers, uploadHandlers } from "./modules/system/routes";
import { mountPrivacy, privacyRoutes } from "./modules/privacy";
import { mountTakes, takeRoutes } from "./modules/takes";
import { userHandlers } from "./modules/users/routes";
import { mountVenues, venueRoutes, type VenueMount, type VenueOptions } from "./modules/venues";
import { voteHandlers } from "./modules/votes/routes";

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
  ...pitchHandlers,
  ...voteHandlers,
  ...chatHandlers,
  ...saveHandlers,
  ...followHandlers,
  ...placeHandlers,
  ...discoveryHandlers, // B25 search and feeds, wired in B42
  ...approvalHandlers,
  ...guestHandlers, // guest page v2
  ...partyHandlers, // B31
  ...submissionHandlers, // B31
  ...notifyHandlers, // B24 settings, Activity, opened, staff dry run (B42 step 2)
  ...nightHandlers, // B16 "We're here", home safe, "Did you go?" (B42 step 2)
  ...squareUpHandlers, // B16 and B23 Square up (B42 step 2)
  ...uploadHandlers, // private buckets, one-time upload links (B42 step 2)
  ...plannedWithHandlers, // "people you planned with" (B42 step 2)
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
  venues: venueRoutes, // B44v venue routes, mounted by mountVenues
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
  /** B44v: the file store and menu reader for the venue routes (tests pass fakes). Default: Storage from the API's settings, no reader. */
  venues?: VenueOptions;
  /** Gets the venue mount, so a test can wait for menu readings still running. */
  onVenueMount?: (m: VenueMount) => void;
}

export function buildApp(deps: Deps, opts: AppOptions = {}): Hono {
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
  app.use("*", bodyLimit({ maxSize: 64 * 1024, onError: (c) => errorResponse(deps, c, new ApiError(413 as 400, "bad_request", "That request is too big.")) }));
  mountRoutes(app, deps, allHandlers);
  mountTakes(app, deps); // B30's table (extraRouteTables.takes)
  mountAsk(app, deps); // B28's table and the /ask stream (extraRouteTables.ask, askStream)
  mountPrivacy(app, deps); // B37r data rights (extraRouteTables.privacy)
  const venues = mountVenues(app, deps, opts.venues); // B44v (extraRouteTables.venues)
  opts.onVenueMount?.(venues);
  app.notFound((c) => errorResponse(deps, c, new ApiError(404, "not_found", "No such endpoint.")));
  app.onError((e, c) => errorResponse(deps, c, e));
  return app;
}
