/** A signed-in person's tap on a plan link is theirs: this site's join route, and what the page does with the tap. Made-up data only. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

const h = vi.hoisted(() => ({ jar: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...h.jar].map(([name, value]) => ({ name, value })),
    delete: (n: string) => { h.jar.delete(n); },
  }),
}));

import { POST } from "../guest-api/join/route";
import { answerAsSelf, FOOD_NEEDS_NOTE, SAID_OUT_NOTE, type SelfDeps } from "../_lib/guest/asSelf";
import { addedNameStays, signedInAs } from "../_lib/guest/signedIn";

const [A, B] = ["gst_" + "a".repeat(32), "gst_" + "b".repeat(32)];
const PLAN = "11111111-1111-4111-8111-111111111111";
const req = (body: unknown, headers: Record<string, string> = { authorization: "Bearer t" }) =>
  new Request("http://x.test/guest-api/join", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const api = vi.fn<typeof fetch>();
const sent = () => {
  const [url, init] = api.mock.calls[0]!;
  return { url: String(url), headers: init!.headers as Record<string, string>, body: JSON.parse(String(init!.body)) as unknown };
};

beforeEach(() => {
  h.jar.clear();
  api.mockReset();
  vi.stubEnv("API_URL", "http://api.test");
  vi.stubGlobal("fetch", api);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const answers = (body: unknown, status = 200) => api.mockResolvedValue(Response.json(body, { status }));

describe("this site's join for someone signed in", () => {
  it("by code: sends every guest token this browser holds, and forgets only the one that was taken", async () => {
    h.jar.set("pgt_AAAAAA", A).set("other", "x".repeat(32)).set("pgt_BBBBBB", B).set("pgt_CCCCCC", "<bad>");
    answers({ planId: PLAN, joinApproved: true, state: "in", guestPlace: { sentAt: 1, foodNeedsMoved: true } });
    const res = await POST(req({ keycode: "ABCDEF" }));
    expect(res.status).toBe(200);
    expect(sent()).toMatchObject({ url: "http://api.test/plans/join", body: { keycode: "ABCDEF" }, headers: { authorization: "Bearer t", "x-guest-tokens": `${A},${B}` } });
    expect([...h.jar.keys()]).toEqual(["pgt_AAAAAA", "other", "pgt_CCCCCC"]);
    expect(await res.text()).not.toContain("gst_");
  });
  it("by link: sends that link's token only", async () => {
    h.jar.set("pgt_AAAAAA", A).set("pgt_BBBBBB", B);
    answers({ planId: PLAN, joinApproved: true, state: "in" });
    await POST(req({ linkCode: "BBBBBB", leaveFirst: true }));
    expect(sent()).toMatchObject({ body: { linkCode: "BBBBBB", leaveFirst: true }, headers: { "x-guest-tokens": B } });
    expect(h.jar.size).toBe(2); // nothing was taken, so nothing is forgotten
  });
  it("passes on what the person said about the place, and nothing it does not know", async () => {
    h.jar.set("pgt_BBBBBB", B);
    answers({ planId: PLAN, joinApproved: true, state: "in" });
    await POST(req({ linkCode: "BBBBBB", guestPlace: "mine", answer: "keep" }));
    expect(sent().body).toEqual({ linkCode: "BBBBBB", guestPlace: "mine", answer: "keep" });
    api.mockClear();
    await POST(req({ linkCode: "BBBBBB", guestPlace: true, answer: "yes" }));
    expect(sent().body).toEqual({ linkCode: "BBBBBB" });
  });
  it("passes a refusal on and keeps the guest", async () => {
    h.jar.set("pgt_AAAAAA", A);
    answers({ error: { code: "forbidden", message: "Ask them." } }, 403);
    expect((await POST(req({ keycode: "ABCDEF" }))).status).toBe(403);
    expect(h.jar.has("pgt_AAAAAA")).toBe(true);
  });
  it("refuses no sign-in, another site, and a body that names no plan or two, without calling the API", async () => {
    expect((await POST(req({ keycode: "ABCDEF" }, {}))).status).toBe(401);
    expect((await POST(req({ keycode: "ABCDEF" }, { authorization: "Bearer t", "sec-fetch-site": "cross-site" }))).status).toBe(403);
    expect((await POST(req({}))).status).toBe(400);
    expect((await POST(req({ keycode: "ABCDEF", linkCode: "BBBBBB" }))).status).toBe(400);
    expect(api).not.toHaveBeenCalled();
  });
});

describe("a signed-in person's tap", () => {
  const joined = { planId: PLAN, joinApproved: true, state: "in" as const };
  const deps = (r: object = joined, over: Partial<SelfDeps> = {}) => {
    const call = vi.fn(async () => ({}));
    const join = vi.fn(async () => r);
    return { call, join, d: { join, api: { call }, currentRev: async () => 3, words: () => "Why.", ...over } as unknown as SelfDeps };
  };
  it("I'm coming: joins, and nothing more is needed", async () => {
    const { d, call, join } = deps();
    expect(await answerAsSelf(d, "BBBBBB", { kind: "answer", state: "in" })).toEqual({ kind: "joined", planId: PLAN, note: null });
    expect(join).toHaveBeenCalledWith({ linkCode: "BBBBBB" });
    expect(call).not.toHaveBeenCalled();
  });
  it("a pick and a no are saved as theirs", async () => {
    const { d, call } = deps();
    await answerAsSelf(d, "BBBBBB", { kind: "vote", pitchId: "p1", value: "in" });
    await answerAsSelf(d, "BBBBBB", { kind: "answer", state: "out" });
    expect(call.mock.calls).toEqual([
      ["castVote", { params: { planId: PLAN, pitchId: "p1" }, body: { value: "in", via: "list" } }],
      ["setMyState", { params: { planId: PLAN }, body: { state: "out" } }],
    ]);
  });
  it("waiting in line stays waiting", async () => {
    const { d, call } = deps({ ...joined, state: "invited", waitingPosition: 1 });
    await answerAsSelf(d, "BBBBBB", { kind: "answer", state: "in" });
    expect(call).not.toHaveBeenCalled();
  });
  it("a question that has changed is not answered, and nobody is joined", async () => {
    const { d, join } = deps();
    expect(await answerAsSelf(d, "BBBBBB", { kind: "answer", state: "in" }, 2)).toEqual({ kind: "changed" });
    expect(join).not.toHaveBeenCalled();
  });
  it("asks before leaving a first plan, and says when the organiser must let them in", async () => {
    expect(await answerAsSelf(deps({ ...joined, joinApproved: false, leaveFirstQuestion: { firstOrganiserFirstName: "Nia" } }).d, "BBBBBB", { kind: "answer", state: "in" })).toEqual({ kind: "leave", organiser: "Nia" });
    expect(await answerAsSelf(deps({ ...joined, joinApproved: false }).d, "BBBBBB", { kind: "answer", state: "in" })).toEqual({ kind: "asked", voted: false });
    expect(await answerAsSelf(deps({ ...joined, joinApproved: false }).d, "BBBBBB", { kind: "vote", pitchId: "p1", value: "in" })).toEqual({ kind: "asked", voted: true });
  });
  it("whose place it is comes first, and nothing is saved before the answer", async () => {
    const { d, call } = deps({ ...joined, joinApproved: true, guestPlaceQuestion: { firstName: "Amani" } });
    expect(await answerAsSelf(d, "BBBBBB", { kind: "answer", state: "out" })).toEqual({ kind: "whose", name: "Amani", added: false });
    expect(call).not.toHaveBeenCalled();
  });
  it("a name the organiser added: they hear that it stays, and never that it moved", async () => {
    const addedName = { firstName: "Baraka" };
    const ask = deps({ ...joined, guestPlaceQuestion: { firstName: "Baraka", addedByOrganiser: true } });
    expect(await answerAsSelf(ask.d, "BBBBBB", { kind: "answer", state: "in" })).toEqual({ kind: "whose", name: "Baraka", added: true });
    expect(await answerAsSelf(deps({ ...joined, addedName }).d, "BBBBBB", { kind: "claim" })).toEqual({ kind: "joined", planId: PLAN, note: addedNameStays("Baraka") });
    const off = deps({ ...joined, joinApproved: false, state: "out", notOnPlan: "no_guest_place", addedName });
    expect(await answerAsSelf(off.d, "BBBBBB", { kind: "claim" })).toEqual({ kind: "not_on", why: "no_guest_place", note: addedNameStays("Baraka") });
  });
  it.each(["maybe", "pass"] as const)("%s, and the name they said is theirs is the organiser's: they join as anyone new does, and the vote is saved", async (value) => {
    const { d, call, join } = deps({ ...joined, addedName: { firstName: "Baraka" } });
    expect(await answerAsSelf(d, "BBBBBB", { kind: "vote", pitchId: "p1", value }, undefined, { guestPlace: "mine", added: true })).toEqual({ kind: "joined", planId: PLAN, note: null });
    expect(join).toHaveBeenCalledWith({ linkCode: "BBBBBB", guestPlace: "mine" });
    expect(call.mock.calls).toEqual([["castVote", { params: { planId: PLAN, pitchId: "p1" }, body: { value, via: "list" } }]]);
  });
  it("a No on a plan they are not on is not a request", async () => {
    const { d, call, join } = deps({ ...joined, joinApproved: false, state: "out", notOnPlan: "nothing_to_cancel" });
    expect(await answerAsSelf(d, "BBBBBB", { kind: "answer", state: "out" })).toEqual({ kind: "not_on", why: "nothing_to_cancel" });
    expect(join).toHaveBeenCalledWith({ linkCode: "BBBBBB", answer: "out" });
    expect(call).not.toHaveBeenCalled();
  });
  it("someone who said they can't come is not brought back by Pass or Maybe, only by In", async () => {
    for (const value of ["pass", "maybe"] as const) {
      const { d, call, join } = deps({ ...joined, state: "out" });
      expect(await answerAsSelf(d, "BBBBBB", { kind: "vote", pitchId: "p1", value }, undefined, { guestPlace: "mine" })).toEqual({ kind: "joined", planId: PLAN, note: SAID_OUT_NOTE });
      expect(join).toHaveBeenCalledWith({ linkCode: "BBBBBB", guestPlace: "mine", answer: "keep" });
      expect(call).not.toHaveBeenCalled();
    }
    const { d, call } = deps({ ...joined, state: "out" });
    await answerAsSelf(d, "BBBBBB", { kind: "vote", pitchId: "p1", value: "in" });
    expect((call.mock.calls as unknown[][]).map((c) => c[0])).toEqual(["setMyState", "castVote"]);
  });
  it("says so when the vote did not save, or food needs did not move", async () => {
    const { d } = deps({ ...joined, guestPlace: { sentAt: 0, foodNeedsMoved: false } }, { api: { call: async () => { throw new Error("x"); } } as unknown as SelfDeps["api"] });
    const r = await answerAsSelf(d, "BBBBBB", { kind: "vote", pitchId: "p1", value: "in" });
    expect(r).toEqual({ kind: "joined", planId: PLAN, note: `You're on the plan, but your vote didn't save. Why. ${FOOD_NEEDS_NOTE}` });
  });
});

describe("who is signed in here", () => {
  const store = (v: unknown) => vi.stubGlobal("localStorage", { getItem: (k: string) => (k === "tn.session.v1" ? JSON.stringify(v) : null) });
  const s = { refreshToken: "r", sessionEndsAt: "2099-01-01T00:00:00Z", user: { id: "u", firstName: "Asha" } };
  it("reads the account's own session, and an ended one is nobody", () => {
    store(s);
    expect(signedInAs()).toEqual({ firstName: "Asha" });
    store({ ...s, sessionEndsAt: "2020-01-01T00:00:00Z" });
    expect(signedInAs()).toBeNull();
    store(null);
    expect(signedInAs()).toBeNull();
  });
  it("looks where the account's code keeps it", () => {
    expect(readFileSync(new URL("../../../src/consumer/session/SessionProvider.tsx", import.meta.url), "utf8")).toContain('const KEY = "tn.session.v1"');
  });
});
