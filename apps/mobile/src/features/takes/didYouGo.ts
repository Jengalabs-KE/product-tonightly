/**
 * "Did you go?" after a Plan (plan/13 V12): the calls and the words, with no React or Expo imports so
 * node tests can use them. Screens use ./DidYouGo.tsx.
 *
 * Routes: `GET /me/did-you-go` and `POST /me/did-you-go/:planId/seen` (Takes module, B30 contract in
 * apps/api/src/modules/takes/contract.ts), `GET /plans/:planId/night` and `PUT /plans/:planId/night/went`
 * (the night module, packages/contracts/src/night.ts). The API asks once per person and Plan: once
 * the app has shown the question it calls `seen`, and the question never comes back.
 */
import { ApiCallError, ErrorBody, fillPath, type NightView } from "@tonightly/contracts";
import type { SessionStore } from "@/src/shell/session";
import type * as T from "../../../../api/src/modules/takes/contract";

type Out<S> = S extends { _zod: { output: infer O } } ? O : never;
export type DidYouGoAsk = Out<typeof T.DidYouGoAsk>;
export type DidYouGoResponse = Out<typeof T.DidYouGoResponse>;

type Method = "GET" | "POST" | "PUT";
export const didYouGoRoutes = {
  getDidYouGo: { method: "GET", path: "/me/did-you-go" },
  seenDidYouGo: { method: "POST", path: "/me/did-you-go/:planId/seen" },
  getNight: { method: "GET", path: "/plans/:planId/night" },
  nightWent: { method: "PUT", path: "/plans/:planId/night/went" },
} as const satisfies Record<string, { method: Method; path: string }>;

export interface DidYouGoClient {
  get(): Promise<DidYouGoResponse>;
  seen(planId: string): Promise<void>;
  night(planId: string): Promise<NightView>;
  went(planId: string, went: boolean): Promise<NightView>;
}

/** The same rules as the shell's client: the session's access token, `x-device-id`, one retry after a 401. */
export function makeDidYouGoClient(session: SessionStore, deviceId: string, baseUrl: string): DidYouGoClient {
  async function once(name: keyof typeof didYouGoRoutes, params: Record<string, string>, body: unknown, token: string | null): Promise<unknown> {
    const def = didYouGoRoutes[name];
    const url = baseUrl.replace(/\/$/, "") + fillPath(def.path, params);
    const headers: Record<string, string> = { accept: "application/json", "x-device-id": deviceId };
    if (token) headers.authorization = `Bearer ${token}`;
    if (body !== undefined) headers["content-type"] = "application/json";
    let res: Response;
    try {
      res = await fetch(url, { method: def.method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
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
  async function call<R>(name: keyof typeof didYouGoRoutes, params: Record<string, string> = {}, body?: unknown): Promise<R> {
    const token = await session.getAccessToken();
    try {
      return (await once(name, params, body, token)) as R;
    } catch (e) {
      if (!(e instanceof ApiCallError) || e.status !== 401 || !token || session.getState().status !== "signedIn") throw e;
      session.invalidateAccess(token);
      const fresh = await session.getAccessToken();
      if (!fresh || fresh === token) throw e;
      return (await once(name, params, body, fresh)) as R;
    }
  }
  return {
    get: () => call<DidYouGoResponse>("getDidYouGo"),
    seen: async (planId) => {
      await call("seenDidYouGo", { planId });
    },
    night: (planId) => call<NightView>("getNight", { planId }),
    went: (planId, went) => call<NightView>("nightWent", { planId }, { went }),
  };
}

/** The question, naming the place or event when the Plan chose one. */
export function askLine(ask: Pick<DidYouGoAsk, "target" | "title">): string {
  if (ask.target) return `Did you go to ${ask.target.name}?`;
  return ask.title ? `Did you go? (${ask.title})` : "Did you go?";
}

/** The line under the question. */
export function askSub(ask: Pick<DidYouGoAsk, "target">): string {
  return ask.target ? "Tell your crew how it was in 20 seconds." : "Your plan didn't settle on a place, so there's nothing to review.";
}
