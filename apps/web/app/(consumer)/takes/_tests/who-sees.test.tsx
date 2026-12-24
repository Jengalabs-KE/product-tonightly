// @vitest-environment jsdom
// Who sees a Take. A Take for friends opens for its writer and friends, with its photo, and for nobody else; and the
// page to write one says who will see it before and after posting. The API is a stub; all data is made up.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const TAKE_ID = "11111111-1111-4111-8111-111111111111";
const PLACE = "22222222-2222-4222-8222-222222222222";
const PHOTO = "44444444-4444-4444-8444-000000000001";
const SIGNED = "https://storage.test/object/sign/takes/a.jpg?token=r";

type Session = { status: "signed-in"; me: { id: string; kind: string; firstName: string } } | { status: "signed-out" | "loading"; me: null };
const s = vi.hoisted(() => ({
  state: null as unknown,
  token: "tok-friend" as string | null,
  refused: [] as string[],
  profile: null as unknown,
}));
const api = { call: async (name: string) => { if (name === "getMyProfile" && s.profile) return s.profile; if (name === "getMe") return {}; throw new Error("unavailable"); } };
const getToken = async (refused?: string) => { if (refused) { s.refused.push(refused); s.token = "tok-new"; } return s.token; };
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => ({ state: s.state, api, getToken }), deviceId: () => "web-test", errorText: () => "error" }));
const router = { push: vi.fn(), replace: vi.fn(), back: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, useSearchParams: () => new URLSearchParams(`placeId=${PLACE}`), usePathname: () => `/takes/${TAKE_ID}`, useParams: () => ({ takeId: TAKE_ID }) }));

const { default: TakeNotFound } = await import("../[takeId]/not-found");
const { Composer } = await import("../_components/Composer");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const take = (o: object = {}) => ({
  id: TAKE_ID, target: { kind: "place", placeId: PLACE }, author: { id: "a1", handle: null, firstName: "Testfriend", photoPath: null }, formerUser: false, mine: false,
  overall: 4, criteria: {}, text: "Words for friends.", tags: [], customTags: [], photos: [{ id: PHOTO, path: "a1/a.jpg", url: SIGNED, dishTag: null }],
  verification: { level: "v0", badge: null }, status: "live", reactions: { counts: {}, mine: [] }, reply: null, createdAt: "2026-12-14T18:00:00Z", editedAt: null, ...o,
});
const signedIn: Session = { status: "signed-in", me: { id: "u-friend", kind: "member", firstName: "Kip" } };

let calls: { url: string; auth: string | null; method: string }[] = [];
let answer: (url: string, auth: string | null, method: string) => Response;
let root: Root | null = null;
const settle = () => act(async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); });
async function open(page: ReactElement) {
  root ??= createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root!.render(page));
  await settle();
}
const words = () => document.body.textContent ?? "";

beforeEach(() => {
  calls = [];
  s.state = signedIn;
  s.token = "tok-friend";
  s.refused = [];
  s.profile = null;
  localStorage.setItem("tn.session.v1", JSON.stringify({ accessToken: "tok-friend" }));
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const auth = new Headers(init?.headers).get("authorization");
    calls.push({ url: String(url), auth, method: init?.method ?? "GET" });
    return answer(String(url), auth, init?.method ?? "GET");
  });
  URL.createObjectURL = () => "blob:made-up";
  URL.revokeObjectURL = () => undefined;
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("a Take the public page can't show", () => {
  const forFriends = (url: string, auth: string | null) =>
    auth === null ? json(404, {}) : url.includes("/photos/") ? new Response(new Uint8Array(4), { headers: { "content-type": "image/jpeg" } }) : json(200, { take: take() });

  it("opens for a friend, with its photo, both asked for as that person", async () => {
    answer = forFriends;
    await open(<TakeNotFound />);
    expect(words()).toContain("Words for friends.");
    expect(document.querySelector('[data-testid="take-photos"] img')?.getAttribute("src")).toBe("blob:made-up");
    // The place's name is public and read without the sign-in; the Take and its photo are asked for as the person.
    const mine = calls.filter((c) => !/\/places\//.test(c.url));
    expect(mine.map((c) => c.auth)).toEqual(["Bearer tok-friend", "Bearer tok-friend"]);
    expect(mine[1]!.url).toBe(`/takes/${TAKE_ID}/photos/${PHOTO}`);
  });

  it("opens for its writer, and says when it is held", async () => {
    answer = (url, auth) => (url.includes("/photos/") ? forFriends(url, auth) : json(200, { take: take({ mine: true, status: "hidden_pending" }) }));
    await open(<TakeNotFound />);
    expect(words()).toContain("Words for friends.");
    expect(words()).toContain("Only you see this while we check it");
  });

  it("stays not found for a member who may not see it, in the same words as a Take that never was", async () => {
    answer = () => json(404, {});
    await open(<TakeNotFound />);
    expect(words()).toContain("We can't find that page");
    expect(words()).not.toContain("Words for friends.");
  });

  it("signed out: not found, with a way to sign in, and nothing asked for", async () => {
    s.state = { status: "signed-out", me: null } satisfies Session;
    answer = forFriends;
    await open(<TakeNotFound />);
    expect(words()).toContain("We can't find that page");
    expect(document.querySelector(`a[href="/sign-in?next=${encodeURIComponent(`/takes/${TAKE_ID}`)}"]`)).toBeTruthy();
    expect(calls).toEqual([]);
  });

  it("goes from the page when the person signs out", async () => {
    answer = forFriends;
    await open(<TakeNotFound />);
    s.state = { status: "signed-out", me: null } satisfies Session;
    await open(<TakeNotFound key="same" />);
    expect(words()).not.toContain("Words for friends.");
    expect(document.querySelector("img[src^=blob]")).toBeNull();
  });

  it("renews a refused sign-in once, and says so when the API is down", async () => {
    answer = (url, auth) => (auth === "Bearer tok-friend" ? json(401, {}) : forFriends(url, auth));
    await open(<TakeNotFound />);
    expect(s.refused).toEqual(["tok-friend"]);
    expect(words()).toContain("Words for friends.");
    await act(async () => root?.unmount());
    root = null;
    answer = () => json(503, {});
    await open(<TakeNotFound />);
    expect(words()).toContain("We can't load this Take right now");
  });
});

describe("the photo route", () => {
  it("asks as the person who asked, and lets nobody store the answer", async () => {
    const { GET } = await import("../[takeId]/photos/[photoId]/route");
    const ctx = { params: Promise.resolve({ takeId: TAKE_ID, photoId: PHOTO }) };
    answer = (url, auth) => (url === SIGNED ? new Response(new Uint8Array(4), { headers: { "content-type": "image/jpeg" } }) : auth === "Bearer tok-friend" ? json(200, { take: take() }) : json(404, {}));
    const ok = await GET(new Request("http://web.test", { headers: { authorization: "Bearer tok-friend" } }), ctx);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toBe("private, no-store");
    // The person's sign-in goes to our API only, never to the file store.
    expect(calls.map((c) => c.auth)).toEqual(["Bearer tok-friend", null]);
    expect((await GET(new Request("http://web.test"), ctx)).status).toBe(404);
  });
});

describe("writing a Take says who will see it", () => {
  const profile = (takes: string) => ({ privacy: { visits: "friends", takes, plans: "friends", hideFromSearch: false } });
  const click = async (sel: string) => { await act(async () => (document.querySelector(sel) as HTMLElement).click()); await settle(); };
  const postIt = async () => {
    await click('[data-testid="star-4"]');
    const post = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Post Take"))!;
    await act(async () => post.click());
    await settle();
  };
  beforeEach(() => { answer = (url, _a, method) => (method === "POST" && url.endsWith("/takes") ? json(201, { take: { id: TAKE_ID, status: "live" } }) : json(503, {})); });

  it.each([
    ["everyone", "Anyone can see this Take", "Anyone can see it"],
    ["friends", "Only friends can see this Take", "Only friends can see it"],
    ["only_me", "Only you can see this Take", "Only you can see it"],
  ])("%s: before and after posting", async (audience, before, after) => {
    s.profile = profile(audience);
    await open(<Composer />);
    expect(document.querySelector('[data-testid="take-who-sees"]')?.textContent).toContain(before);
    await postIt();
    expect(document.querySelector('[data-testid="take-posted"]')?.textContent).toContain(after);
  });

  it("when the setting can't be read, it says what holds unless they changed it", async () => {
    await open(<Composer />);
    expect(document.querySelector('[data-testid="take-who-sees"]')?.textContent).toContain("Unless you changed it, anyone can see this Take");
    await postIt();
    expect(document.querySelector('[data-testid="take-posted"]')?.textContent).toContain("Unless you changed it, anyone can see it");
  });

  it("a setting changed in another tab shows on coming back, without losing what was typed", async () => {
    s.profile = profile("everyone");
    await open(<Composer />);
    expect(document.querySelector('[data-testid="take-who-sees"] a')?.getAttribute("target")).toBe("_blank");
    s.profile = profile("only_me");
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    await settle();
    expect(document.querySelector('[data-testid="take-who-sees"]')?.textContent).toContain("Only you can see this Take");
  });

  it("a held Take is not said to be up", async () => {
    s.profile = profile("everyone");
    answer = (url, _a, method) => (method === "POST" && url.endsWith("/takes") ? json(201, { take: { id: TAKE_ID, status: "hidden_pending" } }) : json(503, {}));
    await open(<Composer />);
    await postIt();
    expect(document.querySelector('[data-testid="take-posted"]')?.textContent).toContain("Only you see it until then");
  });
});
