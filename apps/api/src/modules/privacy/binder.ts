/**
 * Mounts the privacy routes with the rules of B09's route binder (`src/lib/http.ts`), with two
 * differences that the data rights need:
 *
 * - An account waiting for deletion may still call these routes. Everywhere else it is signed out
 *   (`users.deleted_at` set), but here the person can see the date and cancel.
 * - A suspended account may call them too: a suspension never takes away the right to a copy of
 *   your data or to leave.
 *
 * `downloadMyData` answers with a zip; the others with JSON checked against the contract.
 */
import type { Context, Hono } from "hono";
import type { Deps } from "../../deps";
import { ApiError, bad, unauthorised } from "../../lib/errors";
import type { AuthInfo } from "../../lib/http";
import type { Limit } from "../../lib/limits";
import { verifyAccessToken } from "../auth/tokens";
import { privacyRoutes, type PrivacyLimitClass, type PrivacyRouteDef, type PrivacyRouteName } from "./contract";
import type { PrivacyHandlers } from "./routes";

export const PRIVACY_CLASS_LIMITS: Record<PrivacyLimitClass, Limit[]> = {
  // A full export reads every table that names the person: a few a day is plenty.
  data_export: [
    { name: "data_export.hour", windowSeconds: 3600, max: 3 },
    { name: "data_export.day", windowSeconds: 86400, max: 10 },
  ],
  data_delete: [{ name: "data_delete.hour", windowSeconds: 3600, max: 60 }],
};

export interface PrivacyCtx {
  deps: Deps;
  user: AuthInfo;
  body: unknown;
  c: Context;
}

async function resolveAuth(deps: Deps, c: Context): Promise<AuthInfo> {
  const h = c.req.header("authorization");
  if (!h) throw unauthorised();
  const m = /^Bearer\s+(\S+)$/i.exec(h);
  if (!m) throw unauthorised("Send the access token as: Authorization: Bearer <token>.");
  const claims = await verifyAccessToken(deps.config, m[1]!);
  if (!claims) throw new ApiError(401, "session_ended", "Your sign-in has expired. Sign in again.");
  // Unlike every other route: `deleted_at` may be set (deletion pending), and suspension is allowed.
  const [row] = await deps.db.service(null, (tx) => tx<{ kind: "member" | "guest" }[]>`
    select u.kind from public.api_sessions s join public.users u on u.id = s.user_id
     where s.id = ${claims.sid} and s.user_id = ${claims.sub} and s.revoked_at is null and s.expires_at > now()`);
  if (!row) throw new ApiError(401, "session_ended", "You were signed out. Sign in again.");
  return { userId: claims.sub, sessionId: claims.sid, kind: row.kind };
}

export function mountPrivacyRoutes(app: Hono, deps: Deps, handlers: PrivacyHandlers): void {
  for (const name of Object.keys(privacyRoutes) as PrivacyRouteName[]) {
    const def = privacyRoutes[name] as PrivacyRouteDef;
    const fn = handlers[name];
    app.on(def.method, def.path, async (c) => {
      const user = await resolveAuth(deps, c);
      await deps.limiter.hit(PRIVACY_CLASS_LIMITS[def.limit], `user:${user.userId}`);

      let body: unknown = undefined;
      if (def.body) {
        let json: unknown;
        try {
          json = await c.req.json();
        } catch {
          throw bad("Send a JSON body.");
        }
        const r = def.body.safeParse(json);
        if (!r.success) throw bad("Check the body.", r.error.issues.map((i) => ({ path: ["body", ...i.path.map(String)].join("."), message: i.message })));
        body = r.data;
      }

      const result = await fn({ deps, user, body, c });
      if (def.file) return result as Response;
      const checked = def.response!.safeParse(result);
      if (!checked.success) {
        deps.log.error("response does not match the contract", { route: name, issues: checked.error.issues.slice(0, 5).map((i) => i.path.join(".") + ": " + i.message) });
        throw new ApiError(500, "internal", "Something went wrong on our side.");
      }
      return c.json(checked.data as object, def.status);
    });
  }
}
