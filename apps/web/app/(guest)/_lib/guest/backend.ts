/**
 * The guest calls, behind one interface. Two implementations:
 *  - the API (`/guest/plans/...`, proposed in contract.ts), the real one;
 *  - a local mock (mock.ts), only when GUEST_PLAN_MOCK=1 and TONIGHTLY_ENV is local or test.
 * Server only. Nothing here reads cookies: callers pass the token in.
 */
import { fullAddress } from "../../../../src/public-address";
import {
  isAskAnswer, isGuestCard, isLinkCode, isSpotList,
  type AskAnswer, type GuestCard, type GuestErrorCode, type IDecideSuggest, type JoinAnswer, type JoinResult, type PitchTarget, type Spot, type VoteValue,
} from "./contract";
import { fail, ok, REASON_OF, type Outcome } from "./outcome";

export interface GuestBackend {
  card(code: string, token: string | null): Promise<Outcome<GuestCard>>;
  /** `first`: an "I decide" guest's first answer, joined with it. */
  join(code: string, firstName: string | null, first?: JoinAnswer): Promise<Outcome<JoinResult>>;
  vote(code: string, token: string, pitchId: string, value: VoteValue): Promise<Outcome<GuestCard>>;
  answer(code: string, token: string, state: "in" | "out", rev?: number): Promise<Outcome<GuestCard>>;
  rename(code: string, token: string, firstName: string): Promise<Outcome<GuestCard>>;
  /** `viewer`: what this browser's person says about themselves (server-api.ts `viewerHeaders`). */
  spots(code: string, token: string, q: string, viewer?: Record<string, string>): Promise<Outcome<{ spots: Spot[] }>>;
  pitch(code: string, token: string, target: PitchTarget): Promise<Outcome<GuestCard>>;
  ask(code: string, token: string, question: string): Promise<Outcome<AskAnswer>>;
  /** plan/25: another time or another listed place, for the organiser to take or leave. */
  suggest(code: string, token: string, body: IDecideSuggest): Promise<Outcome<GuestCard>>;
  /** plan/25: a suggestion in the guest's own words, for the organiser only. */
  sayWords(code: string, token: string, text: string): Promise<Outcome<GuestCard>>;
  deleteWords(code: string, token: string): Promise<Outcome<GuestCard>>;
  /** T36: take the seat offered from the line. */
  takeSeat(code: string, token: string): Promise<Outcome<GuestCard>>;
  /** T36: leave the line, or turn down the seat offered. */
  leaveLine(code: string, token: string): Promise<Outcome<GuestCard>>;
}

/** Is the local mock on? Both flags, so a leftover variable can never switch it on elsewhere. */
export const planMockOn = (): boolean =>
  process.env.GUEST_PLAN_MOCK === "1" && ["local", "test"].includes(process.env.TONIGHTLY_ENV ?? "");

/** On a real site (staging, production) the API address must be set. A local default would point at nothing. */
export const isRealSite = (): boolean => ["staging", "production"].includes(process.env.TONIGHTLY_ENV ?? "");

/** The API this site calls, or null when a real site has no API address (then the page says so, it never guesses). */
export function apiBase(): string | null {
  const set = process.env.API_URL || fullAddress(process.env.NEXT_PUBLIC_API_URL);
  if (set) return set.replace(/\/$/, "");
  return isRealSite() ? null : "http://127.0.0.1:5185";
}

type Fetch = typeof fetch;

/**
 * Who is this guest, for the API's rate limit? This site's server calls the API for every guest, so
 * without this all guests share one address. Sent only when GUEST_GATEWAY_SECRET is set (the API trusts
 * it only with the same secret). Outside a request (tests, scripts) there is no address to send.
 */
export async function siteHeaders(): Promise<Record<string, string>> {
  const secret = process.env.GUEST_GATEWAY_SECRET;
  if (!secret) return {};
  try {
    const h = await (await import("next/headers")).headers();
    // Our host's proxy appends the address it saw; anything to its left was written by the caller.
    const ip = h.get("x-forwarded-for")?.split(",").at(-1)?.trim();
    return ip ? { "x-guest-gateway": secret, "x-guest-client-ip": ip } : {};
  } catch {
    return {};
  }
}

async function send(
  f: Fetch,
  code: string,
  path: string,
  method: "GET" | "POST" | "PUT" | "DELETE",
  token: string | null,
  body?: unknown,
  /** Pitching and Ask: a refusal says why in the API's own words, and a limit stays a 429. */
  opts: { ownWords?: boolean; limitWords?: boolean; timeoutMs?: number; headers?: Record<string, string> } = {},
): Promise<Outcome<unknown>> {
  if (!isLinkCode(code)) return fail("gone");
  const base = apiBase();
  if (base === null) {
    console.error("guest page: API_URL is not set on this site, so guest links cannot be opened");
    return fail("unavailable");
  }
  let res: Response;
  try {
    res = await f(`${base}/guest/plans/${encodeURIComponent(code)}${path}`, {
      method,
      headers: {
        accept: "application/json",
        ...opts.headers,
        ...(await siteHeaders()),
        ...(token ? { "x-guest-token": token } : {}),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(opts.timeoutMs ?? 5000),
    });
  } catch {
    return fail("unavailable");
  }
  const json = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
  if (res.ok) return json === null ? fail("unavailable") : ok(json);
  const code2 = json?.error?.code as GuestErrorCode | undefined;
  const reason = code2 ? REASON_OF[code2] : undefined;
  if (opts.ownWords && res.status < 500) {
    const said = typeof json?.error?.message === "string" ? json.error.message.trim().slice(0, 300) || undefined : undefined;
    if (reason) return fail(reason, reason === "gone" || reason === "bad_token" ? undefined : said);
    if (res.status === 429) return fail("limit", said);
    return fail("refused", said);
  }
  if (reason) return fail(reason);
  if (res.status === 429) {
    // A join: 20 people have joined in an hour, say, and the API says when to try again.
    const said = opts.limitWords && typeof json?.error?.message === "string" ? json.error.message.trim().slice(0, 300) : "";
    return fail("unavailable", said || "Too many tries. Wait a minute and try again.");
  }
  // An API without the guest routes answers 404, 405 or 501 with its own codes: the page falls back.
  if (res.status === 404 || res.status === 405 || res.status === 501) {
    console.warn(`guest page: the API has no guest route for ${method} /guest/plans/:code${path} (HTTP ${res.status}); falling back to the phone-and-code page`);
    return fail("unsupported");
  }
  // A refusal with a code the page does not map (a 409 `conflict`, say): show the API's own reason.
  // A 5xx is an outage, not a reason: it keeps our own words.
  const apiMessage = json?.error?.message;
  if (res.status < 500 && typeof apiMessage === "string" && apiMessage.trim()) return fail("unavailable", apiMessage.trim().slice(0, 300));
  return fail("unavailable");
}

function asCard(o: Outcome<unknown>): Outcome<GuestCard> {
  if (!o.ok) return o;
  return isGuestCard(o.value) ? ok(o.value) : fail("unavailable");
}

/** The real thing: this site calls the API on the guest's behalf. `f` is injectable for tests. */
export function apiBackend(f: Fetch = fetch): GuestBackend {
  return {
    card: async (code, token) => asCard(await send(f, code, "", "GET", token)),
    join: async (code, firstName, first) => {
      const o = await send(f, code, "/join", "POST", null, { ...(firstName ? { firstName } : {}), ...first }, first ? { ownWords: true } : { limitWords: true });
      if (!o.ok) return o;
      const v = o.value as { token?: unknown; card?: unknown };
      return typeof v.token === "string" && v.token.length >= 16 && isGuestCard(v.card) ? ok({ token: v.token, card: v.card }) : fail("unavailable");
    },
    vote: async (code, token, pitchId, value) => asCard(await send(f, code, "/vote", "PUT", token, { pitchId, value })),
    answer: async (code, token, state, rev) =>
      asCard(await send(f, code, "/answer", "PUT", token, rev === undefined ? { state } : { state, rev }, rev === undefined ? {} : { ownWords: true })),
    rename: async (code, token, firstName) => asCard(await send(f, code, "/name", "PUT", token, { firstName })),
    spots: async (code, token, q, viewer) => {
      const o = await send(f, code, `/spots?q=${encodeURIComponent(q)}`, "GET", token, undefined, { ownWords: true, headers: viewer });
      if (!o.ok) return o;
      return isSpotList(o.value) ? ok(o.value) : fail("unavailable");
    },
    pitch: async (code, token, target) => asCard(await send(f, code, "/pitches", "POST", token, target, { ownWords: true })),
    suggest: async (code, token, body) => asCard(await send(f, code, "/suggest", "POST", token, body, { ownWords: true })),
    sayWords: async (code, token, text) => asCard(await send(f, code, "/words", "POST", token, { text }, { ownWords: true })),
    deleteWords: async (code, token) => asCard(await send(f, code, "/words", "DELETE", token, undefined, { ownWords: true })),
    takeSeat: async (code, token) => asCard(await send(f, code, "/seat", "POST", token, undefined, { ownWords: true })),
    leaveLine: async (code, token) => asCard(await send(f, code, "/line", "DELETE", token, undefined, { ownWords: true })),
    ask: async (code, token, question) => {
      const o = await send(f, code, "/ask", "POST", token, { question }, { ownWords: true, timeoutMs: 12_000 });
      if (!o.ok) return o;
      return isAskAnswer(o.value) ? ok(o.value) : fail("unavailable");
    },
  };
}

/** The backend this server runs with. The mock is loaded only when it is on. */
export async function backend(): Promise<GuestBackend> {
  if (planMockOn()) return (await import("./mock")).mockBackend();
  return apiBackend();
}
