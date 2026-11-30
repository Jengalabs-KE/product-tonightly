import type { RouteDef, StaffRole } from "@tonightly/contracts";
import type { Context, Hono } from "hono";
import type { z } from "zod";
import type { Deps } from "../../deps";
import { safeEqual } from "../../lib/crypto";
import { ApiError, bad, forbidden, unauthorised } from "../../lib/errors";
import { type AuthInfo, callerIp, staffRolesOf } from "../../lib/http";
import { CLASS_LIMITS, ipKey } from "../../lib/limits";
import { verifyAccessToken } from "../auth/tokens";

/**
 * Binds routes from a contract table onto the Hono app with the same rules as B09's binder
 * (lib/http.ts mountRoutes): who may call, the staff gateway, the rate-limit class, strict input,
 * and only the contract's fields in the response. B09's binder reads its own table only; this one
 * takes any table, so B22's routes work before they move into packages/contracts. When B09's
 * binder takes a table (requested in STATUS.md), this file can go.
 */
type Out<T> = T extends z.ZodType ? z.output<T> : never;
type In<T> = T extends z.ZodType ? z.output<T> : Record<string, never>;

export interface ExtraCtx<D extends RouteDef> {
  deps: Deps;
  auth: AuthInfo | null;
  user: AuthInfo;
  ip: string;
  params: D extends { params: infer P } ? In<P> : Record<string, never>;
  query: D extends { query: infer Q } ? In<Q> : Record<string, never>;
  body: D extends { body: infer B } ? In<B> : undefined;
}
export type ExtraHandler<D extends RouteDef> = (ctx: ExtraCtx<D>) => Promise<Out<D["response"]>>;
export type ExtraHandlers<T extends Record<string, RouteDef>> = { [N in keyof T]: ExtraHandler<T[N]> };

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
  if (row.status === "suspended") throw forbidden("This account is suspended.");
  return { userId: claims.sub, sessionId: claims.sid, kind: row.kind };
}

function parse(schema: z.ZodType | undefined, value: unknown, where: string): unknown {
  if (!schema) return where === "body" ? undefined : {};
  const r = schema.safeParse(value);
  if (!r.success) throw bad(`Check the ${where}.`, r.error.issues.map((i) => ({ path: [where, ...i.path.map(String)].join("."), message: i.message })));
  return r.data;
}

export function mountExtraRoutes<T extends Record<string, RouteDef>>(app: Hono, deps: Deps, table: T, handlers: ExtraHandlers<T>): void {
  for (const name of Object.keys(table) as (keyof T & string)[]) {
    const def = table[name]!;
    const fn = handlers[name] as unknown as ExtraHandler<RouteDef>;
    app.on(def.method, def.path, async (c) => {
      const auth = await resolveAuth(deps, c);
      const ip = callerIp(c, deps.config.trustProxy);
      if (def.access !== "public" && !auth) throw unauthorised();
      if (def.access === "member" && auth?.kind === "guest")
        throw new ApiError(403, "guest_not_allowed", "Get the app to do this. Web guests can join and vote in Plans.");
      if (def.access === "staff") {
        const secret = deps.config.staffGatewaySecret;
        if (secret && !safeEqual(c.req.header("x-staff-gateway") ?? "", secret)) throw forbidden("Staff tools open only through the staff gateway.");
        const roles = await staffRolesOf(deps, auth!.userId);
        const need = (def.staffRoles ?? []) as readonly StaffRole[];
        if (!roles.some((r) => need.includes(r))) throw forbidden("Your staff role can't do this.");
      }
      await deps.limiter.hit(CLASS_LIMITS[def.limit], auth ? `user:${auth.userId}` : `ip:${ipKey(ip)}`);
      const params = parse(def.params, c.req.param(), "params");
      const rawQuery: Record<string, string> = {};
      for (const [k, v] of Object.entries(c.req.queries())) rawQuery[k] = v[0] ?? "";
      const query = parse(def.query, rawQuery, "query");
      let body: unknown = undefined;
      if (def.body) {
        let json: unknown;
        try {
          json = await c.req.json();
        } catch {
          throw bad("Send a JSON body.");
        }
        body = parse(def.body, json, "body");
      }
      const ctx = {
        deps,
        auth,
        get user(): AuthInfo {
          if (!auth) throw unauthorised();
          return auth;
        },
        ip,
        params,
        query,
        body,
      } as unknown as ExtraCtx<RouteDef>;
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
