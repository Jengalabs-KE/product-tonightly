/**
 * The venue listing routes (plan/19 row 2.10, venue claims as a source). Mounted by `buildApp` with
 * `mountVenue(app, deps)`; the route table is `venueListingRoutes` in contract.ts
 * (`extraRouteTables.venue` in app.ts). Same rules as B09's binder (`src/lib/http.ts`): a live
 * session, members only (web guests are refused), rate limits per person, strict params and body,
 * and the answer is checked against the contract before it leaves.
 */
import type { Context, Hono } from "hono";
import type { Deps } from "../../deps";
import { ApiError, bad, forbidden, unauthorised } from "../../lib/errors";
import type { AuthInfo } from "../../lib/http";
import { CLASS_LIMITS } from "../../lib/limits";
import { verifyAccessToken } from "../auth/tokens";
import { ConfirmListingBody, VenueParams, venueListingRoutes, type VenueListingRouteName } from "./contract";
import { confirmListing, getListing, updateListing } from "./listing";

export { venueListingRoutes } from "./contract";

async function resolveAuth(deps: Deps, c: Context): Promise<AuthInfo> {
  const h = c.req.header("authorization");
  if (!h) throw unauthorised();
  const m = /^Bearer\s+(\S+)$/i.exec(h);
  if (!m) throw unauthorised("Send the access token as: Authorization: Bearer <token>.");
  const claims = await verifyAccessToken(deps.config, m[1]!);
  if (!claims) throw new ApiError(401, "session_ended", "Your sign-in has expired. Sign in again.");
  const [row] = await deps.db.service(null, (tx) => tx<{ kind: "member" | "guest"; status: string }[]>`
    select u.kind, u.status from public.api_sessions s join public.users u on u.id = s.user_id
     where s.id = ${claims.sid} and s.user_id = ${claims.sub} and s.revoked_at is null
       and s.expires_at > now() and u.deleted_at is null`);
  if (!row) throw new ApiError(401, "session_ended", "You were signed out. Sign in again.");
  if (row.status === "suspended") throw forbidden("This account is suspended.");
  if (row.kind === "guest") throw new ApiError(403, "guest_not_allowed", "Get the app to do this. Web guests can join and vote in Plans.");
  return { userId: claims.sub, sessionId: claims.sid, kind: row.kind };
}

async function jsonBody(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw bad("Send a JSON body.");
  }
}

export interface VenueOptions {
  now?: () => Date;
}

export function mountVenue(app: Hono, deps: Deps, opts: VenueOptions = {}): void {
  const now = opts.now ?? (() => new Date());
  const on = (name: VenueListingRouteName, fn: (placeId: string, user: AuthInfo, c: Context) => Promise<unknown>) => {
    const def = venueListingRoutes[name];
    app.on(def.method, def.path, async (c) => {
      const user = await resolveAuth(deps, c);
      await deps.limiter.hit(CLASS_LIMITS[def.limit], `user:${user.userId}`);
      const params = VenueParams.safeParse(c.req.param());
      if (!params.success) throw bad("Check the params.", [{ path: "params.placeId", message: "Not a place id." }]);
      const result = await fn(params.data.placeId, user, c);
      const checked = def.response.safeParse(result);
      if (!checked.success) {
        deps.log.error("response does not match the contract", { route: name, issues: checked.error.issues.slice(0, 5).map((i) => i.path.join(".") + ": " + i.message) });
        throw new ApiError(500, "internal", "Something went wrong on our side.");
      }
      return c.json(checked.data as object, def.status);
    });
  };

  on("getVenueListing", async (placeId, user) => ({ listing: await getListing(deps, placeId, user.userId, now()) }));
  // The body is checked inside the transaction (the tag list and the city's date come from there).
  on("updateVenueListing", async (placeId, user, c) => ({ listing: await updateListing(deps, placeId, user.userId, await jsonBody(c), now()) }));
  on("confirmVenueListing", async (placeId, user, c) => {
    const b = ConfirmListingBody.safeParse(await jsonBody(c));
    if (!b.success) throw bad("Say which details are still right.", b.error.issues.map((i) => ({ path: ["body", ...i.path.map(String)].join("."), message: i.message })));
    return { listing: await confirmListing(deps, placeId, user.userId, b.data.fields, now(), b.data.website) };
  });
}
