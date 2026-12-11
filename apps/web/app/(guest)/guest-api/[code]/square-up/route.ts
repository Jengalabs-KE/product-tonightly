/**
 * pt40: the guest's Square up. GET reads it; POST marks the guest's own share paid, by M-Pesa or in
 * cash. The token comes from the cookie and never reaches the page. Nothing here moves money.
 */
import { crossSite, json, outcomeResponse, readBody } from "../../../_lib/guest/http";
import { fail } from "../../../_lib/guest/outcome";
import { readToken } from "../../../_lib/guest/session";
import { guestSquareUpApi, type GuestSquareUpAnswer } from "../../../_lib/guest/squareup";

type Ctx = { params: Promise<{ code: string }> };
const answer = (v: GuestSquareUpAnswer) => v;

export async function GET(_req: Request, { params }: Ctx) {
  const { code } = await params;
  const t = await readToken(code);
  if (t.state !== "token") return outcomeResponse(fail("bad_token"), answer);
  return outcomeResponse(await guestSquareUpApi.read(code, t.token), answer);
}

export async function POST(req: Request, { params }: Ctx) {
  const { code } = await params;
  if (crossSite(req)) return json({ error: { code: "bad_request", message: "Not from here." } }, 403);
  const t = await readToken(code);
  if (t.state !== "token") return outcomeResponse(fail("bad_token"), answer);
  const body = await readBody(req);
  if (!body || (body.paidIn !== "mpesa" && body.paidIn !== "cash")) return outcomeResponse(fail("bad_request"), answer);
  return outcomeResponse(await guestSquareUpApi.paid(code, t.token, body.paidIn), answer);
}
