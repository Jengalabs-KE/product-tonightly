// Takes and ratings for public pages, from the API's Takes routes (B30, mounted by B42):
// GET /places/:placeId/takes and GET /places/:placeId/ratings. They are not in packages/contracts
// yet, so the typed client cannot call them; this file reads them by hand and checks the shape.
import { API_URL_SERVER } from "@/src/consumer/lib/config";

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

export type RatingsCard = {
  tonightly: { state: "new" | "rated"; label: string; rating: number | null; count: number };
  friends: { rating: number; count: number } | null;
  removedForRules: number | null;
  howRatingsWork: string;
};

const str = (v: unknown): v is string => typeof v === "string";
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const strOrNull = (v: unknown): v is string | null => v === null || str(v);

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
  };
}

async function getJson(path: string, revalidate: number): Promise<unknown> {
  const res = await fetch(`${API_URL_SERVER}${path}`, { next: { revalidate } } as RequestInit);
  if (!res.ok) throw new Error(`API ${res.status} on ${path}`);
  return res.json();
}

/** The newest Takes on a place, or `failed` when the API cannot answer (the page says so). */
export async function placeTakes(placeId: string, revalidate = 300): Promise<{ takes: TakeCard[]; failed: boolean }> {
  try {
    const j = (await getJson(`/places/${encodeURIComponent(placeId)}/takes?limit=10`, revalidate)) as { takes?: unknown };
    if (!Array.isArray(j.takes)) return { takes: [], failed: true };
    return { takes: j.takes.map(toTake).filter((t): t is TakeCard => t !== null), failed: false };
  } catch {
    return { takes: [], failed: true };
  }
}

/** The Tonightly rating row (the page is public, so there is no Friends row: that needs a sign-in). */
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
