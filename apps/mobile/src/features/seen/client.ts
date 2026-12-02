/**
 * The caller for the Seen module's own routes (apps/api/src/modules/seen/seen-contract.ts): invite
 * links. The feed itself goes through B17's caller (`getSeenFeed`), and following through the shell's
 * contract client. Types come from the API's contract as TYPES ONLY, so no API code enters the app.
 *
 * Nothing here reads, uploads or matches a contact book: friends come from crews and links only.
 */
import { ApiCallError, ErrorBody, fillPath } from "@tonightly/contracts";
import { useMemo } from "react";
import type * as C from "../../../../api/src/modules/seen/seen-contract";
import { API_URL } from "@/src/shell/config";
import type { SessionStore } from "@/src/shell/session";
import { useShell } from "@/src/shell/Shell";

/** The output type of a zod schema, without importing zod into the app. */
type Out<S> = S extends { _zod: { output: infer O } } ? O : never;
export type InviteLink = Out<typeof C.InviteLink>;
export type InvitePreview = Out<typeof C.InvitePreview>;
export type InviteAccepted = Out<typeof C.InviteAccepted>;

type Routes = {
  createInviteLink: { params?: never; res: InviteLink };
  getInvite: { params: { token: string }; res: InvitePreview };
  acceptInvite: { params: { token: string }; res: InviteAccepted };
};
type Name = keyof Routes;

/** Same methods and paths as `seenRoutes`; a test checks they match. */
export const seenPaths: Record<Name, { method: "GET" | "POST"; path: string }> = {
  createInviteLink: { method: "POST", path: "/me/seen/invite-link" },
  getInvite: { method: "GET", path: "/seen/invites/:token" },
  acceptInvite: { method: "POST", path: "/seen/invites/:token/accept" },
};

/** What an invite token looks like (same as the API's `INVITE_TOKEN`). */
export const INVITE_TOKEN = /^[A-Za-z0-9_-]{27}\.[A-Za-z0-9_-]{22}$/;

export interface SeenClient {
  call<N extends Name>(name: N, ...req: Routes[N]["params"] extends undefined ? [] : [{ params: NonNullable<Routes[N]["params"]> }]): Promise<Routes[N]["res"]>;
}

async function once(name: Name, params: Record<string, string> | undefined, token: string | null, deviceId: string, baseUrl: string): Promise<unknown> {
  const def = seenPaths[name];
  const headers: Record<string, string> = { accept: "application/json", "x-device-id": deviceId };
  if (token) headers.authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(baseUrl.replace(/\/$/, "") + fillPath(def.path, params), { method: def.method, headers });
  } catch (e) {
    throw new ApiCallError(0, "network", e instanceof Error ? e.message : "network error");
  }
  const text = await res.text();
  let json: unknown;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    throw new ApiCallError(res.status, "internal", `HTTP ${res.status}: not a JSON answer`);
  }
  if (!res.ok) {
    const parsed = ErrorBody.safeParse(json);
    if (parsed.success) throw new ApiCallError(res.status, parsed.data.error.code, parsed.data.error.message, parsed.data.error.retryAfterSeconds);
    throw new ApiCallError(res.status, "internal", `HTTP ${res.status}`);
  }
  return json;
}

/** The session's access token, `x-device-id`, and one retry after a 401 with a fresh token. */
export function makeSeenClient(session: SessionStore, deviceId: string, baseUrl: string): SeenClient {
  return {
    async call(name, ...args) {
      const params = (args[0] as { params?: Record<string, string> } | undefined)?.params;
      const token = await session.getAccessToken();
      try {
        return (await once(name, params, token, deviceId, baseUrl)) as never;
      } catch (e) {
        if (!(e instanceof ApiCallError) || e.status !== 401 || !token || session.getState().status !== "signedIn") throw e;
        session.invalidateAccess(token);
        const fresh = await session.getAccessToken();
        if (!fresh || fresh === token) throw e;
        return (await once(name, params, fresh, deviceId, baseUrl)) as never;
      }
    },
  };
}

export function useSeenApi(): SeenClient {
  const { session, deviceId } = useShell();
  return useMemo(() => makeSeenClient(session, deviceId, API_URL), [session, deviceId]);
}

/** The link a friend opens: on the web site when its address is set for this build, else the path. */
export function inviteUrl(link: InviteLink, web = process.env.EXPO_PUBLIC_WEB_URL): string {
  return web ? `${web.replace(/\/$/, "")}${link.path}` : link.path;
}

/** Pulls a token out of what someone pasted: a full link, a path, or the bare token. */
export function tokenFrom(text: string): string | null {
  const t = text.trim().split(/[/?#\s]/).filter(Boolean).find((p) => INVITE_TOKEN.test(p));
  return t ?? null;
}
