// Takes and ratings for public pages, from the API's Takes routes (B30, mounted by B42):
// GET /places/:placeId/takes and GET /places/:placeId/ratings. They are not in packages/contracts
// yet, so the typed client cannot call them; this file reads them by hand and checks the shape.
import { API_URL_SERVER } from "@/src/consumer/lib/config";
import { placeTag } from "@/src/consumer/lib/place-tag";

export type TakeCard = {
  id: string;
  author: { id: string; handle: string | null; firstName: string | null } | null;
  formerUser: boolean;
  overall: number;
  text: string | null;
  tags: string[];
  verification: { level: "v0" | "v1" | "v2" | "v3"; badge: string | null };
  createdAt: string;
  editedAt: string | null;
  /** T31: dishes the author tagged. */
  dishes: string[];
  /** Reaction counts by kind ("mine" is never known on a public page). */
  reactions: Record<string, number>;
  /** The venue's one public reply. */
  reply: { body: string } | null;
};

/** T31: one dish in "Popular here": its name and how many Takes name it. Never who. */
export type DishCard = { name: string; takes: number };

/** T31: the quick reactions anyone can give (the others need a mutual follow). Order as shown. */
export const QUICK_REACTIONS = [
  { kind: "yummy", label: "Yummy" },
  { kind: "helpful", label: "Helpful" },
  { kind: "found_it", label: "Found it" },
] as const;
export type QuickKind = (typeof QUICK_REACTIONS)[number]["kind"];

/** The reaction state after a tap: on adds one, off takes one away (never below 0). */
export function tapReaction(counts: Record<string, number>, mine: readonly string[], kind: string): { counts: Record<string, number>; mine: string[]; on: boolean } {
  const on = !mine.includes(kind);
  const n = Math.max(0, (counts[kind] ?? 0) + (on ? 1 : -1));
  return { counts: { ...counts, [kind]: n }, mine: on ? [...mine, kind] : mine.filter((k) => k !== kind), on };
}

/** "Popular here" from the API's answer; anything malformed is dropped. */
export function toDishes(v: unknown): DishCard[] {
  const list = (v as { dishes?: unknown } | null)?.dishes;
  if (!Array.isArray(list)) return [];
  return list
    .map((d) => d as Record<string, unknown>)
    .filter((d) => d && str(d.name) && d.name.trim() && num(d.takes) && d.takes > 0)
    .map((d) => ({ name: (d.name as string).trim(), takes: Math.floor(d.takes as number) }))
    .slice(0, 10);
}

/** "22 Takes" */
export const takesCount = (n: number) => `${n} ${n === 1 ? "Take" : "Takes"}`;

/** A short outside excerpt. The author is the fixed credit line ("A Google Maps reviewer"), never a name. */
export type ExcerptCard = { author: string; text: string; rating: number | null; date: string | null };

/** The one outside rating (plan/19 row 2.7). Its own row; never mixed with Takes or Friends. */
export type OutsideCard = {
  label: string;
  via: string | null;
  rating: number;
  count: number | null;
  checkedOn: string | null;
  moreUrl: string | null;
  excerpts: ExcerptCard[];
};

export type LinkCard = { text: string; url: string };

export type RatingsCard = {
  tonightly: { state: "new" | "rated"; label: string; rating: number | null; count: number };
  friends: { rating: number; count: number } | null;
  removedForRules: number | null;
  howRatingsWork: string;
  /** Null when the API sends none, or an older API leaves it out. */
  outside: OutsideCard | null;
  /** "Read reviews on Google Maps"; shown only when there is no outside row. */
  reviewsLink: LinkCard | null;
};

const str = (v: unknown): v is string => typeof v === "string";
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const strOrNull = (v: unknown): v is string | null => v === null || str(v);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Links out are https only. */
export function httpsOnly(v: unknown): string | null {
  if (!str(v) || !v) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** "12 Nov" from "2026-11-12"; empty when it cannot be read. */
export function checkedText(isoDate: string | null | undefined, now: Date = new Date()): string {
  const m = isoDate ? /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate) : null;
  const month = m ? MONTHS[Number(m[2]) - 1] : undefined;
  const day = m ? Number(m[3]) : 0;
  if (!month || day < 1 || day > 31) return "";
  return Number(m![1]) === now.getUTCFullYear() ? `${day} ${month}` : `${day} ${month} ${m![1]}`;
}

function toExcerpt(v: unknown): ExcerptCard | null {
  const e = v as Record<string, unknown> | null;
  if (!e || typeof e !== "object" || !str(e.author) || !e.author.trim() || !str(e.text) || !e.text.trim()) return null;
  return { author: e.author, text: e.text, rating: num(e.rating) && e.rating >= 1 && e.rating <= 5 ? e.rating : null, date: str(e.date) ? e.date : null };
}

export function toOutside(v: unknown): OutsideCard | null {
  const o = v as Record<string, unknown> | null;
  if (!o || typeof o !== "object" || !str(o.label) || !o.label.trim() || !num(o.rating) || o.rating < 0 || o.rating > 5) return null;
  return {
    label: o.label,
    via: str(o.via) && o.via ? o.via : null,
    rating: o.rating,
    count: num(o.count) && o.count >= 0 ? Math.floor(o.count) : null,
    checkedOn: str(o.checkedOn) ? o.checkedOn : null,
    moreUrl: httpsOnly(o.moreUrl),
    excerpts: (Array.isArray(o.excerpts) ? o.excerpts : []).map(toExcerpt).filter((e): e is ExcerptCard => e !== null).slice(0, 5),
  };
}

function toLink(v: unknown): LinkCard | null {
  const l = v as Record<string, unknown> | null;
  const url = l ? httpsOnly(l.url) : null;
  return l && url && str(l.text) && l.text.trim() ? { text: l.text, url } : null;
}

/** "4.4 from 1,210 ratings": the source's own number, one decimal place. */
export function outsideValue(o: OutsideCard): string {
  const v = (Math.round(o.rating * 10) / 10).toFixed(1);
  return o.count === null ? v : `${v} from ${o.count.toLocaleString("en-GB")} ${o.count === 1 ? "rating" : "ratings"}`;
}

/** "via third-party data, checked 12 Nov" */
export function outsideDetail(o: OutsideCard): string {
  const c = checkedText(o.checkedOn);
  return [o.via ? `via ${o.via}` : "", c ? `checked ${c}` : ""].filter(Boolean).join(", ");
}

/** "From Google" over the excerpts. */
export const excerptsTitle = (o: OutsideCard) => `From ${o.label}`;

/** The links under the rows: the outside row's own page, else "Read reviews on Google Maps". */
export function ratingsLink(r: RatingsCard | null): LinkCard | null {
  if (r?.outside) return r.outside.moreUrl ? { text: `See on ${r.outside.label}`, url: r.outside.moreUrl } : null;
  return r?.reviewsLink ?? null;
}

export function toTake(v: unknown): TakeCard | null {
  const o = v as Record<string, unknown> | null;
  if (!o || !str(o.id) || !num(o.overall) || !str(o.createdAt) || !strOrNull(o.text ?? null)) return null;
  const a = o.author as Record<string, unknown> | null;
  const ver = o.verification as Record<string, unknown> | null;
  const level = ver && ["v0", "v1", "v2", "v3"].includes(ver.level as string) ? (ver.level as TakeCard["verification"]["level"]) : "v0";
  return {
    id: o.id,
    author: a && str(a.id) ? { id: a.id, handle: strOrNull(a.handle ?? null) ? ((a.handle as string | null) ?? null) : null, firstName: str(a.firstName) ? a.firstName : null } : null,
    formerUser: o.formerUser === true,
    overall: o.overall,
    text: (o.text as string | null) ?? null,
    tags: Array.isArray(o.tags) ? o.tags.filter(str) : [],
    verification: { level, badge: ver && str(ver.badge) ? ver.badge : null },
    createdAt: o.createdAt,
    editedAt: str(o.editedAt) ? o.editedAt : null,
    dishes: Array.isArray(o.dishes) ? o.dishes.filter(str).slice(0, 3) : [],
    reactions: countsOf(o.reactions),
    reply: replyOf(o.reply),
  };
}

function replyOf(v: unknown): TakeCard["reply"] {
  const body = (v as { body?: unknown } | null)?.body;
  return str(body) && body.trim() ? { body } : null;
}

function countsOf(v: unknown): Record<string, number> {
  const c = (v as { counts?: unknown } | null)?.counts;
  if (!c || typeof c !== "object") return {};
  return Object.fromEntries(Object.entries(c as Record<string, unknown>).filter(([, n]) => num(n) && n >= 0).map(([k, n]) => [k, Math.floor(n as number)]));
}

export function toRatings(v: unknown): RatingsCard | null {
  const o = v as Record<string, unknown> | null;
  const t = o?.tonightly as Record<string, unknown> | undefined;
  if (!o || !t || (t.state !== "new" && t.state !== "rated") || !str(t.label) || !num(t.count)) return null;
  const f = o.friends as Record<string, unknown> | null;
  return {
    tonightly: { state: t.state, label: t.label, rating: num(t.rating) ? t.rating : null, count: t.count },
    friends: f && num(f.rating) && num(f.count) ? { rating: f.rating, count: f.count } : null,
    removedForRules: num(o.removedForRules) ? o.removedForRules : null,
    howRatingsWork: str(o.howRatingsWork) ? o.howRatingsWork : "",
    outside: toOutside(o.outside),
    reviewsLink: toLink(o.reviewsLink),
  };
}

/** `viewer`: what this browser's person says about themselves (server-api.ts `viewerHeaders`; the page passes it, as this file is also used in the browser). */
type Viewer = Record<string, string>;

// Nothing is kept by default: a deleted or removed Take, and what it counted towards, must be gone on the next visit.
async function getJson(placeId: string, part: string, viewer: Viewer, revalidate: number): Promise<unknown> {
  const path = `/places/${encodeURIComponent(placeId)}/${part}`;
  const res = await fetch(`${API_URL_SERVER}${path}`, { headers: viewer, next: { revalidate, tags: [placeTag(placeId)] } } as RequestInit);
  if (!res.ok) throw new Error(`API ${res.status} on ${path}`);
  return res.json();
}

/** The newest Takes on a place, or `failed` when the API cannot answer (the page says so). */
export async function placeTakes(placeId: string, viewer: Viewer = {}, revalidate = 0): Promise<{ takes: TakeCard[]; failed: boolean }> {
  try {
    const j = (await getJson(placeId, "takes?limit=10", viewer, revalidate)) as { takes?: unknown };
    if (!Array.isArray(j.takes)) return { takes: [], failed: true };
    return { takes: j.takes.map(toTake).filter((t): t is TakeCard => t !== null), failed: false };
  } catch {
    return { takes: [], failed: true };
  }
}

/** T31: "Popular here" for a place, or an empty list when the API cannot answer (the strip hides). */
export async function placeDishes(placeId: string, viewer: Viewer = {}, revalidate = 0): Promise<DishCard[]> {
  try {
    return toDishes(await getJson(placeId, "dishes", viewer, revalidate));
  } catch {
    return [];
  }
}

/** The Plansy rating row (the page is public, so there is no Friends row: that needs a sign-in). */
export async function placeRatings(placeId: string, viewer: Viewer = {}, revalidate = 0): Promise<{ ratings: RatingsCard | null; failed: boolean }> {
  try {
    const r = toRatings(await getJson(placeId, "ratings", viewer, revalidate));
    return { ratings: r, failed: r === null };
  } catch {
    return { ratings: null, failed: true };
  }
}

/** "4.5" for the half-step scale. */
export const stars = (n: number) => (Math.round(n * 2) / 2).toFixed(1);

/** U34: an average is shown to one decimal, as the phone shows it, never rounded to a half. */
export const average = (n: number) => n.toFixed(1);

/** Who wrote it, as others see it: first name, else handle, else "Former user". */
export function byline(t: TakeCard): string {
  if (!t.author || t.formerUser) return "Former user";
  return t.author.firstName ?? (t.author.handle ? `@${t.author.handle}` : "Someone");
}
