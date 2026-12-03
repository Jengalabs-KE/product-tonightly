// The Seen web pages: the caller, the wording helpers and each page's states (node, no DOM).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { ApiCallError } from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import { seenRoutes } from "../../../../../api/src/modules/seen/seen-contract";
import { INVITE_TOKEN, makeSeenApi, mergePage, nameOf, SEEN_PATHS, sharedLine, targetHref, tokenFrom, visitLine, type InvitePreview, type SeenFeed, type SeenItem } from "./seen-api";
import { feedState, inviteState, listState } from "./states";

const TOKEN = `${"a".repeat(27)}.${"b".repeat(22)}`;
const UID = "6a1d4c1e-0b5f-4a43-9d38-3f1f4e5a7c21";
const visit: Extract<SeenItem, { kind: "visit" }> = {
  kind: "visit", id: "1b2c3d4e-5f60-4a71-8b92-a3b4c5d6e7f8", at: "2026-12-01T19:00:00.000Z", who: { id: UID, handle: "zawadi", firstName: "Zawadi", photoPath: null },
  target: { kind: "place", placeId: "2b2c3d4e-5f60-4a71-8b92-a3b4c5d6e7f8" }, name: "Kilele Grill", category: "food", meta: "Grill · Westlands", withCount: 2, visitDate: "2026-12-01", why: null,
};
const feed = (over: Partial<SeenFeed> = {}): SeenFeed => ({ items: [visit], coldStart: false, nextPage: null, ...over });
const preview = (over: Partial<InvitePreview> = {}): InvitePreview => ({ inviter: { id: UID, handle: "zawadi", firstName: "Zawadi", photoPath: null }, expiresAt: "2027-01-01T00:00:00.000Z", following: false, mine: false, ...over });

function fakeFetch(answer: { status: number; body: unknown } | Error) {
  const sent: { url: string; method: string; headers: Record<string, string> }[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    sent.push({ url, method: init?.method ?? "GET", headers: (init?.headers ?? {}) as Record<string, string> });
    if (answer instanceof Error) throw answer;
    return new Response(JSON.stringify(answer.body), { status: answer.status });
  }) as typeof fetch;
  return { f, sent };
}

describe("the Seen caller", () => {
  it("uses the API contract's methods and paths, and its token shape", () => {
    for (const [name, p] of Object.entries(SEEN_PATHS)) {
      const def = seenRoutes[name as keyof typeof seenRoutes];
      expect({ method: def.method, path: def.path }).toEqual(p);
    }
    expect(INVITE_TOKEN.source).toBe(/^[A-Za-z0-9_-]{27}\.[A-Za-z0-9_-]{22}$/.source);
  });

  it("sends the token and device, asks for the page, and reads the answer", async () => {
    const { f, sent } = fakeFetch({ status: 200, body: feed() });
    const api = makeSeenApi({ baseUrl: "http://api.test/", getToken: async () => "tok", deviceId: "web-1", fetch: f });
    expect(await api.feed(2)).toEqual(feed());
    expect(sent[0]).toMatchObject({ url: "http://api.test/me/seen?page=2", method: "GET", headers: { authorization: "Bearer tok", "x-device-id": "web-1" } });
    await api.feed(0);
    expect(sent[1]!.url).toBe("http://api.test/me/seen");
  });

  it("invite routes put the token in the path; signed out sends no token", async () => {
    const { f, sent } = fakeFetch({ status: 200, body: preview() });
    const api = makeSeenApi({ baseUrl: "http://api.test", getToken: async () => null, fetch: f });
    await api.getInvite(TOKEN);
    await api.acceptInvite(TOKEN);
    await api.createInviteLink();
    expect(sent.map((s) => `${s.method} ${s.url}`)).toEqual([`GET http://api.test/seen/invites/${TOKEN}`, `POST http://api.test/seen/invites/${TOKEN}/accept`, "POST http://api.test/me/seen/invite-link"]);
    expect(sent[0]!.headers.authorization).toBeUndefined();
  });

  it("turns the API's error into its sentence, and a dropped connection into a network error", async () => {
    const bad = makeSeenApi({ baseUrl: "http://api.test", getToken: async () => "t", fetch: fakeFetch({ status: 404, body: { error: { code: "not_found", message: "This invite link has ended. Ask for a new one." } } }).f });
    await expect(bad.getInvite(TOKEN)).rejects.toMatchObject({ status: 404, code: "not_found", message: "This invite link has ended. Ask for a new one." });
    const down = makeSeenApi({ baseUrl: "http://api.test", getToken: async () => "t", fetch: fakeFetch(new Error("offline")).f });
    const e = await down.feed(0).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ApiCallError);
    expect((e as ApiCallError).code).toBe("network");
  });
});

describe("wording", () => {
  it("names people and visits, never who else went", () => {
    expect(visitLine(visit)).toBe("Zawadi went to Kilele Grill with 2 others");
    expect(visitLine({ ...visit, withCount: 1 })).toBe("Zawadi went to Kilele Grill with 1 other");
    expect(visitLine({ ...visit, withCount: 0, who: { ...visit.who, firstName: null } })).toBe("@zawadi went to Kilele Grill");
    expect(nameOf(null)).toBe("Someone");
    expect(sharedLine({ sharedCrews: 2, sharedPlans: 1 })).toBe("In 2 crews · 1 plan with you");
    expect(sharedLine({ sharedCrews: 0, sharedPlans: 0 })).toBe("");
    expect(targetHref({ kind: "event", eventId: "e1" })).toBe("/events/e1");
    expect(targetHref(visit.target)).toBe(`/places/${visit.target.kind === "place" ? visit.target.placeId : ""}`);
  });

  it("merges pages without repeats", () => {
    const a = feed({ nextPage: 1 });
    const other = { ...visit, id: "3b2c3d4e-5f60-4a71-8b92-a3b4c5d6e7f8" };
    expect(mergePage(a, feed({ items: [visit, other] })).items.map((i) => i.id)).toEqual([visit.id, other.id]);
    expect(mergePage(null, a)).toBe(a);
  });

  it("finds the token in a full link, a path, or alone", () => {
    expect(tokenFrom(`https://plansy.example/seen/invite/${TOKEN}?x=1`)).toBe(TOKEN);
    expect(tokenFrom(TOKEN)).toBe(TOKEN);
    expect(tokenFrom("abc")).toBeNull();
    expect(tokenFrom("%E0%A4%A")).toBeNull();
  });
});

describe("page states", () => {
  it("Seen: loading, error, cold start, empty, items with more", () => {
    expect(feedState(null, null)).toEqual({ kind: "loading" });
    expect(feedState(null, "Busy.")).toEqual({ kind: "error", message: "Busy." });
    expect(feedState(feed({ items: [], coldStart: true }), null)).toEqual({ kind: "cold" });
    expect(feedState(feed({ items: [] }), null)).toEqual({ kind: "empty" });
    expect(feedState(feed({ nextPage: 1 }), null)).toMatchObject({ kind: "items", more: true });
    expect(feedState(feed(), "Show more failed")).toMatchObject({ kind: "items", more: false });
  });

  it("Find friends: loading, error, empty, list", () => {
    expect(listState(null, null)).toEqual({ kind: "loading" });
    expect(listState(null, "Busy.")).toEqual({ kind: "error", message: "Busy." });
    expect(listState([], null)).toEqual({ kind: "empty" });
    expect(listState([1], null)).toEqual({ kind: "list", items: [1] });
  });

  it("Invite: bad link, loading, error, mine, following, sign in, get the app, follow", () => {
    const member = { status: "signed-in", member: true } as const;
    expect(inviteState(null, null, null, member)).toEqual({ kind: "bad-link" });
    expect(inviteState(TOKEN, null, null, member)).toEqual({ kind: "loading" });
    expect(inviteState(TOKEN, null, "Ended.", member)).toEqual({ kind: "error", message: "Ended." });
    expect(inviteState(TOKEN, preview({ mine: true }), null, member).kind).toBe("mine");
    expect(inviteState(TOKEN, preview({ following: true }), null, member).kind).toBe("following");
    expect(inviteState(TOKEN, preview({ following: null }), null, { status: "signed-out" }).kind).toBe("sign-in");
    expect(inviteState(TOKEN, preview(), null, { status: "signed-in", member: false }).kind).toBe("get-app");
    expect(inviteState(TOKEN, preview(), null, member).kind).toBe("can-follow");
  });
});

describe("no contacts", () => {
  it("nothing in the web's Seen pages reads contacts (grep)", () => {
    const dir = join(__dirname, "..");
    const files = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]));
    const code = files(dir).filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith("seen.test.ts"));
    expect(code.length).toBeGreaterThan(4);
    for (const f of code) expect(/navigator\.contacts|ContactsManager|contact_matches|expo-contacts|getContactsAsync/.test(readFileSync(f, "utf8")), f).toBe(false);
  });
});
