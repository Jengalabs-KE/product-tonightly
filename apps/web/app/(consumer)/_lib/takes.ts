// Takes and ratings for public pages, from the API's Takes routes (B30, mounted by B42):
// GET /places/:placeId/takes and GET /places/:placeId/ratings. They are not in packages/contracts
// yet, so the typed client cannot call them; this file reads them by hand and checks the shape.
import { API_URL_SERVER } from "@/src/consumer/lib/config";
import type { Take } from "../takes/_lib/takes";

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
};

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
export function checkedText(isoDate: string | null | undefined): string {
  const m = isoDate ? /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate) : null;
  const month = m ? MONTHS[Number(m[2]) - 1] : undefined;
  const day = m ? Number(m[3]) : 0;
  return month && day >= 1 && day <= 31 ? `${day} ${month}` : "";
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
  };
}

/**
 * The whole Take for a v3 card (photos, dish, reactions, target). Fields an older API leaves out
 * get safe defaults; a Take that is not even a TakeCard is dropped.
 */
export function toFullTake(v: unknown): Take | null {
  const c = toTake(v);
  const o = v as Record<string, unknown> | null;
  const target = o?.target as Record<string, unknown> | undefined;
  if (!c || !o || !target || !((target.kind === "place" && str(target.placeId)) || (target.kind === "event" && str(target.eventId)))) return null;
  const reactions = o.reactions as { counts?: unknown; mine?: unknown } | undefined;
  const counts: Record<string, number> = {};
  if (reactions && reactions.counts && typeof reactions.counts === "object") {
    for (const [k, n] of Object.entries(reactions.counts as Record<string, unknown>)) if (num(n) && n >= 0) counts[k] = n;
  }
  return {
    id: c.id,
    target: target.kind === "place" ? { kind: "place", placeId: target.placeId as string } : { kind: "event", eventId: target.eventId as string },
    author: c.author ? { ...c.author, photoPath: null } : null,
    formerUser: c.formerUser,
    mine: o.mine === true,
    overall: c.overall,
    criteria: {},
    text: c.text,
    tags: c.tags,
    customTags: Array.isArray(o.customTags) ? o.customTags.filter(str) : [],
    photos: (Array.isArray(o.photos) ? o.photos : []).flatMap((p) => {
      const x = p as Record<string, unknown> | null;
      return x && str(x.id) && str(x.path) ? [{ id: x.id, path: x.path, url: str(x.url) ? x.url : null, dishTag: str(x.dishTag) ? x.dishTag : null }] : [];
    }),
    verification: c.verification,
    status: o.status === "hidden_pending" || o.status === "removed" ? o.status : "live",
    isSafetyReport: o.isSafetyReport === true,
    reactions: { counts, mine: Array.isArray(reactions?.mine) ? (reactions.mine as unknown[]).filter(str) : [] },
    reply: null,
    createdAt: c.createdAt,
    editedAt: c.editedAt,
  };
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

async function getJson(path: string, revalidate: number): Promise<unknown> {
  const res = await fetch(`${API_URL_SERVER}${path}`, { next: { revalidate } } as RequestInit);
  if (!res.ok) throw new Error(`API ${res.status} on ${path}`);
  return res.json();
}

/** The newest Takes on a place, or `failed` when the API cannot answer (the page says so). */
export async function placeTakes(placeId: string, revalidate = 300): Promise<{ takes: TakeCard[]; full: Take[]; failed: boolean }> {
  try {
    const j = (await getJson(`/places/${encodeURIComponent(placeId)}/takes?limit=10`, revalidate)) as { takes?: unknown };
    if (!Array.isArray(j.takes)) return { takes: [], full: [], failed: true };
    return {
      takes: j.takes.map(toTake).filter((t): t is TakeCard => t !== null),
      full: j.takes.map(toFullTake).filter((t): t is Take => t !== null),
      failed: false,
    };
  } catch {
    return { takes: [], full: [], failed: true };
  }
}

/** The Plansy rating row (the page is public, so there is no Friends row: that needs a sign-in). */
export async function placeRatings(placeId: string, revalidate = 300): Promise<{ ratings: RatingsCard | null; failed: boolean }> {
  try {
    const r = toRatings(await getJson(`/places/${encodeURIComponent(placeId)}/ratings`, revalidate));
    return { ratings: r, failed: r === null };
  } catch {
    return { ratings: null, failed: true };
  }
}

/** "4.5" for the half-step scale. */
export const stars = (n: number) => (Math.round(n * 2) / 2).toFixed(1);

/** Who wrote it, as others see it: first name, else handle, else "Former user". */
export function byline(t: TakeCard): string {
  if (!t.author || t.formerUser) return "Former user";
  return t.author.firstName ?? (t.author.handle ? `@${t.author.handle}` : "Someone");
}
