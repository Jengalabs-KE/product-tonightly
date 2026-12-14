/**
 * Mounts the pb5 routes (Tilly booking on demo venues) with exactly the rules of B09's route binder
 * (`src/lib/http.ts`), as G4's `../self/binder.ts` does: signed-in members only (no web guests),
 * rate limits, strict params and body, and only the fields the contract names leave the server.
 * It goes when `tillyBookingRoutes` is spread into `routes` by the integrator (README).
 */
import type { Context, Hono } from "hono";
import type { z } from "zod";
import type { Deps } from "../../../deps";
import { ApiError, bad, forbidden, unauthorised } from "../../../lib/errors";
import { callerIp, type AuthInfo } from "../../../lib/http";
import { CLASS_LIMITS, ipKey } from "../../../lib/limits";
import { verifyAccessToken } from "../../auth/tokens";
import { tillyBookingRoutes, type TillyBookingRouteName, type TillyBookingRoutes } from "./contract";

type Out<T> = T extends z.ZodType ? z.output<T> : undefined;
type Parsed<N extends TillyBookingRouteName> = {
  params: TillyBookingRoutes[N] extends { params: infer P } ? Out<P> : Record<string, never>;
  query: TillyBookingRoutes[N] extends { query: infer Q } ? Out<Q> : Record<string, never>;
  body: TillyBookingRoutes[N] extends { body: infer B } ? Out<B> : undefined;
};
export type AgentResponseOf<N extends TillyBookingRouteName> = Out<TillyBookingRoutes[N]["response"]>;

export interface AgentCtx<N extends TillyBookingRouteName> extends Parsed<N> {
  deps: Deps;
  auth: AuthInfo | null;
  user: AuthInfo;
  ip: string;
  deviceId: string | null;
  c: Context;
}
export type AgentHandler<N extends TillyBookingRouteName> = (ctx: AgentCtx<N>) => Promise<AgentResponseOf<N>>;
export type AgentHandlers = { [N in TillyBookingRouteName]?: AgentHandler<N> };

export function agentHandler<N extends TillyBookingRouteName>(_name: N, fn: AgentHandler<N>): AgentHandler<N> {
  return fn;
}

async function resolveAuth(deps: Deps, c: Context): Promise<AuthInfo | null> {
  const h = c.req.header("authorization");
  if (!h) return null;
  const m = /^Bearer\s+(\S+)$/i.exec(h);
  if (!m) throw unauthorised("Send the access token as: Authorization: Bearer <token>.");
  const claims = await verifyAccessToken(deps.config, m[1]!);
  if (!claims) throw new ApiError(401, "session_ended", "Your sign-in has expired. Sign in again.");
  // The session must still be live: signing out, or staff ending it, stops the token at once.
  const [row] = await deps.db.service(null, (tx) => tx<{ kind: "member" | "guest"; status: string }[]>`
    select u.kind, u.status from public.api_sessions s join public.users u on u.id = s.user_id
     where s.id = ${claims.sid} and s.user_id = ${claims.sub} and s.revoked_at is null
       and s.expires_at > now() and u.deleted_at is null`);
  if (!row) throw new ApiError(401, "session_ended", "You were signed out. Sign in again.");
  if (row.status === "suspended") throw forbidden("This account is suspended.");
  return { userId: claims.sub, sessionId: claims.sid, kind: row.kind };
}

function issuesOf(e: z.ZodError, where: string) {
  return e.issues.map((i) => ({ path: [where, ...i.path.map(String)].join("."), message: i.message }));
}

function parseWith(schema: z.ZodType | undefined, value: unknown, where: string): unknown {
  if (!schema) return where === "body" ? undefined : {};
  const r = schema.safeParse(value);
  if (!r.success) throw bad(`Check the ${where}.`, issuesOf(r.error, where));
  return r.data;
}

export function mountTillyBookingRoutes(app: Hono, deps: Deps, handlers: AgentHandlers): void {
  for (const name of Object.keys(handlers) as TillyBookingRouteName[]) {
    const def = tillyBookingRoutes[name] as TillyBookingRoutes[TillyBookingRouteName];
    const fn = handlers[name] as AgentHandler<TillyBookingRouteName>;
    app.on(def.method, def.path, async (c) => {
      const auth = await resolveAuth(deps, c);
      const ip = callerIp(c, deps.config.trustProxy);
      const deviceId = c.req.header("x-device-id")?.slice(0, 128) ?? null;

      // Every pb5 route needs a signed-in caller.
      if (!auth) throw unauthorised();
      // Web guests never ask Tilly to book or see its booking routes (G4 rule).
      if (def.access === "member" && auth.kind === "guest")
        throw new ApiError(403, "guest_not_allowed", "Get the app to do this. Web guests can join and vote in Plans.");

      await deps.limiter.hit(CLASS_LIMITS[def.limit], auth ? `user:${auth.userId}` : `ip:${ipKey(ip)}`);

      const params = parseWith("params" in def ? def.params : undefined, c.req.param(), "params");
      const rawQuery: Record<string, string> = {};
      for (const [k, v] of Object.entries(c.req.queries())) rawQuery[k] = v[0] ?? "";
      // No pb5 route takes a query: any query string is refused, as a strict empty query would.
      const query = parseWith(undefined, rawQuery, "query");
      if (Object.keys(rawQuery).length) throw bad("Check the query.");
      let body: unknown = undefined;
      if ("body" in def && def.body) {
        let json: unknown;
        try {
          json = await c.req.json();
        } catch {
          throw bad("Send a JSON body.");
        }
        body = parseWith(def.body, json, "body");
      }

      const ctx = {
        deps,
        auth,
        get user(): AuthInfo {
          if (!auth) throw unauthorised();
          return auth;
        },
        ip,
        deviceId,
        c,
        params,
        query,
        body,
      } as unknown as AgentCtx<TillyBookingRouteName>;
      const result = await fn(ctx);
      // Only what the contract names leaves the server: unknown fields are dropped here.
      const checked = def.response.safeParse(result);
      if (!checked.success) {
        deps.log.error("response does not match the contract", { route: name, issues: checked.error.issues.slice(0, 5).map((i) => i.path.join(".") + ": " + i.message) });
        throw new ApiError(500, "internal", "Something went wrong on our side.");
      }
      return c.json(checked.data as object, def.status);
    });
  }
}
