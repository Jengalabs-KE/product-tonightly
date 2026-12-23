/**
 * Someone signed in joins a plan as themself: by its link (the guest page) or its 6-letter code (Plans).
 * It goes through this site because only this site can read the guest tokens this browser holds (httpOnly
 * cookies). They are sent with the join, so the API can turn the person's own guest place into them, and nobody
 * is on the plan twice. A browser can be shared, so the API first asks whose the place is, and moves it only when
 * the page sends the person's yes. Never a guest's join: with no sign-in it is refused.
 */
import { cookies } from "next/headers";
import { apiBase } from "../../_lib/guest/backend";
import { isLinkCode } from "../../_lib/guest/contract";
import { crossSite, json, readBody } from "../../_lib/guest/http";
import { cookieName, TOKEN_SHAPE } from "../../_lib/guest/session";

const PREFIX = cookieName("");
const down = () => json({ error: { code: "unavailable", message: "That didn't work on our side. Try again in a moment." } }, 503);

export async function POST(req: Request) {
  if (crossSite(req)) return json({ error: { code: "bad_request", message: "Not from here." } }, 403);
  const auth = req.headers.get("authorization");
  if (!auth) return json({ error: { code: "unauthorised", message: "Sign in first." } }, 401);
  const body = await readBody(req);
  const link = body && isLinkCode(String(body.linkCode ?? "")) ? String(body.linkCode) : null;
  if (!body || (link === null) === (typeof body.keycode !== "string"))
    return json({ error: { code: "bad_request", message: "That didn't go through. Check it and try again." } }, 400);
  const base = apiBase();
  if (base === null) return down();

  // A link names its one cookie. A 6-letter code does not say which link it is, so the API is asked about each.
  const jar = await cookies();
  const held = jar.getAll().filter((c) => c.name.startsWith(PREFIX) && TOKEN_SHAPE.test(c.value) && (link === null || c.name === cookieName(link)));
  const device = req.headers.get("x-device-id");
  let res: Response;
  try {
    res = await fetch(`${base}/plans/join`, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        authorization: auth,
        ...(device ? { "x-device-id": device } : {}),
        ...(held.length > 0 ? { "x-guest-tokens": held.map((c) => c.value).join(",") } : {}),
      },
      body: JSON.stringify({
        ...(link === null ? { keycode: body.keycode } : { linkCode: link }),
        ...(typeof body.leaveFirst === "boolean" ? { leaveFirst: body.leaveFirst } : {}),
        ...(body.guestPlace === "mine" || body.guestPlace === "not_mine" ? { guestPlace: body.guestPlace } : {}),
        ...(body.answer === "in" || body.answer === "out" || body.answer === "keep" ? { answer: body.answer } : {}),
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return down();
  }
  const out = (await res.json().catch(() => null)) as { guestPlace?: { sentAt?: number } } | null;
  if (out === null) return down();
  // That guest is this person now: its token opens nothing any more.
  const taken = res.ok && out.guestPlace?.sentAt !== undefined ? held[out.guestPlace.sentAt] : undefined;
  if (taken) jar.delete(taken.name);
  return json(out, res.status);
}
