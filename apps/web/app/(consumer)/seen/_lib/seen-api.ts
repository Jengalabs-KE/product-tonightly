// The web's caller for the Seen routes (apps/api/src/modules/seen/contract.ts) and the small
// wording helpers the Seen pages share. No React here, so node tests can use it.
//
// Friends come from crews and invite links only: nothing here reads, uploads or matches contacts.
import { ApiCallError, ErrorBody } from "@tonightly/contracts";
import type * as C from "../../../../../api/src/modules/seen/contract";

type Out<S> = S extends { _zod: { output: infer O } } ? O : never;
export type SeenFeed = Out<typeof C.SeenFeed>;
export type SeenItem = Out<typeof C.SeenItem>;
export type InviteLink = Out<typeof C.InviteLink>;
export type InvitePreview = Out<typeof C.InvitePreview>;
export type InviteAccepted = Out<typeof C.InviteAccepted>;

/** Same methods and paths as `seenRoutes`; a test checks they match. */
export const SEEN_PATHS = {
  getSeenFeed: { method: "GET", path: "/me/seen" },
  createInviteLink: { method: "POST", path: "/me/seen/invite-link" },
  getInvite: { method: "GET", path: "/seen/invites/:token" },
  acceptInvite: { method: "POST", path: "/seen/invites/:token/accept" },
} as const;

/** What an invite token looks like (same as the API's `INVITE_TOKEN`). */
export const INVITE_TOKEN = /^[A-Za-z0-9_-]{27}\.[A-Za-z0-9_-]{22}$/;

export interface SeenApiOptions {
  baseUrl: string;
  getToken: (refused?: string) => Promise<string | null>;
  deviceId?: string;
  fetch?: typeof fetch;
}

export interface SeenApi {
  feed(page: number): Promise<SeenFeed>;
  createInviteLink(): Promise<InviteLink>;
  getInvite(token: string): Promise<InvitePreview>;
  acceptInvite(token: string): Promise<InviteAccepted>;
}

export function makeSeenApi(o: SeenApiOptions): SeenApi {
  const call = async <T>(def: { method: "GET" | "POST"; path: string }, params: Record<string, string> = {}, query = ""): Promise<T> => {
    const path = def.path.replace(/:([A-Za-z]+)/g, (_, k: string) => encodeURIComponent(params[k] ?? ""));
    const headers: Record<string, string> = { accept: "application/json" };
    if (o.deviceId) headers["x-device-id"] = o.deviceId;
    const token = await o.getToken();
    if (token) headers.authorization = `Bearer ${token}`;
    let res: Response;
    try {
      res = await (o.fetch ?? fetch)(o.baseUrl.replace(/\/$/, "") + path + query, { method: def.method, headers });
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
      const p = ErrorBody.safeParse(json);
      // The sign-in is over: the session clears it.
      if (p.success && p.data.error.code === "session_ended" && token) void o.getToken(token);
      if (p.success) throw new ApiCallError(res.status, p.data.error.code, p.data.error.message, p.data.error.retryAfterSeconds);
      throw new ApiCallError(res.status, "internal", `HTTP ${res.status}`);
    }
    return json as T;
  };
  return {
    feed: (page) => call(SEEN_PATHS.getSeenFeed, {}, page > 0 ? `?page=${page}` : ""),
    createInviteLink: () => call(SEEN_PATHS.createInviteLink),
    getInvite: (token) => call(SEEN_PATHS.getInvite, { token }),
    acceptInvite: (token) => call(SEEN_PATHS.acceptInvite, { token }),
  };
}

/** A person's name as shown: first name, else @handle, else "Someone". */
export function nameOf(p: { firstName: string | null; handle: string | null } | null | undefined): string {
  return p?.firstName?.trim() || (p?.handle ? `@${p.handle}` : "Someone");
}

/** "Zawadi went to Kilele Grill with 2 others" */
export function visitLine(i: Extract<SeenItem, { kind: "visit" }>): string {
  const others = i.withCount > 0 ? ` with ${i.withCount === 1 ? "1 other" : `${i.withCount} others`}` : "";
  return `${nameOf(i.who)} went to ${i.name}${others}`;
}

/** Where an item's place or event page is on the web. */
export function targetHref(t: { kind: "place"; placeId: string } | { kind: "event"; eventId: string }): string {
  return t.kind === "place" ? `/places/${t.placeId}` : `/events/${t.eventId}`;
}

/** "In 2 crews · 1 plan with you" */
export function sharedLine(p: { sharedCrews: number; sharedPlans: number }): string {
  const parts: string[] = [];
  if (p.sharedCrews) parts.push(p.sharedCrews === 1 ? "1 crew" : `${p.sharedCrews} crews`);
  if (p.sharedPlans) parts.push(p.sharedPlans === 1 ? "1 plan" : `${p.sharedPlans} plans`);
  return parts.length ? `In ${parts.join(" · ")} with you` : "";
}

/** Adds a page of items, dropping any already shown. */
export function mergePage(a: SeenFeed | null, b: SeenFeed): SeenFeed {
  if (!a) return b;
  const seen = new Set(a.items.map((i) => i.id));
  return { ...b, items: [...a.items, ...b.items.filter((i) => !seen.has(i.id))] };
}

/** Reads the feed again from the top, as far as it had been read (`upTo` is the old next page, null at the end). */
export async function readFeedAgain(fetchPage: (page: number) => Promise<SeenFeed>, upTo: number | null, max = 20): Promise<SeenFeed> {
  let feed = await fetchPage(0);
  for (let n = 0; n < max && feed.nextPage !== null && (upTo === null || feed.nextPage < upTo); n++) feed = mergePage(feed, await fetchPage(feed.nextPage));
  return feed;
}

/** Pulls a token out of a full link, a path, or the bare token. */
export function tokenFrom(text: string): string | null {
  let t = text;
  try {
    t = decodeURIComponent(text);
  } catch {
    // A stray % in what was pasted: read it as it is.
  }
  return t.trim().split(/[/?#\s]/).filter(Boolean).find((p) => INVITE_TOKEN.test(p)) ?? null;
}
