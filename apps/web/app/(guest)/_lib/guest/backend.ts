/**
 * The guest calls, behind one interface. Two implementations:
 *  - the API (`/guest/plans/...`, proposed in contract.ts), the real one;
 *  - a local mock (mock.ts), only when GUEST_PLAN_MOCK=1 and TONIGHTLY_ENV is local or test.
 * Server only. Nothing here reads cookies: callers pass the token in.
 */
import { isGuestCard, isLinkCode, normaliseCard, type GuestCard, type GuestErrorCode, type JoinResult, type VoteValue } from "./contract";
import { fail, ok, REASON_OF, type Outcome } from "./outcome";

export interface GuestBackend {
  card(code: string, token: string | null): Promise<Outcome<GuestCard>>;
  join(code: string, firstName: string | null): Promise<Outcome<JoinResult>>;
  vote(code: string, token: string, pitchId: string, value: VoteValue): Promise<Outcome<GuestCard>>;
  answer(code: string, token: string, state: "in" | "out"): Promise<Outcome<GuestCard>>;
  rename(code: string, token: string, firstName: string): Promise<Outcome<GuestCard>>;
}

/** Is the local mock on? Both flags, so a leftover variable can never switch it on elsewhere. */
export const planMockOn = (): boolean =>
  process.env.GUEST_PLAN_MOCK === "1" && ["local", "test"].includes(process.env.TONIGHTLY_ENV ?? "");

/** On a real site (staging, production) the API address must be set. A local default would point at nothing. */
export const isRealSite = (): boolean => ["staging", "production"].includes(process.env.TONIGHTLY_ENV ?? "");

/** The API this site calls, or null when a real site has no API address (then the page says so, it never guesses). */
export function apiBase(): string | null {
  const set = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL;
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
  method: "GET" | "POST" | "PUT",
  token: string | null,
  body?: unknown,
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
        ...(await siteHeaders()),
        ...(token ? { "x-guest-token": token } : {}),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    return fail("unavailable");
  }
  const json = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
  if (res.ok) return json === null ? fail("unavailable") : ok(json);
  const code2 = json?.error?.code as GuestErrorCode | undefined;
  const reason = code2 ? REASON_OF[code2] : undefined;
  if (reason) return fail(reason);
  if (res.status === 429) return fail("unavailable", "Too many tries. Wait a minute and try again.");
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
  const card = normaliseCard(o.value);
  return isGuestCard(card) ? ok(card) : fail("unavailable");
}

/** The real thing: this site calls the API on the guest's behalf. `f` is injectable for tests. */
export function apiBackend(f: Fetch = fetch): GuestBackend {
  return {
    card: async (code, token) => asCard(await send(f, code, "", "GET", token)),
    join: async (code, firstName) => {
      const o = await send(f, code, "/join", "POST", null, firstName ? { firstName } : {});
      if (!o.ok) return o;
      const v = o.value as { token?: unknown; card?: unknown };
      const card = normaliseCard(v.card);
      return typeof v.token === "string" && v.token.length >= 16 && isGuestCard(card) ? ok({ token: v.token, card }) : fail("unavailable");
    },
    vote: async (code, token, pitchId, value) => asCard(await send(f, code, "/vote", "PUT", token, { pitchId, value })),
    answer: async (code, token, state) => asCard(await send(f, code, "/answer", "PUT", token, { state })),
    rename: async (code, token, firstName) => asCard(await send(f, code, "/name", "PUT", token, { firstName })),
  };
}

/** The backend this server runs with. The mock is loaded only when it is on. */
export async function backend(): Promise<GuestBackend> {
  if (planMockOn()) return (await import("./mock")).mockBackend();
  return apiBackend();
}
