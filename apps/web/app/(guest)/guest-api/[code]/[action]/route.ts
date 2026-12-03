/**
 * The guest's changes: join (POST), vote, answer and name (PUT). The token comes from the cookie.
 * `join` sets the cookie; nothing here sends the token to the page.
 */
import { backend } from "../../../_lib/guest/backend";
import { cleanFirstName, VOTE_VALUES, type VoteValue } from "../../../_lib/guest/contract";
import { cardResponse, crossSite, json, readBody } from "../../../_lib/guest/http";
import { fail, type Outcome } from "../../../_lib/guest/outcome";
import { readToken, saveToken } from "../../../_lib/guest/session";
import type { GuestCard } from "../../../_lib/guest/contract";

type Ctx = { params: Promise<{ code: string; action: string }> };

const bad = (message = "That didn't go through. Check it and try again.") => json({ error: { code: "bad_request", message } }, 400);

export async function POST(req: Request, { params }: Ctx) {
  const { code, action } = await params;
  if (action !== "join") return json({ error: { code: "bad_request", message: "No such call." } }, 404);
  if (crossSite(req)) return json({ error: { code: "bad_request", message: "Not from here." } }, 403);
  const body = await readBody(req);
  if (!body) return bad();
  // A name is optional; if one is sent it must be a real one.
  const given = body.firstName;
  const firstName = given === undefined || given === null || given === "" ? null : cleanFirstName(given);
  if (given !== undefined && given !== null && given !== "" && firstName === null) return bad("Type a first name, up to 40 characters.");
  const be = await backend();
  // One guest per browser: a good token for this plan means this browser has already joined.
  const t = await readToken(code);
  if (t.state === "token") {
    const again = await be.card(code, t.token);
    if (again.ok) return cardResponse(again);
  }
  const j = await be.join(code, firstName);
  if (!j.ok) return cardResponse(j);
  await saveToken(code, j.value.token);
  return cardResponse({ ok: true, value: j.value.card });
}

export async function PUT(req: Request, { params }: Ctx) {
  const { code, action } = await params;
  if (!["vote", "answer", "name"].includes(action)) return json({ error: { code: "bad_request", message: "No such call." } }, 404);
  if (crossSite(req)) return json({ error: { code: "bad_request", message: "Not from here." } }, 403);
  const t = await readToken(code);
  // No token, or one that cannot be a token: this browser has not joined (or its spot has ended).
  if (t.state !== "token") return cardResponse(fail("bad_token"));
  const body = await readBody(req);
  if (!body) return bad();
  const be = await backend();
  let out: Outcome<GuestCard>;
  if (action === "vote") {
    const { pitchId, value } = body;
    if (typeof pitchId !== "string" || pitchId.length === 0 || pitchId.length > 64 || !VOTE_VALUES.includes(value as VoteValue)) return bad();
    out = await be.vote(code, t.token, pitchId, value as VoteValue);
  } else if (action === "answer") {
    if (body.state !== "in" && body.state !== "out") return bad();
    out = await be.answer(code, t.token, body.state);
  } else {
    const name = cleanFirstName(body.firstName);
    if (!name) return bad("Type a first name, up to 40 characters.");
    out = await be.rename(code, t.token, name);
  }
  return cardResponse(out);
}
