/**
 * Writing a Take on the web: the state and rules (the same as the phone's `features/takes/model.ts`),
 * the body for POST /takes, and the calls. No React here, so node tests can use it.
 *
 * Rules (docs/product/06; apps/api/src/modules/takes/contract.ts): overall 1 to 5 in half steps,
 * four details for this kind of place (optional, 1 to 5), tags from the shared list (up to 15) plus up
 * to 5 typed ones, up to 2,000 characters, up to 6 photos, one tick that says the photos may show on the
 * place page. Not on the web yet: voice notes (the API has no voice upload) and the Visited check.
 */
import { VIBE_TAGS } from "@tonightly/contracts";
import { CallError, UUID, type Take } from "./takes";

export const MAX_TEXT = 2000;
export const MAX_TAGS = 15;
export const MAX_CUSTOM_TAGS = 5;
export const MAX_PHOTOS = 6;
/** T31: dishes or drinks a Take can tag, each up to 60 characters. */
export const MAX_DISHES = 3;
export const MAX_DISH_CHARS = 60;
export const PROMPTS = ["What did you have?", "Would you go back with friends?", "Best seat or time to go?"];

export type CriterionKey = "food" | "drinks" | "service" | "vibe" | "value" | "performance" | "crowd" | "venue" | "experience" | "authenticity";
export type Target = { kind: "place" | "event"; id: string };
export type Photo = { id: string; previewUrl: string; path: string | null; state: "uploading" | "ready" | "failed"; problem?: string };

export interface Draft {
  overall: number | null;
  criteria: Partial<Record<CriterionKey, number>>;
  tags: string[];
  customTags: string[];
  /** T31: what they had ("Mbuzi choma"), up to 3. */
  dishes: string[];
  text: string;
  photos: Photo[];
  isSafetyReport: boolean;
  /** "I may share these photos, and anyone who can be recognised in them agreed." Off by default. */
  photoConsent: boolean;
}

export const EMPTY: Draft = { overall: null, criteria: {}, tags: [], customTags: [], dishes: [], text: "", photos: [], isSafetyReport: false, photoConsent: false };

export function overallLabel(v: number | null): string {
  if (v === null) return "Tap the stars";
  const words: Record<string, string> = {
    "1": "Not for me", "1.5": "Not great", "2": "Meh", "2.5": "It was fine", "3": "Okay", "3.5": "Good", "4": "Really good", "4.5": "Loved it", "5": "Unreal",
  };
  return words[String(v)] ?? "";
}

/** Clamp to 1..5 and round to the nearest half step. */
export function halfStep(v: number): number {
  return Math.min(5, Math.max(1, Math.round(v * 2) / 2));
}

/** Click on a star: the left half gives n - 0.5, the right half n. */
export function starTap(star: number, leftHalf: boolean): number {
  return halfStep(leftHalf ? star - 0.5 : star);
}

/** A typed tag, cleaned the way the phone does: trimmed, one space, at most 40 characters. */
export function cleanCustomTag(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, 40);
}

/** A typed dish, cleaned the way the API stores it: trimmed, one space, at most 60 characters. */
export function cleanDish(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, MAX_DISH_CHARS);
}

/** Adds or removes a dish; the same dish in another case counts as the same one. */
export function toggleDish(list: string[], raw: string): string[] {
  const name = cleanDish(raw);
  if (!name) return list;
  const has = list.find((x) => x.toLowerCase() === name.toLowerCase());
  if (has) return list.filter((x) => x !== has);
  return list.length >= MAX_DISHES ? list : [...list, name];
}

export function toggle<T>(list: T[], v: T, max: number): T[] {
  if (list.includes(v)) return list.filter((x) => x !== v);
  return list.length >= max ? list : [...list, v];
}

/** The writer's "Who sees what" answer for Takes. Null: not read, so the words say what holds by default. */
export type Audience = "everyone" | "friends" | "only_me";

/** Before posting: who will see it, the photos and the name included. A new account's Takes are for everyone. */
export function whoSeesLine(a: Audience | null, kind: Target["kind"]): string {
  const stars = kind === "place" ? " Its stars still count in the place's rating, without your name." : "";
  if (a === "friends") return `Only friends can see this Take, with your name and photos: people you follow who follow you back.${stars}`;
  if (a === "only_me") return `Only you can see this Take, photos included.${stars}`;
  return `${a ? "Anyone" : "Unless you changed it, anyone"} can see this Take, with your name and photos.`;
}

/** After posting. `held`: our automatic check hid it until a person looks. */
export function postedLine(a: Audience | null, held: boolean): string {
  if (held) return "Your Take is saved. Our team checks it first. Only you see it until then.";
  if (a === "friends") return "Your Take is up. Only friends can see it.";
  if (a === "only_me") return "Your Take is saved. Only you can see it.";
  return `Your Take is up. ${a ? "Anyone" : "Unless you changed it, anyone"} can see it.`;
}

/** Why the Post button is off, or null when the Take can go. */
export function blocker(d: Draft): string | null {
  if (d.overall === null) return "Pick your stars first.";
  if (d.text.trim().length > MAX_TEXT) return `Keep it under ${MAX_TEXT.toLocaleString("en-KE")} characters.`;
  if (d.photos.some((p) => p.state === "uploading")) return "Wait for your photos to finish.";
  return null;
}

/** Adding a photo unticks the consent box, so the author ticks again with the new picture in view. */
export function withAddedPhoto(d: Draft, p: Photo): Draft {
  return { ...d, photos: [...d.photos, p], photoConsent: false };
}

/** The body for POST /takes. Photos that failed to upload are left out. */
export function createBody(d: Draft, target: Target, planId?: string) {
  const text = d.text.trim();
  const photos = d.photos.filter((p) => p.state === "ready" && p.path).map((p) => ({ path: p.path! }));
  return {
    ...(target.kind === "place" ? { placeId: target.id } : { eventId: target.id }),
    overall: d.overall!,
    ...(Object.keys(d.criteria).length ? { criteria: d.criteria } : {}),
    ...(text ? { text } : {}),
    ...(d.tags.length ? { tags: d.tags } : {}),
    ...(d.customTags.length ? { customTags: d.customTags } : {}),
    ...(d.dishes.length ? { dishes: d.dishes } : {}),
    ...(photos.length ? { photos } : {}),
    // Sent only when ticked and there is a photo to share; the server's default is off.
    ...(photos.length && d.photoConsent ? { photoConsent: true } : {}),
    ...(planId ? { planId } : {}),
    ...(d.isSafetyReport ? { isSafetyReport: true } : {}),
  };
}

/**
 * pxbill: a refused post names each cleared photo by its place in what was sent (`body.photos.1.path`). This
 * marks those on the form by path, as photos that can't be posted: the form may show others that were not sent.
 */
export function markCleared(d: Draft, sent: readonly { path: string }[] | undefined, issues: readonly { path: string }[] | undefined): Draft {
  const gone = new Set((issues ?? []).flatMap((i) => sent?.[Number(/^body\.photos\.(\d+)\.path$/.exec(i.path)?.[1])]?.path ?? []));
  return gone.size ? { ...d, photos: d.photos.map((p) => (p.path && gone.has(p.path) ? { ...p, state: "failed" as const } : p)) } : d;
}

const VIBE_SLUGS: readonly string[] = VIBE_TAGS.map((v) => v.slug);
const VIBE_LABEL = new Map<string, string>(VIBE_TAGS.map((v) => [v.slug, v.label]));

/** A tag's label: a vibe tag by its vibe name ("Date night"), any other by the shared list's label. */
export function tagLabelOf(slug: string, listLabel?: string): string {
  return VIBE_LABEL.get(slug) ?? listLabel ?? slug;
}

export type PopularDishes = { placeId: string; dishes: { name: string; takes: number }[] };
export type TagGroups = { groups: { group: string; tags: { slug: string; label: string }[] }[] };
export type Criteria = { set: string; criteria: { key: CriterionKey; label: string }[]; optional: { key: CriterionKey; label: string }[] };

const QUICK_ORDER = ["taste", "vibe", "music", "company", "service", "price", "portion"];

/** The first row of tags: the four vibe tags, what is already picked, then a few more; 8 offers in all. */
export function quickTagSlugs(groups: TagGroups["groups"], picked: readonly string[]): string[] {
  const shared = new Set(groups.flatMap((g) => g.tags.map((t) => t.slug)));
  const vibes = VIBE_SLUGS.filter((s) => shared.has(s));
  const others = [...groups]
    .filter((g) => QUICK_ORDER.includes(g.group))
    .sort((a, b) => QUICK_ORDER.indexOf(a.group) - QUICK_ORDER.indexOf(b.group))
    .flatMap((g) => g.tags.filter((t) => !vibes.includes(t.slug)).slice(0, g.group === "taste" || g.group === "vibe" ? 2 : 1))
    .map((t) => t.slug)
    .slice(0, Math.max(0, 8 - vibes.length));
  return [...new Set([...vibes, ...picked, ...others])];
}

/** Why a picked file is not taken, or null. (The photo is re-drawn as a JPEG first, which also drops its location.) */
export function photoProblem(file: { type: string }): string | null {
  return /^image\//.test(file.type) ? null : "That file isn't a photo.";
}

/** A picked file as it joins the draft: one that isn't a photo is marked at once, with the reason. */
export function photoFor(file: { type: string }, id: string, previewUrl: string): Photo {
  const problem = photoProblem(file);
  return problem ? { id, previewUrl, path: null, state: "failed", problem } : { id, previewUrl, path: null, state: "uploading" };
}

// Calls ------------------------------------------------------------------------------------------

type Fetch = typeof fetch;
export type UploadLink = { bucket: string; path: string; uploadUrl: string; method: "PUT"; headers: Record<string, string>; expiresAt: string; maxBytes: number };

/** The calls the composer makes. `getToken` gives the signed-in person's current access token. */
export function composeCalls(base: string, getToken: (refused?: string) => Promise<string | null>, deviceId: string | undefined, f: Fetch = fetch) {
  const root = base.replace(/\/$/, "");
  async function call<R>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown, signedIn = true): Promise<R> {
    const headers: Record<string, string> = { accept: "application/json", ...(deviceId ? { "x-device-id": deviceId } : {}) };
    let token: string | null = null;
    if (signedIn) {
      token = await getToken();
      if (!token) throw new CallError(401, "Sign in first.");
      headers.authorization = `Bearer ${token}`;
    }
    if (body !== undefined) headers["content-type"] = "application/json";
    let res: Response;
    try {
      res = await f(`${root}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" });
    } catch {
      throw new CallError(0, "We can't reach Plansy right now.");
    }
    const json = (await res.json().catch(() => ({}))) as { error?: { code?: string; message?: string; issues?: { path: string }[] } };
    if (token && json.error?.code === "session_ended") void getToken(token); // the sign-in is over: the session clears it
    if (!res.ok) throw new CallError(res.status, json.error?.message ?? `HTTP ${res.status}`, json.error?.issues);
    return json as R;
  }
  const targetQuery = (t: Target) => `${t.kind === "place" ? "placeId" : "eventId"}=${encodeURIComponent(t.id)}`;
  return {
    criteria: (t: Target) => call<Criteria>("GET", `/criteria?${targetQuery(t)}`, undefined, false),
    tags: () => call<TagGroups>("GET", "/tags", undefined, false),
    /** T31: dishes others tagged here, most first, to pick from (places only). */
    dishes: (t: Target) =>
      t.kind === "place" ? call<PopularDishes>("GET", `/places/${encodeURIComponent(t.id)}/dishes`, undefined, false) : Promise.resolve({ placeId: t.id, dishes: [] }),
    /** What is being reviewed: its name. */
    name: async (t: Target): Promise<string | null> => {
      const r = await call<{ place?: { name?: string }; event?: { title?: string } }>("GET", t.kind === "place" ? `/places/${encodeURIComponent(t.id)}` : `/events/${encodeURIComponent(t.id)}`, undefined, false);
      return (t.kind === "place" ? r.place?.name : r.event?.title) ?? null;
    },
    uploadLink: (bytes: number) => call<UploadLink>("POST", "/me/uploads", { purpose: "take_photo", contentType: "image/jpeg", bytes }),
    /** PUT the (re-drawn) photo to its one-time link. */
    upload: async (u: UploadLink, blob: Blob) => {
      let res: Response;
      try {
        res = await f(u.uploadUrl, { method: u.method, headers: { ...u.headers, "content-type": "image/jpeg" }, body: blob });
      } catch {
        throw new CallError(0, "We can't reach Plansy right now.");
      }
      if (!res.ok) throw new CallError(res.status, `upload failed (${res.status})`);
    },
    createTake: (body: ReturnType<typeof createBody>) => call<{ take: { id: string; status?: Take["status"] } }>("POST", "/takes", body),
    /** Undo straight after posting (pb7): the Take goes, the form stays. */
    deleteTake: (id: string) => call<{ ok: true }>("DELETE", `/takes/${encodeURIComponent(id)}`),
    /** React to a friend's Take, or take the reaction back. Answers with the Take's new reaction summary. */
    react: (id: string, kind: string, on: boolean) =>
      call<Take["reactions"]>(on ? "PUT" : "DELETE", `/takes/${encodeURIComponent(id)}/reactions/${encodeURIComponent(kind)}`),
    /** Your own Takes, newest first (the Takes feed's Yours tab). */
    myTakes: () => call<{ takes: Take[]; nextBefore: string | null }>("GET", "/me/takes?limit=30"),
  };
}

/** The target from the page's address (?placeId= or ?eventId=, exactly one, a real id), else null. */
export function targetFromQuery(q: { get(k: string): string | null }): Target | null {
  const place = q.get("placeId");
  const event = q.get("eventId");
  if ((place ? 1 : 0) + (event ? 1 : 0) !== 1) return null;
  const id = (place ?? event)!;
  if (!UUID.test(id)) return null;
  return { kind: place ? "place" : "event", id };
}

/** Where "Write a Take" goes. */
export function composeHref(t: Target, planId?: string): string {
  return `/takes/new?${t.kind === "place" ? "placeId" : "eventId"}=${t.id}${planId ? `&planId=${planId}` : ""}`;
}
