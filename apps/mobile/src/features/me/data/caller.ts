/**
 * The plain caller for B17's routes (routes.ts), with no React or Expo imports so node tests can use
 * it. Screens use `useB17()` from ./client.
 */
import { ApiCallError, ErrorBody, fillPath } from "@tonightly/contracts";
import type { SessionStore } from "@/src/shell/session";
import { b17Routes, type B17RouteName, type B17RouteTypes } from "./routes";

type Req<N extends B17RouteName> = Omit<B17RouteTypes[N], "res">;
type Res<N extends B17RouteName> = B17RouteTypes[N]["res"];

export interface B17Client {
  call<N extends B17RouteName>(name: N, ...req: Record<string, never> extends Req<N> ? [Req<N>?] : [Req<N>]): Promise<Res<N>>;
}

/** The API's answer for a route it does not have (B09's `notFound`). */
const NO_ROUTE = "No such endpoint.";

/** True when the API does not serve this route yet (a `built` or `pending` route, see routes.ts). */
export function isNotServed(e: unknown): boolean {
  return e instanceof ApiCallError && e.status === 404 && e.code === "not_found" && e.message === NO_ROUTE;
}

/**
 * A safe name for a downloaded file: the API's `filename="…"` with only plain characters and the
 * fallback's extension, else the fallback.
 */
export function fileNameFrom(disposition: string | null, fallback: string): string {
  const m = /filename="?([^";]+)"?/i.exec(disposition ?? "");
  const name = (m?.[1] ?? "").replace(/[^A-Za-z0-9._-]/g, "").replace(/^\.+/, "");
  const ext = fallback.slice(fallback.lastIndexOf("."));
  return name.length > ext.length && name.length <= 80 && name.endsWith(ext) ? name : fallback;
}

/**
 * Reads a file answer whole. A short or broken download is an error, so a half-written file is
 * never handed on: the size must match `content-length` when the API sent one, and a zip must start
 * with the zip signature ("PK\x03\x04").
 */
async function readFile(res: Response, kind: "zip"): Promise<{ fileName: string; bytes: Uint8Array }> {
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await res.arrayBuffer());
  } catch (e) {
    throw new ApiCallError(0, "network", e instanceof Error ? e.message : "download cut off");
  }
  const length = Number(res.headers.get("content-length"));
  const whole = !res.headers.get("content-length") || !Number.isFinite(length) || length === bytes.length;
  const isZip = bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  if (!whole || !isZip) throw new ApiCallError(res.status, "unavailable", "The download didn't finish. Try again.");
  return { fileName: fileNameFrom(res.headers.get("content-disposition"), `plansy-data.${kind}`), bytes };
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
  const headers: Record<string, string> = { accept: def.file ? `application/${def.file}, application/json` : "application/json", "x-device-id": deviceId };
  if (token) headers.authorization = `Bearer ${token}`;
  if (req?.body !== undefined) headers["content-type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(url, { method: def.method, headers, body: req?.body === undefined ? undefined : JSON.stringify(req.body) });
  } catch (e) {
    throw new ApiCallError(0, "network", e instanceof Error ? e.message : "network error");
  }
  if (def.file && res.ok) return readFile(res, def.file);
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
export function makeB17Client(session: SessionStore, deviceId: string, baseUrl: string): B17Client {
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

