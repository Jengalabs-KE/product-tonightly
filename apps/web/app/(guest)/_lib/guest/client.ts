/**
 * The browser side of the guest calls: this site's `/guest-api/<code>` routes, which add the guest's
 * token from the cookie. Small on purpose (no schema library) so the first screen stays light.
 */
import {
  isAskAnswer, isGuestCard, isSpotList,
  type AskAnswer, type GuestCard, type GuestErrorCode, type IDecideSuggest, type JoinAnswer, type PitchTarget, type Spot, type VoteValue,
} from "./contract";

export class GuestCallError extends Error {
  constructor(readonly status: number, readonly code: GuestErrorCode | "network", message: string) {
    super(message);
    this.name = "GuestCallError";
  }
}

export const OFFLINE = "We can't reach the internet. Check your connection and try again.";
export const BROKE = "That didn't work on our side. Try again in a moment.";

type Reply = { card?: unknown; answer?: unknown; spots?: unknown; error?: { code?: string; message?: string } } | null;

async function request(code: string, method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown): Promise<Reply> {
  let res: Response;
  try {
    res = await fetch(`/guest-api/${encodeURIComponent(code)}${path}`, {
      method,
      headers: { accept: "application/json", ...(body === undefined ? {} : { "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      keepalive: method !== "GET", // a change already sent still arrives if the guest leaves
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new GuestCallError(0, "network", OFFLINE);
  }
  const json = (await res.json().catch(() => null)) as Reply;
  if (method === "DELETE") {
    if (!res.ok) throw new GuestCallError(res.status, "unavailable", BROKE);
    return null;
  }
  if (!res.ok) throw new GuestCallError(res.status, (json?.error?.code as GuestErrorCode | undefined) ?? "unavailable", json?.error?.message || BROKE);
  return json;
}

const broke = () => new GuestCallError(502, "unavailable", BROKE);

async function call(code: string, method: "GET" | "POST" | "PUT", path: string, body?: unknown): Promise<GuestCard> {
  const json = await request(code, method, path, body);
  if (!json || !isGuestCard(json.card)) throw broke();
  return json.card;
}

export const guestClient = {
  card: (code: string) => call(code, "GET", ""),
  join: (code: string, firstName?: string) => call(code, "POST", "/join", firstName ? { firstName } : {}),
  /** "I decide": the first tap joins with the answer. */
  joinWith: (code: string, first: JoinAnswer, firstName?: string) => call(code, "POST", "/join", { ...first, ...(firstName ? { firstName } : {}) }),
  suggest: (code: string, body: IDecideSuggest) => call(code, "POST", "/suggest", body),
  /** plan/25, in your own words: say it, or take it back. */
  sayWords: (code: string, text: string) => call(code, "POST", "/words", { text }),
  deleteWords: (code: string) => call(code, "POST", "/delete-words", {}),
  vote: (code: string, pitchId: string, value: VoteValue) => call(code, "PUT", "/vote", { pitchId, value }),
  answer: (code: string, state: "in" | "out", rev?: number) => call(code, "PUT", "/answer", rev === undefined ? { state } : { state, rev }),
  rename: (code: string, firstName: string) => call(code, "PUT", "/name", { firstName }),
  pitch: (code: string, target: PitchTarget) => call(code, "POST", "/pitch", target),
  takeSeat: (code: string) => call(code, "POST", "/seat", {}),
  leaveLine: (code: string) => call(code, "POST", "/leave-line", {}),
  spots: async (code: string, q: string): Promise<Spot[]> => {
    const json = await request(code, "GET", `/spots?q=${encodeURIComponent(q)}`);
    if (!isSpotList(json)) throw broke();
    return json.spots;
  },
  ask: async (code: string, question: string): Promise<AskAnswer> => {
    const json = await request(code, "POST", "/ask", { question });
    if (!json || !isAskAnswer(json.answer)) throw broke();
    return json.answer;
  },
  /** Forget this browser's guest, so the link can be opened as new. */
  forget: async (code: string): Promise<null> => {
    await request(code, "DELETE", "");
    return null;
  },
};
