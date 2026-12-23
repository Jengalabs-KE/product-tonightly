/**
 * The guest's changes: join, suggest, pitch and ask (POST); vote, answer and name (PUT); and the place search
 * (GET spots). The token comes from the cookie. `join` sets the cookie; nothing here sends the token
 * to the page.
 */
import { viewerHeaders } from "@/src/consumer/lib/server-api";
import { backend } from "../../../_lib/guest/backend";
import { cleanFirstName, MAX_QUESTION, MAX_SPOT_QUERY, VOTE_VALUES, type GuestState, type IDecideSuggest, type JoinAnswer, type PitchTarget, type VoteValue } from "../../../_lib/guest/contract";
import { cardResponse, crossSite, json, outcomeResponse, readBody } from "../../../_lib/guest/http";
import { fail, type Outcome } from "../../../_lib/guest/outcome";
import { readToken, saveToken } from "../../../_lib/guest/session";
import type { GuestCard } from "../../../_lib/guest/contract";

type Ctx = { params: Promise<{ code: string; action: string }> };

const bad = (message = "That didn't go through. Check it and try again.") => json({ error: { code: "bad_request", message } }, 400);
const noSuchCall = () => json({ error: { code: "bad_request", message: "No such call." } }, 404);
const notFromHere = () => json({ error: { code: "bad_request", message: "Not from here." } }, 403);

/** An id as the API takes it, or null. */
const id = (v: unknown): string | null => (typeof v === "string" && v.length > 0 && v.length <= 64 ? v : null);

/** The version of an "I decide" question, or undefined when none was sent. */
const revOf = (v: unknown): number | undefined | null => (v === undefined ? undefined : typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);

/** An "I decide" suggestion: a day and a clock time, or a place. The API checks what they mean. */
function suggestion(body: Record<string, unknown>): IDecideSuggest | null {
  const placeId = id(body.placeId);
  const w = body.when as { day?: unknown; time?: unknown } | null | undefined;
  if ((placeId === null) === (w === undefined || w === null)) return null;
  if (placeId !== null) return { placeId };
  const { day, time } = w!;
  return typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) && typeof time === "string" && /^\d{2}:\d{2}$/.test(time) ? { when: { day, time } } : null;
}

export async function GET(req: Request, { params }: Ctx) {
  const { code, action } = await params;
  if (action !== "spots") return noSuchCall();
  if (crossSite(req)) return notFromHere();
  const t = await readToken(code);
  if (t.state !== "token") return cardResponse(fail("bad_token"));
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim();
  if (q.length < 2 || q.length > MAX_SPOT_QUERY) return bad("Type at least 2 letters of the place's name.");
  // Someone signed in here who says they are under 18 is not shown 18+ places in this search either.
  return outcomeResponse(await (await backend()).spots(code, t.token, q, await viewerHeaders()), (v) => v);
}

export async function POST(req: Request, { params }: Ctx) {
  const { code, action } = await params;
  if (!["join", "pitch", "ask", "suggest", "words", "delete-words", "seat", "leave-line"].includes(action)) return noSuchCall();
  if (crossSite(req)) return notFromHere();
  if (action === "seat" || action === "leave-line" || action === "delete-words") {
    // T36: take the seat offered from the line, or leave the line. plan/25: take back what they typed. No body.
    const t = await readToken(code);
    if (t.state !== "token") return cardResponse(fail("bad_token"));
    const be = await backend();
    if (action === "delete-words") return cardResponse(await be.deleteWords(code, t.token));
    return cardResponse(action === "seat" ? await be.takeSeat(code, t.token) : await be.leaveLine(code, t.token));
  }
  const body = await readBody(req);
  if (action !== "join") {
    const t = await readToken(code);
    if (t.state !== "token") return cardResponse(fail("bad_token"));
    if (!body) return bad();
    if (action === "ask") {
      const question = typeof body.question === "string" ? body.question.trim() : "";
      if (question.length < 2 || question.length > MAX_QUESTION) return bad(`Ask in 2 to ${MAX_QUESTION} characters.`);
      return outcomeResponse(await (await backend()).ask(code, t.token, question), (answer) => ({ answer }));
    }
    if (action === "suggest") {
      const s = suggestion(body);
      return s ? cardResponse(await (await backend()).suggest(code, t.token, s)) : bad("Pick a day and a time, or a place.");
    }
    if (action === "words") {
      // The API tidies and counts it; the page has shown the same count.
      return typeof body.text === "string" ? cardResponse(await (await backend()).sayWords(code, t.token, body.text)) : bad("Type something first.");
    }
    const placeId = id(body.placeId);
    const eventId = id(body.eventId);
    if ((placeId === null) === (eventId === null)) return bad();
    const target: PitchTarget = placeId !== null ? { placeId } : { eventId: eventId! };
    return cardResponse(await (await backend()).pitch(code, t.token, target));
  }
  if (!body) return bad();
  // A name is optional; if one is sent it must be a real one.
  const given = body.firstName;
  const firstName = given === undefined || given === null || given === "" ? null : cleanFirstName(given);
  if (given !== undefined && given !== null && given !== "" && firstName === null) return bad("Type a first name, up to 40 characters.");
  // plan/25: the first answer to an "I decide" question comes with the join.
  let first: JoinAnswer | undefined;
  if (body.state !== undefined) {
    const rev = revOf(body.rev);
    if (!["in", "out", "invited"].includes(body.state as string) || typeof rev !== "number") return bad();
    first = { state: body.state as GuestState, rev };
  }
  const be = await backend();
  // One guest per browser: a good token for this plan means this browser has already joined.
  const t = await readToken(code);
  if (t.state === "token") {
    const again = await be.card(code, t.token);
    if (again.ok) return cardResponse(first && first.state !== "invited" ? await be.answer(code, t.token, first.state, first.rev) : again);
  }
  const j = await be.join(code, firstName, first);
  if (!j.ok) return cardResponse(j);
  await saveToken(code, j.value.token);
  return cardResponse({ ok: true, value: j.value.card });
}

export async function PUT(req: Request, { params }: Ctx) {
  const { code, action } = await params;
  if (!["vote", "answer", "name"].includes(action)) return noSuchCall();
  if (crossSite(req)) return notFromHere();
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
    const rev = revOf(body.rev);
    if (rev === null) return bad();
    out = await be.answer(code, t.token, body.state, rev);
  } else {
    const name = cleanFirstName(body.firstName);
    if (!name) return bad("Type a first name, up to 40 characters.");
    out = await be.rename(code, t.token, name);
  }
  return cardResponse(out);
}
