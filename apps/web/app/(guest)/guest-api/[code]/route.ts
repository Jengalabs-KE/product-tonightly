/**
 * This site's guest calls, used by the guest page's scripts. They add the guest's token (from the
 * httpOnly cookie) and call the API, or the local mock when GUEST_PLAN_MOCK=1.
 * GET: the plan card for this browser. DELETE: forget this browser's guest ("start again").
 */
import { backend } from "../../_lib/guest/backend";
import { dropToken, readToken } from "../../_lib/guest/session";
import { cardResponse, json } from "../../_lib/guest/http";
import { fail } from "../../_lib/guest/outcome";

type Ctx = { params: Promise<{ code: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { code } = await params;
  const t = await readToken(code);
  if (t.state === "malformed") return cardResponse(fail("bad_token"));
  return cardResponse(await (await backend()).card(code, t.state === "token" ? t.token : null));
}

export async function DELETE(req: Request, { params }: Ctx) {
  if (req.headers.get("sec-fetch-site") === "cross-site") return json({ error: { code: "bad_request", message: "Not from here." } }, 403);
  const { code } = await params;
  await dropToken(code);
  return json({ ok: true });
}
