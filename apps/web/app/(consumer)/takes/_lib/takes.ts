/**
 * Takes on the web: the shapes the pages read (mirrored from apps/api/src/modules/takes/contract.ts,
 * because apps/web has no zod; `_tests/takes.test.ts` parses them with the real schemas), the calls,
 * and the words. No React here, so node tests can use it.
 *
 * - `GET /takes/:takeId` is public: the Take page renders on the server. With a sign-in it also answers with a Take
 *   for friends, to those who may see it.
 * - `GET /me/did-you-go` and `POST /me/did-you-go/:planId/seen` need the signed-in person's token.
 *   They are B30's routes, not in the shared client's table yet, so this file calls them itself.
 */

export type Uuid = string;
export type IsoTime = string;
export type VerificationLevel = "v0" | "v1" | "v2" | "v3";

/** The fields of a Take these pages read. */
export type Take = {
  id: Uuid;
  target: { kind: "place"; placeId: Uuid } | { kind: "event"; eventId: Uuid };
  author: { id: Uuid; handle: string | null; firstName: string | null; photoPath: string | null; photoUrl?: string | null } | null;
  formerUser: boolean;
  mine: boolean;
  overall: number;
  criteria: Record<string, number>;
  text: string | null;
  tags: string[];
  customTags: string[];
  photos: { id: Uuid; path?: string; url?: string | null; dishTag: string | null }[];
  verification: { level: VerificationLevel; badge: string | null };
  status: "live" | "hidden_pending" | "removed";
  reactions: { counts: Record<string, number>; mine: string[] };
  reply: { body: string; createdAt: IsoTime } | null;
  createdAt: IsoTime;
  editedAt: IsoTime | null;
};

export type DidYouGoAsk = {
  planId: Uuid;
  title: string | null;
  occasion: string | null;
  startedAt: IsoTime;
  target: { kind: "place" | "event"; id: Uuid; name: string } | null;
};

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The mirrored routes (the test checks them against the API's contract). */
export const takePageRoutes = {
  getTake: { method: "GET", path: "/takes/:takeId", access: "public" },
  getDidYouGo: { method: "GET", path: "/me/did-you-go", access: "member" },
  seenDidYouGo: { method: "POST", path: "/me/did-you-go/:planId/seen", access: "member" },
} as const;

type Fetch = typeof fetch;

/** `refused`: the API did not take the sign-in that was sent. */
export type TakeLoad = { kind: "ok"; take: Take } | { kind: "not_found" } | { kind: "error"; refused?: true };

/**
 * One Take for the page, asked for as a visitor or as a person. `headers` is what goes with the call: the sign-in
 * (`authorization`) and what the browser's person says about themselves (server-api.ts `viewerHeaders`). A 404
 * is "not found"; anything else that fails is "error" (the page says try again).
 */
export async function loadTake(takeId: string, base: string, f: Fetch = fetch, headers: Record<string, string> = {}): Promise<TakeLoad> {
  if (!UUID.test(takeId)) return { kind: "not_found" };
  let res: Response;
  try {
    res = await f(`${base.replace(/\/$/, "")}/takes/${takeId}`, { headers: { accept: "application/json", ...headers }, cache: "no-store" });
  } catch {
    return { kind: "error" };
  }
  if (res.status === 404) return { kind: "not_found" };
  if (res.status === 401 && headers.authorization) return { kind: "error", refused: true };
  if (!res.ok) return { kind: "error" };
  try {
    const body = (await res.json()) as { take?: Take };
    if (!body.take || typeof body.take.id !== "string" || !Array.isArray(body.take.photos)) return { kind: "error" };
    return { kind: "ok", take: body.take };
  } catch {
    return { kind: "error" };
  }
}

type GetToken = (refused?: string) => Promise<string | null>;

/** One Take as the person signed in. A refused sign-in is renewed once. */
export async function loadTakeAs(takeId: string, base: string, getToken: GetToken, f: Fetch = fetch): Promise<TakeLoad> {
  const token = await getToken();
  if (!token) return { kind: "not_found" };
  const r = await loadTake(takeId, base, f, { authorization: `Bearer ${token}` });
  if (r.kind !== "error" || !r.refused) return r;
  const next = await getToken(token);
  if (!next) return { kind: "not_found" };
  return next === token ? r : loadTake(takeId, base, f, { authorization: `Bearer ${next}` });
}

/** A Take's photo from this site's photo route, asked for as the person signed in. */
export async function fetchPhotoAs(src: string, getToken: GetToken, f: Fetch = fetch): Promise<Blob> {
  const token = await getToken();
  if (!token) throw new CallError(401, "Sign in first.");
  const res = await f(src, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!res.ok) throw new CallError(res.status, `photo failed (${res.status})`);
  return res.blob();
}

export class CallError extends Error {
  /** `issues`: the fields the API names in a refusal, when it does. */
  constructor(readonly status: number, message: string, readonly issues?: { path: string }[]) {
    super(message);
  }
}

/** The signed-in calls. `getToken` gives the current access token (the session keeps it fresh). */
export function didYouGoCalls(base: string, getToken: () => Promise<string | null>, deviceId: string | undefined, f: Fetch = fetch) {
  async function call<R>(method: "GET" | "POST", path: string): Promise<R> {
    const token = await getToken();
    if (!token) throw new CallError(401, "Sign in first.");
    let res: Response;
    try {
      res = await f(`${base.replace(/\/$/, "")}${path}`, { method, headers: { accept: "application/json", authorization: `Bearer ${token}`, ...(deviceId ? { "x-device-id": deviceId } : {}) } });
    } catch {
      throw new CallError(0, "We can't reach Plansy right now.");
    }
    const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    if (!res.ok) throw new CallError(res.status, json.error?.message ?? `HTTP ${res.status}`);
    return json as R;
  }
  return {
    get: () => call<{ ask: DidYouGoAsk | null }>("GET", "/me/did-you-go"),
    seen: async (planId: string) => {
      if (!UUID.test(planId)) throw new CallError(400, "Bad plan.");
      await call("POST", `/me/did-you-go/${planId}/seen`);
    },
  };
}

// Words ------------------------------------------------------------------------------------------

const LEVEL_BADGE: Record<VerificationLevel, string | null> = { v0: null, v1: "Checked in", v2: "Booked with Plansy", v3: "Receipt checked" };

/** What the Take page shows, worked out once. Photos without a signed link are left out. */
export function takeView(t: Take) {
  const who = t.formerUser ? "Former user" : t.author?.firstName ?? (t.author?.handle ? `@${t.author.handle}` : "Someone");
  const criteria = Object.entries(t.criteria).map(([k, v]) => `${k[0]!.toUpperCase()}${k.slice(1)} ${v}`).join(" · ");
  return {
    who,
    stars: `${t.overall} out of 5`,
    criteria: criteria || null,
    badge: t.verification.badge ?? LEVEL_BADGE[t.verification.level],
    // Served from this site (the photo route below): the page's content policy allows only our own images.
    photos: t.photos.filter((p) => typeof p.url === "string" && /^https?:\/\//.test(p.url)).map((p) => ({ id: p.id, src: photoHref(t.id, p.id), alt: p.dishTag ? `Photo: ${p.dishTag}` : "Photo from the Take", dishTag: p.dishTag })),
    tags: [...t.tags, ...t.customTags].map((s) => s.replace(/-/g, " ")),
    reactions: Object.entries(t.reactions.counts).filter(([, n]) => n > 0).reduce((a, [, n]) => a + n, 0),
    edited: t.editedAt !== null,
    placeHref: t.target.kind === "place" ? `/places/${t.target.placeId}` : `/events/${t.target.eventId}`,
  };
}

/** The name of the place or event a Take is about, from its public page. Null when it cannot be read. */
export async function loadTargetName(t: Take["target"], base: string, f: typeof fetch = fetch): Promise<string | null> {
  const root = base.replace(/\/$/, "");
  try {
    const res = await f(t.kind === "place" ? `${root}/places/${t.placeId}` : `${root}/events/${t.eventId}`, { cache: "no-store" });
    if (!res.ok) return null;
    const r = (await res.json()) as { place?: { name?: string }; event?: { title?: string } };
    return (t.kind === "place" ? r.place?.name : r.event?.title) ?? null;
  } catch {
    return null;
  }
}

/** Where the page loads a Take's photo from (same origin). */
export function photoHref(takeId: string, photoId: string): string {
  return `/takes/${takeId}/photos/${photoId}`;
}

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
/** The Takes bucket's limit (apps/api/src/modules/system/uploads.ts). */
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export type PhotoLoad = { kind: "ok"; body: ArrayBuffer; contentType: string } | { kind: "not_found" } | { kind: "error" };

/**
 * One photo of a Take, fetched on the server from its short-lived signed link. Only a photo of a Take
 * the API shows to whoever asks (a visitor without a sign-in in `headers`), only an image type the bucket takes,
 * and never more than the bucket's limit. The sign-in goes to our API only, never to the file store.
 */
export async function loadPhoto(takeId: string, photoId: string, base: string, f: Fetch = fetch, headers: Record<string, string> = {}): Promise<PhotoLoad> {
  if (!UUID.test(photoId)) return { kind: "not_found" };
  const t = await loadTake(takeId, base, f, headers);
  if (t.kind !== "ok") return { kind: t.kind };
  const p = t.take.photos.find((x) => x.id === photoId);
  if (!p?.url || !/^https?:\/\//.test(p.url)) return { kind: "not_found" };
  let res: Response;
  try {
    res = await f(p.url, { cache: "no-store" });
  } catch {
    return { kind: "error" };
  }
  if (!res.ok) return { kind: "error" };
  const type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (!PHOTO_TYPES.includes(type)) return { kind: "error" };
  const length = Number(res.headers.get("content-length") ?? "0");
  if (length > MAX_PHOTO_BYTES) return { kind: "error" };
  const body = await res.arrayBuffer();
  if (body.byteLength > MAX_PHOTO_BYTES) return { kind: "error" };
  return { kind: "ok", body, contentType: type };
}

export function askLine(a: Pick<DidYouGoAsk, "target" | "title">): string {
  if (a.target) return `Did you go to ${a.target.name}?`;
  return a.title ? `Did you go? (${a.title})` : "Did you go?";
}
