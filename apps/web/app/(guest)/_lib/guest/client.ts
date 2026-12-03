/**
 * The browser side of the guest calls: this site's `/guest-api/<code>` routes, which add the guest's
 * token from the cookie. Small on purpose (no schema library) so the first screen stays light.
 */
import { isGuestCard, type GuestCard, type GuestErrorCode, type VoteValue } from "./contract";

export class GuestCallError extends Error {
  constructor(readonly status: number, readonly code: GuestErrorCode | "network", message: string) {
    super(message);
    this.name = "GuestCallError";
  }
}

export const OFFLINE = "We can't reach the internet. Check your connection and try again.";
export const BROKE = "That didn't work on our side. Try again in a moment.";

async function call(code: string, method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown): Promise<GuestCard | null> {
  let res: Response;
  try {
    res = await fetch(`/guest-api/${encodeURIComponent(code)}${path}`, {
      method,
      headers: { accept: "application/json", ...(body === undefined ? {} : { "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new GuestCallError(0, "network", OFFLINE);
  }
  const json = (await res.json().catch(() => null)) as { card?: unknown; error?: { code?: string; message?: string } } | null;
  if (method === "DELETE") {
    if (!res.ok) throw new GuestCallError(res.status, "unavailable", BROKE);
    return null;
  }
  if (!res.ok) throw new GuestCallError(res.status, (json?.error?.code as GuestErrorCode | undefined) ?? "unavailable", json?.error?.message || BROKE);
  if (!json || !isGuestCard(json.card)) throw new GuestCallError(502, "unavailable", BROKE);
  return json.card;
}

const must = async (p: Promise<GuestCard | null>): Promise<GuestCard> => (await p) as GuestCard;

export const guestClient = {
  card: (code: string) => must(call(code, "GET", "")),
  join: (code: string, firstName?: string) => must(call(code, "POST", "/join", firstName ? { firstName } : {})),
  vote: (code: string, pitchId: string, value: VoteValue) => must(call(code, "PUT", "/vote", { pitchId, value })),
  answer: (code: string, state: "in" | "out") => must(call(code, "PUT", "/answer", { state })),
  rename: (code: string, firstName: string) => must(call(code, "PUT", "/name", { firstName })),
  /** Forget this browser's guest, so the link can be opened as new. */
  forget: (code: string) => call(code, "DELETE", "") as Promise<null>,
};
