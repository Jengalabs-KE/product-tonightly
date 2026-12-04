/**
 * The thing-to-do page's real source: `GET /activities/:activityId` and the save calls, over the same session
 * rules as the rest of the app (the current access token, and one retry with a fresh one after a 401).
 *
 * The route is not in packages/contracts yet, so this file makes the call itself, as explore/hub/call.ts does for
 * its own routes. When the contracts entry lands, replace `request` with `api.call("getActivity", ...)`.
 * Until the API takes `activityId` on `PUT /me/saves`, a save is answered with an error and the page says so.
 */
import { ApiCallError, ErrorBody, fillPath } from "@tonightly/contracts";
import { useMemo } from "react";
import { API_URL } from "@/src/shell/config";
import { useShell, type ShellDeps } from "@/src/shell/Shell";
import type { ThingResponse, ThingSource } from "./types";

type Method = "GET" | "PUT" | "DELETE";

async function once(d: Pick<ShellDeps, "deviceId">, method: Method, path: string, body: unknown, token: string | null, f: typeof fetch): Promise<unknown> {
  const headers: Record<string, string> = { accept: "application/json", "x-device-id": d.deviceId };
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers["content-type"] = "application/json";
  let res: Response;
  try {
    res = await f(API_URL.replace(/\/$/, "") + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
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

/** The source the app uses. `f` is for tests. */
export function makeThingSource(shell: Pick<ShellDeps, "session" | "deviceId" | "api">, f: typeof fetch = (...a) => fetch(...a)): ThingSource {
  const request = async (method: Method, path: string, body?: unknown): Promise<unknown> => {
    const token = await shell.session.getAccessToken();
    try {
      return await once(shell, method, path, body, token, f);
    } catch (e) {
      if (!(e instanceof ApiCallError) || e.status !== 401 || !token || shell.session.getState().status !== "signedIn") throw e;
      shell.session.invalidateAccess(token);
      const fresh = await shell.session.getAccessToken();
      if (!fresh || fresh === token) throw e;
      return once(shell, method, path, body, fresh, f);
    }
  };
  /** Save IDs by thing to do, learned from the list and from each save made here. */
  const saveIds = new Map<string, string>();
  return {
    async get(activityId) {
      return (await request("GET", fillPath("/activities/:activityId", { activityId }))) as ThingResponse;
    },
    async savedIds() {
      if (shell.session.getState().status !== "signedIn") return new Set<string>();
      const r = (await shell.api.call("listSaves")) as { saves: Array<{ id: string; activityId?: string | null }> };
      saveIds.clear();
      for (const s of r.saves) if (s.activityId) saveIds.set(s.activityId, s.id);
      return new Set(saveIds.keys());
    },
    async toggleSave(activityId, saved) {
      if (saved) {
        const id = saveIds.get(activityId);
        if (id) await shell.api.call("deleteSave", { params: { saveId: id } });
        saveIds.delete(activityId);
        return false;
      }
      const r = (await request("PUT", "/me/saves", { activityId })) as { save: { id: string } };
      saveIds.set(activityId, r.save.id);
      return true;
    },
  };
}

export function useThingSource(): ThingSource {
  const shell = useShell();
  return useMemo(() => makeThingSource(shell), [shell]);
}
