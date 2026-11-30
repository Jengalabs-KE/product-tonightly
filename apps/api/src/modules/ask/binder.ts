import type { RouteDef } from "@tonightly/contracts";
import type { Context, Hono } from "hono";
import type { z } from "zod";
import type { Deps } from "../../deps";
import { ApiError, bad, forbidden, unauthorised } from "../../lib/errors";
import { type AuthInfo, callerIp } from "../../lib/http";
import { CLASS_LIMITS, ipKey } from "../../lib/limits";
import { verifyAccessToken } from "../auth/tokens";
import type { AskRoutes } from "./contract";

/**
 * Binds the Ask routes with the same rules as B09's binder (lib/http.ts mountRoutes): who may call,
 * the rate-limit class, strict input, and only the contract's fields in the response. B09's binder
 * reads its own table only; when it takes a table (requested in STATUS.md), this file can go, and
 * `callerAuth` can use B09's own `resolveAuth` once it is exported.
 */
type Out<T> = T extends z.ZodType ? z.output<T> : never;
type In<T> = T extends z.ZodType ? z.output<T> : Record<string, never>;

export interface AskCtx<D extends RouteDef> {
  deps: Deps;
  auth: AuthInfo | null;
  user: AuthInfo;
  ip: string;
  deviceId: string | null;
  signal: AbortSignal;
  params: D extends { params: infer P } ? In<P> : Record<string, never>;
  query: D extends { query: infer Q } ? In<Q> : Record<string, never>;
  body: D extends { body: infer B } ? In<B> : undefined;
}
export type AskHandler<D extends RouteDef> = (ctx: AskCtx<D>) => Promise<Out<D["response"]>>;
export type AskHandlers = { [N in keyof AskRoutes]: AskHandler<AskRoutes[N]> };

/** The signed-in caller, checked as B09 does: a live session of a user who is not deleted or suspended. */
export async function callerAuth(deps: Deps, c: Context): Promise<AuthInfo | null> {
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

export async function jsonBody(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw bad("Send a JSON body.");
  }
}

export function mountAskRoutes(app: Hono, deps: Deps, table: AskRoutes, handlers: AskHandlers): void {
  for (const name of Object.keys(table) as (keyof AskRoutes)[]) {
    const def = table[name] as RouteDef;
    const fn = handlers[name] as unknown as AskHandler<RouteDef>;
    app.on(def.method, def.path, async (c) => {
      const auth = await callerAuth(deps, c);
      const ip = callerIp(c, deps.config.trustProxy);
      if (def.access !== "public" && !auth) throw unauthorised();
      if (def.access === "member" && auth?.kind === "guest")
        throw new ApiError(403, "guest_not_allowed", "Get the app to do this. Web guests can join and vote in Plans.");
      await deps.limiter.hit(CLASS_LIMITS[def.limit], auth ? `user:${auth.userId}` : `ip:${ipKey(ip)}`);
      const params = parse(def.params, c.req.param(), "params");
      const rawQuery: Record<string, string> = {};
      for (const [k, v] of Object.entries(c.req.queries())) rawQuery[k] = v[0] ?? "";
      const query = parse(def.query, rawQuery, "query");
      // An empty body counts as {} so defaults apply (POST /plans/:id/tilly-picks with nothing in it).
      const raw = def.body ? ((await c.req.raw.clone().text()).trim() === "" ? {} : await jsonBody(c)) : undefined;
      const body = def.body ? parse(def.body, raw, "body") : undefined;
      const ctx = {
        deps,
        auth,
        get user(): AuthInfo {
          if (!auth) throw unauthorised();
          return auth;
        },
        ip,
        deviceId: c.req.header("x-device-id")?.slice(0, 128) ?? null,
        signal: c.req.raw.signal,
        params,
        query,
        body,
      } as unknown as AskCtx<RouteDef>;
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
