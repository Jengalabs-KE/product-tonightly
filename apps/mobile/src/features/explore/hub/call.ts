import { ApiCallError, ErrorBody, fillPath } from "@tonightly/contracts";
import { API_URL } from "@/src/shell/config";
import type { SessionStore } from "@/src/shell/session";
import { hubRoutes, type HubResponses, type HubRouteName } from "./routes";

export type HubRequest = {
  params?: Record<string, string>;
  query?: Record<string, string | number | boolean | readonly string[] | null | undefined>;
  body?: unknown;
};

export interface HubCallDeps {
  session: Pick<SessionStore, "getAccessToken" | "invalidateAccess" | "getState">;
  deviceId: string;
  baseUrl?: string;
  fetch?: typeof fetch;
}

export type HubCaller = <N extends HubRouteName>(name: N, req?: HubRequest) => Promise<HubResponses[N]>;

function encode(query: HubRequest["query"]): string {
  if (!query) return "";
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) {
      if (v.length) qs.set(k, v.join(","));
    } else qs.set(k, String(v));
  }
  const s = qs.toString();
  return s ? `?${s}` : "";
}

async function once(d: HubCallDeps, name: HubRouteName, req: HubRequest, token: string | null): Promise<unknown> {
  const def = hubRoutes[name];
  const url = (d.baseUrl ?? API_URL).replace(/\/$/, "") + fillPath(def.path, req.params) + encode(req.query);
  const headers: Record<string, string> = { accept: "application/json", "x-device-id": d.deviceId };
  if (token) headers.authorization = `Bearer ${token}`;
  if (req.body !== undefined) headers["content-type"] = "application/json";
  let res: Response;
  try {
    res = await (d.fetch ?? fetch)(url, { method: def.method, headers, body: req.body === undefined ? undefined : JSON.stringify(req.body) });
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
    if (parsed.success) throw new ApiCallError(res.status, parsed.data.error.code, parsed.data.error.message, parsed.data.error.retryAfterSeconds);
    throw new ApiCallError(res.status, "internal", `HTTP ${res.status}`);
  }
  return json;
}

/**
 * A caller for the routes in routes.ts, with the same session rules as the shell's contracts
 * client: the current access token, and one retry with a fresh token after a 401.
 */
export function makeHubCaller(d: HubCallDeps): HubCaller {
  return (async (name: HubRouteName, req: HubRequest = {}) => {
    const token = await d.session.getAccessToken();
    try {
      return await once(d, name, req, token);
    } catch (e) {
      if (!(e instanceof ApiCallError) || e.status !== 401 || !token || d.session.getState().status !== "signedIn") throw e;
      d.session.invalidateAccess(token);
      const fresh = await d.session.getAccessToken();
      if (!fresh || fresh === token) throw e;
      return once(d, name, req, fresh);
    }
  }) as HubCaller;
}

/** The API has no such route yet (not mounted): fall back or show "not yet". */
export function isMissingRoute(e: unknown): boolean {
  return e instanceof ApiCallError && e.status === 404 && (e.code === "not_found" && /endpoint/i.test(e.message));
}
