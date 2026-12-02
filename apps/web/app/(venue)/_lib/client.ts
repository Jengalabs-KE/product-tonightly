/**
 * The typed caller for the venue routes in routes.ts. It works exactly like createClient in
 * @tonightly/contracts (same headers, same error class, same JSON rules), but over the venue table,
 * and refuses `pending` routes with "opens soon" (none since B44v).
 */
import { ApiCallError, ErrorBody, fillPath } from "@tonightly/contracts";
import { NotOpenYet } from "./errors";
import { venueRoutes, type VenueRouteDef, type VenueRequestOf, type VenueResponseOf, type VenueRouteName } from "./routes";

export type VenueClientOptions = {
  baseUrl: string;
  getToken?: () => string | null | Promise<string | null>;
  headers?: Record<string, string>;
  fetch?: typeof fetch;
  /** Route table to call over. Only tests pass this (to prove a pending route is refused); the page uses `venueRoutes`. */
  routes?: Record<string, VenueRouteDef>;
};

export type VenueCaller = <N extends VenueRouteName>(name: N, req?: VenueRequestOf<N>) => Promise<VenueResponseOf<N>>;

export function buildUrl(base: string, path: string, params?: Record<string, string>, query?: Record<string, unknown>): string {
  let url = base.replace(/\/$/, "") + fillPath(path, params);
  if (query) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null) qs.set(k, String(v));
    const s = qs.toString();
    if (s) url += `?${s}`;
  }
  return url;
}

export function createVenueCaller(opts: VenueClientOptions): VenueCaller {
  const f = opts.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(20_000) }));
  return async (name, req) => {
    const def = (opts.routes ?? venueRoutes)[name];
    if (!def) throw new NotOpenYet(name);
    if (def.backend === "pending") throw new NotOpenYet(name);
    const base = opts.baseUrl;
    const r = (req ?? {}) as { params?: Record<string, string>; query?: Record<string, unknown>; body?: unknown };
    const url = buildUrl(base, def.path, r.params, r.query);
    const headers: Record<string, string> = { accept: "application/json", ...opts.headers };
    const token = await opts.getToken?.();
    if (token) headers.authorization = `Bearer ${token}`;
    if (r.body !== undefined) headers["content-type"] = "application/json";
    let res: Response;
    try {
      res = await f(url, { method: def.method, headers, body: r.body === undefined ? undefined : JSON.stringify(r.body) });
    } catch (e) {
      throw new ApiCallError(0, "network", e instanceof Error ? e.message : "network error");
    }
    const text = await res.text();
    let json: unknown;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      throw new ApiCallError(res.status, res.ok ? "internal" : "unavailable", `HTTP ${res.status}: not a JSON answer`);
    }
    if (!res.ok) {
      const parsed = ErrorBody.safeParse(json);
      if (parsed.success) {
        const e = parsed.data.error;
        throw new ApiCallError(res.status, e.code, e.message, e.retryAfterSeconds);
      }
      const loose = json as { error?: { message?: unknown } } | undefined;
      throw new ApiCallError(res.status, "internal", typeof loose?.error?.message === "string" ? loose.error.message : `HTTP ${res.status}`);
    }
    return json as never;
  };
}
