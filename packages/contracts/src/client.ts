import { ErrorBody, type ErrorCode } from "./common";
import { fillPath, routes, type RequestOf, type ResponseOf, type RouteName } from "./routes";

export class ApiCallError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | "network",
    message: string,
    readonly retryAfterSeconds?: number,
    /** Field-level detail, when the API sends it (for example `livePlanId` on a repeat 409). */
    readonly issues?: { path: string; message: string }[],
  ) {
    super(message);
    this.name = "ApiCallError";
  }
}

export interface ClientOptions {
  baseUrl: string;
  /** Returns the current access token, or null when signed out. */
  getToken?: () => string | null | Promise<string | null>;
  fetch?: typeof fetch;
  /** Check every response against the contract (on in tests and dev builds). */
  validate?: boolean;
  headers?: Record<string, string>;
}

export interface Client {
  call<N extends RouteName>(name: N, req?: RequestOf<N>): Promise<ResponseOf<N>>;
}

/** A typed client for apps/api. One method, keyed by route name, so every call is checked. */
export function createClient(opts: ClientOptions): Client {
  const f = opts.fetch ?? fetch;
  return {
    async call(name, req) {
      const def = routes[name];
      const r = (req ?? {}) as { params?: Record<string, string>; query?: Record<string, unknown>; body?: unknown };
      let url = opts.baseUrl.replace(/\/$/, "") + fillPath(def.path, r.params);
      if (r.query) {
        const qs = new URLSearchParams();
        for (const [k, v] of Object.entries(r.query)) {
          if (v === undefined || v === null) continue;
          qs.set(k, typeof v === "object" ? `${(v as { lat: number }).lat},${(v as { lng: number }).lng}` : String(v));
        }
        const s = qs.toString();
        if (s) url += `?${s}`;
      }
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
      let json: unknown = undefined;
      try {
        json = text ? JSON.parse(text) : undefined;
      } catch {
        // A proxy's HTML page or a cut-off body: not ours to read.
        throw new ApiCallError(res.status, res.ok ? "internal" : "unavailable", `HTTP ${res.status}: not a JSON answer`);
      }
      if (!res.ok) {
        const parsed = ErrorBody.safeParse(json);
        if (parsed.success) {
          const e = parsed.data.error;
          throw new ApiCallError(res.status, e.code, e.message, e.retryAfterSeconds, e.issues);
        }
        // A newer API may send a code this app does not know yet: keep its message.
        const loose = json as { error?: { message?: unknown } } | undefined;
        const msg = typeof loose?.error?.message === "string" ? loose.error.message : `HTTP ${res.status}`;
        throw new ApiCallError(res.status, "internal", msg);
      }
      if (opts.validate) return def.response.parse(json) as never;
      return json as never;
    },
  };
}
