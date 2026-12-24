import { routes, type RequestOf, type ResponseOf, type RouteName, type Routes, type StaffRole } from "@tonightly/contracts";
import type { Context, Hono } from "hono";
import type { z } from "zod";
import type { Deps } from "../deps";
import { verifyAccessToken } from "../modules/auth/tokens";
import { isIP } from "node:net";
import { safeEqual } from "./crypto";
import { ApiError, bad, forbidden, fromPostgres, unauthorised } from "./errors";
import { CLASS_LIMITS, ipKey } from "./limits";

export interface AuthInfo {
  userId: string;
  sessionId: string;
  kind: "member" | "guest";
}

type Out<T> = T extends z.ZodType ? z.output<T> : undefined;
type Parsed<N extends RouteName> = {
  params: Routes[N] extends { params: infer P } ? Out<P> : Record<string, never>;
  query: Routes[N] extends { query: infer Q } ? Out<Q> : Record<string, never>;
  body: Routes[N] extends { body: infer B } ? Out<B> : undefined;
};

export interface HandlerCtx<N extends RouteName> extends Parsed<N> {
  deps: Deps;
  auth: AuthInfo | null;
  /** The signed-in caller. Throws 401 if there is none (public routes only). */
  user: AuthInfo;
  ip: string;
  deviceId: string | null;
  c: Context;
}

export type Handler<N extends RouteName> = (ctx: HandlerCtx<N>) => Promise<ResponseOf<N>>;
export type Handlers = { [N in RouteName]?: Handler<N> };

/** Wraps a handler so TypeScript checks it against its route. */
export function handler<N extends RouteName>(_name: N, fn: Handler<N>): Handler<N> {
  return fn;
}

/**
 * The guest web site calls the API from its own server, so every guest would share one address.
 * For guest routes and the link previews only, and only with the shared secret (GUEST_GATEWAY_SECRET,
 * set on both sides), its server may say whose browser it is. With no secret, a wrong secret or a bad address, the
 * headers are ignored.
 */
const FROM_GUEST_SITE = ["/guest/", "/plans/link/", "/parties/link/"];

export function guestClientIp(c: Context, secret: string | null | undefined): string | null {
  if (!secret || !FROM_GUEST_SITE.some((p) => c.req.path.startsWith(p))) return null;
  if (!safeEqual(c.req.header("x-guest-gateway") ?? "", secret)) return null;
  const ip = c.req.header("x-guest-client-ip")?.trim();
  return ip && isIP(ip) ? ip : null;
}

export function callerIp(c: Context, trustProxy: boolean, guestGatewaySecret?: string | null): string {
  const fromGuestSite = guestClientIp(c, guestGatewaySecret);
  if (fromGuestSite) return fromGuestSite;
  if (trustProxy) {
    // Our front door writes the visitor's address last; anything to its left was written by the caller.
    const last = c.req.header("x-forwarded-for")?.split(",").at(-1)?.trim();
    if (last && isIP(last)) return last;
  }
  const incoming = (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)?.incoming;
  return incoming?.socket?.remoteAddress ?? "unknown";
}

/** `leaving`: the call is a sign-out, which also works for an account waiting to be deleted. */
async function resolveAuth(deps: Deps, c: Context, leaving = false): Promise<AuthInfo | null> {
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
       and s.expires_at > now() and (u.deleted_at is null or ${leaving})`);
  if (!row) throw new ApiError(401, "session_ended", "You were signed out. Sign in again.");
  if (row.status === "suspended") throw forbidden("This account is suspended.");
  return { userId: claims.sub, sessionId: claims.sid, kind: row.kind };
}

export async function staffRolesOf(deps: Deps, userId: string): Promise<StaffRole[]> {
  const rows = await deps.db.service(null, (tx) => tx<{ role: StaffRole }[]>`
    select role from public.staff_roles where user_id = ${userId} order by role`);
  return rows.map((r) => r.role);
}

function issuesOf(e: z.ZodError, where: string) {
  return e.issues.map((i) => ({ path: [where, ...i.path.map(String)].join("."), message: i.message }));
}

function parseWith<T extends z.ZodType | undefined>(schema: T, value: unknown, where: string): unknown {
  if (!schema) return where === "body" ? undefined : {};
  const r = schema.safeParse(value);
  if (!r.success) throw bad(`Check the ${where}.`, issuesOf(r.error, where));
  return r.data;
}

/** Registers every handled route from the contract on the Hono app. */
export function mountRoutes(app: Hono, deps: Deps, handlers: Handlers): void {
  for (const name of Object.keys(handlers) as RouteName[]) {
    const def = routes[name] as Routes[RouteName];
    const fn = handlers[name] as Handler<RouteName>;
    app.on(def.method, def.path, async (c) => {
      const auth = await resolveAuth(deps, c, name === "signOut");
      const ip = callerIp(c, deps.config.trustProxy, deps.config.guestGatewaySecret);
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

      await deps.limiter.hit(CLASS_LIMITS[def.limit], auth ? `user:${auth.userId}` : `ip:${ipKey(ip)}`);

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
      } as unknown as HandlerCtx<RouteName>;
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

export function errorResponse(deps: Deps, c: Context, e: unknown): Response {
  let err: ApiError;
  if (e instanceof ApiError) err = e;
  else {
    const pg = fromPostgres(e);
    if (pg) err = pg;
    else {
      deps.log.error("unhandled error", {
        path: c.req.routePath,
        method: c.req.method,
        error: e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 300) : "unknown",
      });
      err = new ApiError(500, "internal", "Something went wrong on our side.");
    }
  }
  if (err.retryAfterSeconds) c.header("retry-after", String(err.retryAfterSeconds));
  return c.json(
    {
      error: {
        code: err.code,
        message: err.message,
        ...(err.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {}),
        ...(err.issues ? { issues: err.issues } : {}),
      },
    },
    err.status as 400,
  );
}

export type { RequestOf };
