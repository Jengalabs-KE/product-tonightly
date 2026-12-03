/**
 * Mounts the Seen routes with the same rules as the shared route binder (`src/lib/http.ts`): who may
 * call, rate limits, strict params and query, and only the fields the contract names leave the server.
 *
 * Why a copy: `src/app.ts` and `packages/contracts` belong to the integrator. Until `seenRoutes` moves
 * into the contract package and `seenHandlers` into `allHandlers`, the API mounts this module with one
 * line in `buildApp`: `mountSeen(app, deps)` (README, "Hand-over"). After that move this file goes.
 */
import type { Context, Hono } from "hono";
import type { z } from "zod";
import type { Deps } from "../../deps";
import { ApiError, bad, unauthorised } from "../../lib/errors";
import { callerIp, type AuthInfo } from "../../lib/http";
import { CLASS_LIMITS, ipKey } from "../../lib/limits";
import { verifyAccessToken } from "../auth/tokens";
import { seenRoutes, type SeenRouteName, type SeenRoutes } from "./seen-contract";

type Out<T> = T extends z.ZodType ? z.output<T> : undefined;
type In<T> = T extends z.ZodType ? z.input<T> : never;
type Parsed<N extends SeenRouteName> = {
  params: SeenRoutes[N] extends { params: infer P } ? Out<P> : Record<string, never>;
  query: SeenRoutes[N] extends { query: infer Q } ? Out<Q> : Record<string, never>;
};
export type SeenResponseOf<N extends SeenRouteName> = Out<SeenRoutes[N]["response"]>;
export type SeenRequestOf<N extends SeenRouteName> = (SeenRoutes[N] extends { params: infer P } ? { params: In<P> } : { params?: never }) &
  (SeenRoutes[N] extends { query: infer Q } ? { query?: In<Q> } : { query?: never });

export interface SeenCtx<N extends SeenRouteName> extends Parsed<N> {
  deps: Deps;
  auth: AuthInfo | null;
  /** The signed-in caller; throws 401 if there is none. */
  user: AuthInfo;
  ip: string;
  c: Context;
}
export type SeenHandler<N extends SeenRouteName> = (ctx: SeenCtx<N>) => Promise<SeenResponseOf<N>>;
export type SeenHandlers = { [N in SeenRouteName]: SeenHandler<N> };

export function seenHandler<N extends SeenRouteName>(_name: N, fn: SeenHandler<N>): SeenHandler<N> {
  return fn;
}

async function resolveAuth(deps: Deps, c: Context): Promise<AuthInfo | null> {
  const h = c.req.header("authorization");
  if (!h) return null;
  const m = /^Bearer\s+(\S+)$/i.exec(h);
  if (!m) throw unauthorised("Send the access token as: Authorization: Bearer <token>.");
  const claims = await verifyAccessToken(deps.config, m[1]!);
  if (!claims) throw new ApiError(401, "session_ended", "Your sign-in has expired. Sign in again.");
  const [row] = await deps.db.service(null, (tx) => tx<{ kind: "member" | "guest"; status: string }[]>`
    select u.kind, u.status from public.api_sessions s join public.users u on u.id = s.user_id
     where s.id = ${claims.sid} and s.user_id = ${claims.sub} and s.revoked_at is null
       and s.expires_at > now() and u.deleted_at is null`);
  if (!row) throw new ApiError(401, "session_ended", "You were signed out. Sign in again.");
  if (row.status === "suspended") throw new ApiError(403, "forbidden", "This account is suspended.");
  return { userId: claims.sub, sessionId: claims.sid, kind: row.kind };
}

function parseWith(schema: z.ZodType | undefined, value: unknown, where: string): unknown {
  if (!schema) return {};
  const r = schema.safeParse(value);
  if (!r.success) throw bad(`Check the ${where}.`, r.error.issues.map((i) => ({ path: [where, ...i.path.map(String)].join("."), message: i.message })));
  return r.data;
}

/** Puts every Seen route on the app. */
export function mountSeenRoutes(app: Hono, deps: Deps, handlers: SeenHandlers): void {
  for (const name of Object.keys(seenRoutes) as SeenRouteName[]) {
    const def = seenRoutes[name] as SeenRoutes[SeenRouteName];
    const fn = handlers[name] as SeenHandler<SeenRouteName>;
    app.on(def.method, def.path, async (c) => {
      const auth = await resolveAuth(deps, c);
      const ip = callerIp(c, deps.config.trustProxy);
      if (def.access !== "public" && !auth) throw unauthorised();
      if (def.access === "member" && auth?.kind === "guest")
        throw new ApiError(403, "guest_not_allowed", "Get the app to do this. Web guests can join and vote in Plans.");
      await deps.limiter.hit(CLASS_LIMITS[def.limit], auth ? `user:${auth.userId}` : `ip:${ipKey(ip)}`);

      const params = parseWith("params" in def ? def.params : undefined, c.req.param(), "params");
      const rawQuery: Record<string, string> = {};
      for (const [k, v] of Object.entries(c.req.queries())) rawQuery[k] = v[0] ?? "";
      const query = parseWith("query" in def ? def.query : undefined, rawQuery, "query");
      // No Seen route takes a body; an empty or stray one is ignored, never parsed.

      const ctx = {
        deps,
        auth,
        get user(): AuthInfo {
          if (!auth) throw unauthorised();
          return auth;
        },
        ip,
        c,
        params,
        query,
      } as unknown as SeenCtx<SeenRouteName>;
      const result = await fn(ctx);
      const checked = def.response.safeParse(result);
      if (!checked.success) {
        deps.log.error("response does not match the contract", { route: name, issues: checked.error.issues.slice(0, 5).map((i) => i.path.join(".") + ": " + i.message) });
        throw new ApiError(500, "internal", "Something went wrong on our side.");
      }
      return c.json(checked.data as object, def.status);
    });
  }
}
