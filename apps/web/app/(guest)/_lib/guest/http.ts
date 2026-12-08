/** Small helpers for this site's guest routes. Server only. */
import { CODE_OF, STATUS_OF, type Outcome } from "./outcome";
import type { GuestCard } from "./contract";

export const json = (body: unknown, status = 200): Response =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** An outcome as this site's answer: `wrap` shapes a good one, a failure is always `{ error }`. */
export function outcomeResponse<T>(o: Outcome<T>, wrap: (v: T) => unknown): Response {
  return o.ok ? json(wrap(o.value)) : json({ error: { code: CODE_OF[o.reason], message: o.message } }, STATUS_OF[o.reason]);
}

export const cardResponse = (o: Outcome<GuestCard>): Response => outcomeResponse(o, (card) => ({ card }));

/** The most a body may be: a name, a vote or an answer is far smaller. */
export const MAX_BODY = 2048;

/** Reads a small JSON object, or null when it is too big, not JSON or not an object. */
export async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  // Only JSON from our own page: a form post from another site cannot send this content type.
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return null;
  const text = await req.text().catch(() => "");
  if (text.length === 0 || text.length > MAX_BODY) return null;
  try {
    const v: unknown = JSON.parse(text);
    return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Calls that change something are refused when the browser says they come from another site. */
export const crossSite = (req: Request): boolean => req.headers.get("sec-fetch-site") === "cross-site";
