/**
 * pt40: the guest's Square up calls to the API (`/guest/plans/<code>/square-up`), with the guest's own
 * token. Server only: callers pass the token from the cookie. Never throws: every case is an Outcome.
 * The API only ever keeps amounts and "paid" marks; nothing here moves or asks for money.
 * With the local mock on there is no API, so there is no Square up to show.
 */
import { apiBase, planMockOn, siteHeaders } from "./backend";
import { isLinkCode } from "./contract";
import { fail, ok, REASON_OF, type Outcome } from "./outcome";

export type PaidIn = "mpesa" | "cash";

export interface GuestSquareUpLine {
  you: boolean;
  guest?: boolean;
  /** A guest's first name. The API sends none for members of the plan. */
  name?: string | null;
  /** They deleted their account; their part stays in the bill. */
  left?: boolean;
  due: number;
  state: "owed" | "marked_paid" | "confirmed" | "waived";
  paidIn?: PaidIn | null;
}
/** The parts of packages/contracts GuestSquareUpView this page shows, in whole shillings. */
export interface GuestSquareUp {
  id: string;
  status: "open" | "settled";
  currency: "KES";
  payTo: { kind: "mpesa"; number: string } | null;
  venueName: string | null;
  tipShillings: number;
  totalShillings: number;
  lines: GuestSquareUpLine[];
  /** The person who paid is no longer in the plan: read only, with no number (pf37a). */
  payerGone?: boolean;
  /** Comes with `payerGone`: false when the plan has no organiser left to start a new bill. Their name may be kept off the link. */
  hasOrganiser?: boolean;
}
export type GuestSquareUpAnswer = { squareUp: GuestSquareUp | null };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isAmount = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const STATES = ["owed", "marked_paid", "confirmed", "waived"];

export function isGuestSquareUpAnswer(v: unknown): v is GuestSquareUpAnswer {
  if (!isObj(v)) return false;
  const s = v.squareUp;
  if (s === null) return true;
  if (!isObj(s) || typeof s.id !== "string" || (s.status !== "open" && s.status !== "settled") || s.currency !== "KES") return false;
  if (!(s.payTo === null || (isObj(s.payTo) && typeof s.payTo.number === "string"))) return false;
  if (!(s.venueName === null || typeof s.venueName === "string") || !isAmount(s.totalShillings) || !isAmount(s.tipShillings) || !Array.isArray(s.lines)) return false;
  if (s.payerGone !== undefined && typeof s.payerGone !== "boolean") return false;
  if (s.hasOrganiser !== undefined && typeof s.hasOrganiser !== "boolean") return false;
  return s.lines.every((l) => isObj(l) && typeof l.you === "boolean" && isAmount(l.due) && STATES.includes(l.state as string));
}

type Fetch = typeof fetch;

async function send(f: Fetch, code: string, token: string, path: "" | "/paid", body?: { paidIn: PaidIn }): Promise<Outcome<GuestSquareUpAnswer>> {
  if (!isLinkCode(code)) return fail("gone");
  const base = apiBase();
  if (base === null) return fail("unavailable");
  let res: Response;
  try {
    res = await f(`${base}/guest/plans/${encodeURIComponent(code)}/square-up${path}`, {
      method: body ? "POST" : "GET",
      headers: { accept: "application/json", ...(await siteHeaders()), "x-guest-token": token, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return fail("unavailable");
  }
  const answer = (await res.json().catch(() => null)) as unknown;
  if (!res.ok) {
    const err = isObj(answer) && isObj(answer.error) ? answer.error : {};
    const known = REASON_OF[err.code as keyof typeof REASON_OF];
    // The split moved on (started over, settled, or already marked): the API says which, in plain words.
    const reason = known ?? (res.status === 404 || res.status === 409 ? "refused" : res.status === 429 ? "limit" : "unavailable");
    return fail(reason, reason === "refused" && typeof err.message === "string" ? err.message : undefined);
  }
  return isGuestSquareUpAnswer(answer) ? ok(answer) : fail("unavailable");
}

export const guestSquareUpApi = {
  read: (code: string, token: string, f: Fetch = fetch): Promise<Outcome<GuestSquareUpAnswer>> =>
    planMockOn() ? Promise.resolve(ok({ squareUp: null })) : send(f, code, token, ""),
  paid: (code: string, token: string, paidIn: PaidIn, f: Fetch = fetch): Promise<Outcome<GuestSquareUpAnswer>> =>
    planMockOn() ? Promise.resolve(fail("unavailable")) : send(f, code, token, "/paid", { paidIn }),
};
