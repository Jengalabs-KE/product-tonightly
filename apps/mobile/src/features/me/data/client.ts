import { ApiCallError, ErrorBody, fillPath } from "@tonightly/contracts";
import { useMemo } from "react";
import { API_URL } from "@/src/shell/config";
import { useShell } from "@/src/shell/Shell";
import type { SessionStore } from "@/src/shell/session";
import { b17Routes, type B17RouteName, type B17RouteTypes } from "./routes";

type Req<N extends B17RouteName> = Omit<B17RouteTypes[N], "res">;
type Res<N extends B17RouteName> = B17RouteTypes[N]["res"];

export interface B17Client {
  call<N extends B17RouteName>(name: N, ...req: keyof Req<N> extends never ? [] : [Req<N>]): Promise<Res<N>>;
}

/** The API's answer for a route it does not have (B09's `notFound`). */
const NO_ROUTE = "No such endpoint.";

/** True when the API does not serve this route yet (a `built` or `pending` route, see routes.ts). */
export function isNotServed(e: unknown): boolean {
  return e instanceof ApiCallError && e.status === 404 && e.code === "not_found" && e.message === NO_ROUTE;
}

async function once(name: B17RouteName, req: { params?: Record<string, string>; query?: Record<string, unknown>; body?: unknown } | undefined, token: string | null, deviceId: string, baseUrl: string): Promise<unknown> {
  const def = b17Routes[name];
  let url = baseUrl.replace(/\/$/, "") + fillPath(def.path, req?.params);
  if (req?.query) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(req.query)) if (v !== undefined && v !== null) qs.set(k, String(v));
    const s = qs.toString();
    if (s) url += `?${s}`;
  }
  const headers: Record<string, string> = { accept: "application/json", "x-device-id": deviceId };
  if (token) headers.authorization = `Bearer ${token}`;
  if (req?.body !== undefined) headers["content-type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(url, { method: def.method, headers, body: req?.body === undefined ? undefined : JSON.stringify(req.body) });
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
 * A caller for B17's routes (routes.ts) with the same rules as the shell's client: the session's
 * access token, `x-device-id`, and one retry after a 401 with a fresh token.
 */
export function makeB17Client(session: SessionStore, deviceId: string, baseUrl: string = API_URL): B17Client {
  return {
    async call(name, ...args) {
      const req = args[0] as Parameters<typeof once>[1];
      const token = await session.getAccessToken();
      try {
        return (await once(name, req, token, deviceId, baseUrl)) as never;
      } catch (e) {
        if (!(e instanceof ApiCallError) || e.status !== 401 || !token || session.getState().status !== "signedIn") throw e;
        session.invalidateAccess(token);
        const fresh = await session.getAccessToken();
        if (!fresh || fresh === token) throw e;
        return (await once(name, req, fresh, deviceId, baseUrl)) as never;
      }
    },
  };
}

export function useB17(): B17Client {
  const { session, deviceId } = useShell();
  return useMemo(() => makeB17Client(session, deviceId), [session, deviceId]);
}
