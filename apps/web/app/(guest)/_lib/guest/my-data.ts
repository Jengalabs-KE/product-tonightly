/**
 * pfgdel: what Plansy keeps about this guest for one plan, and deleting it
 * (`/guest/plans/<code>/my-data`). Server only: callers pass the token from the cookie. Never throws.
 * With the local mock on there is no API, so there is nothing to show or delete.
 */
import type { GuestMyData } from "@tonightly/contracts";
import { apiBase, planMockOn, siteHeaders } from "./backend";
import { isLinkCode } from "./contract";
import { fail, ok, REASON_OF, type Outcome } from "./outcome";

export type { GuestMyData };
export type Deleted = { deleted: true; nameStays: boolean };

type Fetch = typeof fetch;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const LISTS = ["votes", "times", "cant", "suggestions", "bills"] as const;

/** Enough of the shape that the page cannot break on it; the API checks the rest against the contract. */
export const isMyData = (v: unknown): v is GuestMyData =>
  isObj(v) && isObj(v.plan) && typeof v.firstName === "string" && typeof v.nameFromOrganiser === "boolean" && typeof v.photos === "number" &&
  ["invited", "in", "out"].includes(v.answer as string) && LISTS.every((k) => Array.isArray(v[k])) &&
  (v.needs === null || (isObj(v.needs) && Array.isArray(v.needs.diet) && Array.isArray(v.needs.allergies) && Array.isArray(v.needs.areas)));

const isDeleted = (v: unknown): v is Deleted => isObj(v) && v.deleted === true && typeof v.nameStays === "boolean";

async function send<T>(f: Fetch, code: string, token: string, path: string, is: (v: unknown) => v is T, body?: unknown): Promise<Outcome<T>> {
  if (!isLinkCode(code)) return fail("gone");
  const base = planMockOn() ? null : apiBase();
  if (base === null) return fail("unavailable");
  let res: Response;
  try {
    res = await f(`${base}/guest/plans/${encodeURIComponent(code)}/my-data${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { accept: "application/json", ...(await siteHeaders()), "x-guest-token": token, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return fail("unavailable");
  }
  const answer = (await res.json().catch(() => null)) as unknown;
  if (!res.ok) {
    const err = isObj(answer) && isObj(answer.error) ? answer.error : {};
    return fail(REASON_OF[err.code as keyof typeof REASON_OF] ?? (res.status === 429 ? "limit" : "unavailable"));
  }
  return is(answer) ? ok(answer) : fail("unavailable");
}

export const guestDataApi = {
  read: (code: string, token: string, f: Fetch = fetch) => send(f, code, token, "", isMyData),
  remove: (code: string, token: string, f: Fetch = fetch) => send(f, code, token, "/delete", isDeleted, { confirm: "DELETE" }),
};
