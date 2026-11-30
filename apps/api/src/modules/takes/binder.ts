/**
 * Mounts the Takes routes on the API with exactly the rules of B09's route binder
 * (`src/lib/http.ts`): who may call, staff roles and the gateway header, rate limits, strict
 * params, query and body, and only the fields the contract names leave the server.
 *
 * Why a copy: the route table (`src/app.ts`) and `packages/contracts` are B09's. Until B09 moves
 * `contract.ts` into the contract package and spreads `takeHandlers` into `allHandlers`, the API
 * mounts this module with one line: `mountTakeRoutes(app, deps)` (README, "Hand-over to B09").
 * After that move this file is deleted.
 */
import type { StaffRole } from "@tonightly/contracts";
import type { Context, Hono } from "hono";
import type { z } from "zod";
import type { Deps } from "../../deps";
import { safeEqual } from "../../lib/crypto";
import { ApiError, bad, forbidden, unauthorised } from "../../lib/errors";
import { callerIp, staffRolesOf, type AuthInfo } from "../../lib/http";
import { CLASS_LIMITS, ipKey, type Limit } from "../../lib/limits";
import { verifyAccessToken } from "../auth/tokens";
import { takeRoutes, type TakeLimitClass, type TakeRouteName, type TakeRoutes } from "./contract";

/** Limits for this module's own classes (plan/01 6.5: caps on Takes; docs/product/06 rate limits). */
export const TAKE_CLASS_LIMITS: Record<TakeLimitClass, Limit[]> = {
  // The 5-a-day and 1-per-place rules are checked in the handler; this stops edit storms.
  take_write: [{ name: "take_write.hour", windowSeconds: 3600, max: 30 }],
  react: [{ name: "react.hour", windowSeconds: 3600, max: 300 }],
  comment: [
    { name: "comment.hour", windowSeconds: 3600, max: 30 },
    { name: "comment.day", windowSeconds: 86400, max: 100 },
  ],
  report: [
    { name: "report.hour", windowSeconds: 3600, max: 20 },
    { name: "report.day", windowSeconds: 86400, max: 50 },
  ],
  location_check: [{ name: "location_check.hour", windowSeconds: 3600, max: 30 }],
};

type Out<T> = T extends z.ZodType ? z.output<T> : undefined;
type In<T> = T extends z.ZodType ? z.input<T> : never;
type Parsed<N extends TakeRouteName> = {
  params: TakeRoutes[N] extends { params: infer P } ? Out<P> : Record<string, never>;
  query: TakeRoutes[N] extends { query: infer Q } ? Out<Q> : Record<string, never>;
  body: TakeRoutes[N] extends { body: infer B } ? Out<B> : undefined;
};
export type TakeResponseOf<N extends TakeRouteName> = Out<TakeRoutes[N]["response"]>;
export type TakeRequestOf<N extends TakeRouteName> = (TakeRoutes[N] extends { params: infer P } ? { params: In<P> } : { params?: never }) &
  (TakeRoutes[N] extends { query: infer Q } ? { query?: In<Q> } : { query?: never }) &
  (TakeRoutes[N] extends { body: infer B } ? { body: In<B> } : { body?: never });

export interface TakeCtx<N extends TakeRouteName> extends Parsed<N> {
  deps: Deps;
  auth: AuthInfo | null;
  user: AuthInfo;
  ip: string;
  deviceId: string | null;
  c: Context;
}
export type TakeHandler<N extends TakeRouteName> = (ctx: TakeCtx<N>) => Promise<TakeResponseOf<N>>;
export type TakeHandlers = { [N in TakeRouteName]?: TakeHandler<N> };

export function takeHandler<N extends TakeRouteName>(_name: N, fn: TakeHandler<N>): TakeHandler<N> {
  return fn;
}

async function resolveAuth(deps: Deps, c: Context, allowSuspended: boolean): Promise<AuthInfo | null> {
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
  if (row.status === "suspended" && !allowSuspended)
    throw forbidden("This account is suspended. You can still read why, and appeal once, from your notices.");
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

function limitsFor(cls: string): Limit[] {
  return (TAKE_CLASS_LIMITS as Record<string, Limit[]>)[cls] ?? (CLASS_LIMITS as Record<string, Limit[]>)[cls] ?? [];
}

export function mountTakeRoutes(app: Hono, deps: Deps, handlers: TakeHandlers): void {
  for (const name of Object.keys(handlers) as TakeRouteName[]) {
    const def = takeRoutes[name] as TakeRoutes[TakeRouteName];
    const fn = handlers[name] as TakeHandler<TakeRouteName>;
    app.on(def.method, def.path, async (c) => {
      const auth = await resolveAuth(deps, c, "allowSuspended" in def && def.allowSuspended === true);
      const ip = callerIp(c, deps.config.trustProxy);
      const deviceId = c.req.header("x-device-id")?.slice(0, 128) ?? null;

      if (def.access !== "public" && !auth) throw unauthorised();
      if (def.access === "member" && auth?.kind === "guest")
        throw new ApiError(403, "guest_not_allowed", "Get the app to do this. Web guests can join and vote in Plans.");
      if (def.access === "staff") {
        const secret = deps.config.staffGatewaySecret;
        if (secret && !safeEqual(c.req.header("x-staff-gateway") ?? "", secret)) throw forbidden("Staff tools open only through the staff gateway.");
        const roles = await staffRolesOf(deps, auth!.userId);
        const need = "staffRoles" in def ? (def.staffRoles as readonly StaffRole[]) : [];
        if (!roles.some((r) => need.includes(r))) throw forbidden("Your staff role can't do this.");
      }

      await deps.limiter.hit(limitsFor(def.limit), auth ? `user:${auth.userId}` : `ip:${ipKey(ip)}`);

      const params = parseWith("params" in def ? def.params : undefined, c.req.param(), "params");
      const rawQuery: Record<string, string> = {};
      for (const [k, v] of Object.entries(c.req.queries())) rawQuery[k] = v[0] ?? "";
      const query = parseWith("query" in def ? def.query : undefined, rawQuery, "query");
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
      } as unknown as TakeCtx<TakeRouteName>;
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
