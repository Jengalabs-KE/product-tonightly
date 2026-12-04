/**
 * The party page on B31's real routes: the link's preview on the server, the guest's view and RSVP
 * bound to that one party, and hosting a party on the web. Calls go through the contracts client
 * with validation on, so every answer here has the API's exact shape.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiCallError, CreatePartyBody, createClient, PartyPreview as PreviewSchema, PartyView as ViewSchema } from "@tonightly/contracts";
import { rsvpProblem } from "../../_lib/party";
import { createBody, withQuestion, draftProblem, fromClocks, newDraft, partyInvite, partyLink, toClock } from "../_lib/create";
import { keepAnswers, partyCalls, stageOf, WrongPartyError, type GuestCall, type PartyView } from "../_lib/guest";
import { _clearPartyPreviewCache, getPartyPreview, isPartyCode } from "../_lib/server";

const PLAN = "0b8f2b5e-3c1d-4a2b-9c8d-7e6f5a4b3c2d";
const OTHER = "1c9f3c6f-4d2e-4b3c-8d9e-8f7a6b5c4d3e";
const CODE = "PARTY7AB";

const preview = (over: Partial<PartyView["party"]> = {}): PartyView["party"] => ({
  planId: PLAN, title: "Amani's 30th", type: "birthday", hostFirstName: "Amani", planDate: "2030-01-05",
  window: { start: "2030-01-05T19:00:00+03:00", end: "2030-01-05T23:00:00+03:00" }, areaName: "Kilimani", cover: null, adultsOnly: false,
  plusOnesAllowed: 1, rsvpDeadline: null, questions: ["Any food we should know about?"], approvalNeeded: true, joinable: true, rsvpOpen: true,
  goingCount: 3, status: "open", ...over,
});
const view = (over: Partial<PartyView> = {}, party: Partial<PartyView["party"]> = {}): PartyView =>
  ViewSchema.parse({ party: preview(party), role: "guest", rsvp: null, address: null, venue: null, whoIsGoing: null, host: null, ...over });

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => _clearPartyPreviewCache());
afterEach(() => vi.unstubAllGlobals());

describe("the link's preview, on the server (partyPreview)", () => {
  it("reads the real route for that code, and never asks for the address", async () => {
    const f = vi.fn(async (_url: string) => json(200, preview()));
    vi.stubGlobal("fetch", f);
    const r = await getPartyPreview(CODE, 1_000);
    expect(r.ok && r.preview.title).toBe("Amani's 30th");
    expect(String(f.mock.calls[0]![0])).toMatch(new RegExp(`/parties/link/${CODE}$`));
    expect(JSON.stringify(r)).not.toMatch(/address/i);
  });

  it("refuses a malformed code without calling the API", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(isPartyCode("../../parties")).toBe(false);
    expect(await getPartyPreview("../../parties")).toEqual({ ok: false, reason: "expired" });
    expect(f).not.toHaveBeenCalled();
  });

  it("tells an ended link from an outage, and keeps neither for long", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(404, { error: { code: "not_found", message: "This link has expired." } })));
    expect(await getPartyPreview("GONE1234", 1)).toEqual({ ok: false, reason: "expired" });
    vi.stubGlobal("fetch", vi.fn(async () => json(503, { error: { code: "unavailable", message: "Down." } })));
    expect(await getPartyPreview("DOWN1234", 1)).toEqual({ ok: false, reason: "unavailable" });
    const up = vi.fn(async () => json(200, preview()));
    vi.stubGlobal("fetch", up);
    expect((await getPartyPreview("DOWN1234", 2)).ok).toBe(true);
  });

  it("keeps an answer 30 seconds per link, so WhatsApp's crawler does not use up the allowance", async () => {
    const f = vi.fn(async () => json(200, preview()));
    vi.stubGlobal("fetch", f);
    await getPartyPreview(CODE, 10_000);
    await getPartyPreview(CODE, 20_000);
    expect(f).toHaveBeenCalledTimes(1);
    await getPartyPreview(CODE, 41_000);
    expect(f).toHaveBeenCalledTimes(2);
  });
});

describe("a guest sees only the party behind the link (getMyParty, rsvpParty)", () => {
  /** The guest client's call, through the real contracts client over a stub fetch. */
  function guest(answer: (path: string, method: string, body: unknown) => Response) {
    const seen: Array<{ path: string; query: string; method: string; body: unknown }> = [];
    const client = createClient({
      baseUrl: "http://api.test",
      validate: true,
      getToken: () => "guest-token",
      fetch: (async (url: string, init?: RequestInit) => {
        const u = new URL(url);
        const body = init?.body ? JSON.parse(String(init.body)) : undefined;
        seen.push({ path: u.pathname, query: u.search, method: init?.method ?? "GET", body });
        return answer(u.pathname, init?.method ?? "GET", body);
      }) as typeof fetch,
    });
    return { call: ((n, r) => client.call(n, r)) as GuestCall, seen };
  }

  it("asks for that party's ID with that link's code, and nothing else", async () => {
    const g = guest(() => json(200, view()));
    const v = await partyCalls(g.call, { planId: PLAN, code: CODE }).view();
    expect(v.party.planId).toBe(PLAN);
    expect(g.seen).toEqual([{ path: `/parties/${PLAN}`, query: `?linkCode=${CODE}`, method: "GET", body: undefined }]);
  });

  it("refuses an answer about any other party, so the page can never show it", async () => {
    const g = guest(() => json(200, view({}, { planId: OTHER, title: "Someone else's party" })));
    await expect(partyCalls(g.call, { planId: PLAN, code: CODE }).view()).rejects.toBeInstanceOf(WrongPartyError);
    const h = guest(() => json(200, view({}, { planId: OTHER })));
    await expect(partyCalls(h.call, { planId: PLAN, code: CODE }).rsvp({ answer: "going", answers: {}, plusOnes: 0, confirmed18Plus: false })).rejects.toBeInstanceOf(WrongPartyError);
  });

  it("sends the RSVP with the link code to that party, and passes the API's refusals through", async () => {
    const g = guest((_p, method, body) => {
      if (method !== "PUT") return json(200, view());
      const b = body as { answer: "going" };
      return json(200, view({ rsvp: { answer: b.answer, accepted: false, declined: false, answers: {}, plusOnes: 0, updatedAt: "2026-12-02T09:00:00Z" } }));
    });
    const v = await partyCalls(g.call, { planId: PLAN, code: CODE }).rsvp({ answer: "going", answers: { "Any food we should know about?": "No nuts" }, plusOnes: 1, confirmed18Plus: false });
    expect(g.seen[0]).toMatchObject({ path: `/parties/${PLAN}/rsvp`, method: "PUT", body: { linkCode: CODE, answer: "going", answers: { "Any food we should know about?": "No nuts" }, plusOnes: 1, confirmed18Plus: false } });
    expect(stageOf(v)).toBe("waiting");

    const no = guest(() => json(404, { error: { code: "not_found", message: "This link has expired." } }));
    await expect(partyCalls(no.call, { planId: PLAN, code: CODE }).view()).rejects.toBeInstanceOf(ApiCallError);
  });

  it("the address shows only in the accepted stage; called off, declined and waiting show none", () => {
    expect(stageOf(view())).toBe("answer");
    expect(stageOf(view({}, { joinable: false }))).toBe("closed-no-answer");
    const r = { answer: "going" as const, accepted: false, declined: false, answers: {}, plusOnes: 0, updatedAt: "2026-12-02T09:00:00Z" };
    expect(stageOf(view({ rsvp: r }))).toBe("waiting");
    expect(stageOf(view({ rsvp: { ...r, declined: true } }))).toBe("declined");
    expect(stageOf(view({ rsvp: { ...r, accepted: true }, address: "12 Fixture Court" }))).toBe("in");
    expect(stageOf(view({ rsvp: { ...r, answer: "cant" } }))).toBe("cant");
    expect(stageOf(view({ rsvp: { ...r, accepted: true } }, { status: "cancelled" }))).toBe("called-off");
    expect(stageOf(view({ role: "host", host: { linkCode: CODE, linkOn: true, maxGuests: null, showGuestList: false, counts: { going: 1, maybe: 0, cant: 0, waiting: 2, plusOnes: 0 } } }))).toBe("host");
  });

  it("the page's own RSVP check agrees with the contract preview", () => {
    const p = PreviewSchema.parse(preview({ adultsOnly: true }));
    expect(rsvpProblem(p, { answer: "going", answers: {}, plusOnes: 0, confirmed18Plus: false })).toMatch(/18/);
    expect(rsvpProblem(p, { answer: "going", answers: {}, plusOnes: 2, confirmed18Plus: true })).toMatch(/up to 1/);
    expect(rsvpProblem(p, { answer: "cant", answers: {}, plusOnes: 0, confirmed18Plus: false })).toBeNull();
  });
});

describe("hosting a party on the web (createParty)", () => {
  const now = new Date("2026-12-02T09:00:00Z");
  const ok = { ...newDraft("2026-12-03"), title: "Amani's 30th" };

  it("builds a body the contract accepts, in the city's time, past midnight too", () => {
    const body = CreatePartyBody.parse(createBody({ ...ok, window: fromClocks("21:00", "02:00")!, address: " 12 Fixture Court, Kilimani ", questions: [" Any food? ", ""] }));
    expect(Date.parse(body.window.start)).toBe(Date.parse("2026-12-03T21:00:00+03:00"));
    expect(Date.parse(body.window.end)).toBe(Date.parse("2026-12-04T02:00:00+03:00"));
    expect(body.address).toBe("12 Fixture Court, Kilimani");
    expect(body.questions).toEqual(["Any food?"]);
    expect("address" in createBody(ok)).toBe(false);
  });

  it("catches what the API would refuse, in plain words", () => {
    expect(draftProblem(ok, now)).toBeNull();
    expect(draftProblem({ ...ok, title: " " }, now)).toMatch(/name/);
    expect(draftProblem({ ...ok, day: "2026-12-02", window: [10 * 60, 12 * 60] }, now)).toMatch(/too soon/);
    expect(draftProblem({ ...ok, address: "abc" }, now)).toMatch(/full address/);
    expect(draftProblem({ ...ok, questions: ["Food?", "FOOD?"] }, now)).toMatch(/once/);
    expect(fromClocks("x", "22:00")).toBeNull();
    expect(toClock(25 * 60 + 30)).toBe("01:30");
  });

  it("creates on the real route as a member and gets the link to share, without the address in the invite", async () => {
    const seen: Array<{ path: string; method: string; body: unknown }> = [];
    const api = createClient({
      baseUrl: "http://api.test",
      validate: true,
      getToken: () => "member-token",
      fetch: (async (url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init!.body));
        seen.push({ path: new URL(url).pathname, method: init!.method!, body });
        return json(201, view({ role: "host", address: body.address, host: { linkCode: CODE, linkOn: true, maxGuests: null, showGuestList: false, counts: { going: 0, maybe: 0, cant: 0, waiting: 0, plusOnes: 0 } } }));
      }) as typeof fetch,
    });
    const v = await api.call("createParty", { body: createBody({ ...ok, address: "12 Fixture Court, Kilimani" }) });
    expect(seen[0]).toMatchObject({ path: "/parties", method: "POST", body: { title: "Amani's 30th", type: "birthday", planDate: "2026-12-03" } });
    const link = partyLink("https://plansy.example/", v.host!.linkCode);
    expect(link).toBe(`https://plansy.example/party/${CODE}`);
    const text = partyInvite("Amani", v.party.title, "Sat 5 Jan, 7pm", link);
    expect(text).toBe(`Amani invited you to Amani's 30th, Sat 5 Jan, 7pm. RSVP here, no app needed: ${link}`);
    expect(text).not.toMatch(/Fixture Court/);
  });
});

describe("review round 1 fixes", () => {
  it("a guest who answered can open the party when the link is off: getMyParty by id, no link code, no address in the list", async () => {
    const calls: Array<{ name: string; req: unknown }> = [];
    const call: GuestCall = (async (name: string, req: unknown) => {
      calls.push({ name, req });
      return view({ rsvp: { answer: "going", accepted: true, declined: false, answers: {}, plusOnes: 0, updatedAt: "2030-01-01T00:00:00Z" }, address: "Hse 5" });
    }) as GuestCall;
    const v = await partyCalls(call, { planId: PLAN, code: "" }).view();
    expect(v.address).toBe("Hse 5");
    expect(calls[0]).toEqual({ name: "getMyParty", req: { params: { planId: PLAN }, query: {} } });
  });

  it("answers to a question the host removed or reworded are dropped before the check and the send", () => {
    const kept = keepAnswers(["Food?"], { "Food?": " none ", "Old question": "x", "Blank?": "  " });
    expect(kept).toEqual({ "Food?": "none" });
    expect(rsvpProblem(preview({ questions: ["Food?"] }), { answer: "going", answers: kept, plusOnes: 0, confirmed18Plus: false })).toBeNull();
  });

  it("Enter in the question box adds the question; the same question twice is refused", () => {
    expect(withQuestion([], "  Food? ")).toEqual({ questions: ["Food?"] });
    expect(withQuestion(["Food?"], "food?")).toEqual({ error: "Ask each question once." });
    expect(withQuestion([], "  ")).toBeNull();
  });
});
