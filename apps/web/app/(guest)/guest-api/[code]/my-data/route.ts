/**
 * pfgdel: this browser's guest deletes what Plansy keeps about them for this plan. The token comes from the
 * cookie and never reaches the page. Once it is gone the cookie goes too, so the link opens as new.
 */
import { crossSite, json, outcomeResponse, readBody } from "../../../_lib/guest/http";
import { guestDataApi, type Deleted } from "../../../_lib/guest/my-data";
import { fail } from "../../../_lib/guest/outcome";
import { dropToken, readToken } from "../../../_lib/guest/session";

type Ctx = { params: Promise<{ code: string }> };
const answer = (v: Deleted) => v;

export async function POST(req: Request, { params }: Ctx) {
  const { code } = await params;
  if (crossSite(req)) return json({ error: { code: "bad_request", message: "Not from here." } }, 403);
  const body = await readBody(req);
  if (body?.confirm !== "DELETE") return outcomeResponse(fail("bad_request"), answer);
  const t = await readToken(code);
  const r = t.state === "token" ? await guestDataApi.remove(code, t.token) : fail("bad_token");
  // Also when the API no longer knows the token (a second tap, or a first answer that got lost): it opens nothing.
  if (r.ok || r.reason === "bad_token") await dropToken(code);
  return outcomeResponse(r, answer);
}
