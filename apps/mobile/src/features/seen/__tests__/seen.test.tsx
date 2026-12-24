/**
 * Seen, Find friends and invite links on a fake API (react-native-web in jsdom): each screen's
 * loading, empty, error and filled states, what each sends, and that no contacts are ever asked for.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as Contacts from "expo-contacts";
import { Share } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { seenRoutes } from "../../../../../api/src/modules/seen/contract";
import { router } from "@/src/shell/__tests__/setup";
import { sessionClient } from "@/src/shell/api";
import { b17Harness } from "../../me/__tests__/harness";
import { FRIEND, take, TAKE } from "../../me/__tests__/b17Fake";
import { INVITE_TOKEN, inviteUrl, seenPaths, tokenFrom } from "../client";
import { SeenFeedScreen } from "../Feed";
import { FindFriendsScreen, sharedLine } from "../FindFriends";
import { InviteScreen } from "../Invite";

vi.mock("expo-audio", () => ({
  RecordingPresets: { HIGH_QUALITY: {} },
  requestRecordingPermissionsAsync: vi.fn(async () => ({ granted: true })),
  setAudioModeAsync: vi.fn(async () => undefined),
  useAudioRecorder: () => ({ prepareToRecordAsync: async () => undefined, record: () => undefined, stop: async () => undefined, uri: "file:///voice.m4a" }),
}));
vi.mock("expo-image-picker", () => ({ launchImageLibraryAsync: vi.fn(async () => ({ canceled: true, assets: [] })) }));
vi.mock("expo-image-manipulator", () => ({ ImageManipulator: {}, SaveFormat: { JPEG: "jpeg" } }));
vi.mock("expo-file-system/legacy", () => ({ cacheDirectory: "file:///cache/", deleteAsync: vi.fn(async () => undefined) }));
vi.mock("expo-linking", () => ({ openURL: vi.fn(async () => true) }));

vi.setConfig({ testTimeout: 20_000 });

const TOKEN = `${"a".repeat(27)}.${"b".repeat(22)}`;
const OTHER = "6a1d4c1e-0b5f-4a43-9d38-3f1f4e5a7c21";
const VISIT = "1b2c3d4e-5f60-4a71-8b92-a3b4c5d6e7f8";
const PLACE = "2b2c3d4e-5f60-4a71-8b92-a3b4c5d6e7f8";
const iso = (minsAgo: number) => new Date(Date.now() - minsAgo * 60_000).toISOString();

type Answer = { status: number; body: unknown } | "hang";
type Routes = Record<string, (body: unknown) => Answer>;

type Harness = Awaited<ReturnType<typeof b17Harness>>;

/**
 * Puts these answers in front of B17's fake, keyed "METHOD /path", for both the shell's client and
 * the callers that use the global fetch (B17's and Seen's); records every call. Call before render.
 */
function serve(h: Harness, routes: Routes) {
  const calls: string[] = [];
  const next = globalThis.fetch;
  const mine = (async (url: string, init?: RequestInit) => {
    const u = new URL(url, "http://api.test");
    const key = `${init?.method ?? "GET"} ${u.pathname.replace(/^\/api/, "")}`;
    calls.push(key + u.search);
    const h = routes[key];
    if (!h) return next(url, init);
    const a = h(init?.body ? JSON.parse(String(init.body)) : undefined);
    if (a === "hang") return new Promise(() => undefined);
    return new Response(JSON.stringify(a.body), { status: a.status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  vi.stubGlobal("fetch", mine);
  h.deps.api = sessionClient(h.deps.session, { deviceId: h.deps.deviceId, fetch: mine, baseUrl: "http://api.test", validate: false });
  return calls;
}

const ok = (body: unknown): Answer => ({ status: 200, body });
const fail = (status: number, code: string, message: string): Answer => ({ status, body: { error: { code, message } } });

const visitItem = { kind: "visit", id: VISIT, at: iso(30), who: { id: OTHER, handle: "zawadi", firstName: "Zawadi", photoPath: null },
  target: { kind: "place", placeId: PLACE }, name: "Kilele Grill", category: "food", meta: "Grill · Westlands", withCount: 2, visitDate: "2026-12-01", why: "In your crew Friday lot" };

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Seen feed", () => {
  it("shows a Take and a shared visit, with why a crew-mate is there and how many went", async () => {
    const h = await b17Harness();
    serve(h, { "GET /me/seen": () => ok({ items: [{ kind: "take", id: TAKE, at: iso(60), take: take({ id: TAKE, author: { id: FRIEND, handle: "wanjiru.ke", firstName: "Wanjiru", photoPath: null } }), name: "Saffron Yard", category: "food", why: null }, visitItem], coldStart: false, nextPage: null }) });
    render(h.wrap(<SeenFeedScreen />));
    expect(await screen.findByText(/Saffron Yard · /)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Zawadi went to Kilele Grill with 2 others" })).toBeTruthy();
    expect(screen.getByText(/Grill · Westlands · In your crew Friday lot/)).toBeTruthy();
  });

  it("loading: shows a spinner until the feed answers", async () => {
    const h = await b17Harness();
    serve(h, { "GET /me/seen": () => "hang" });
    render(h.wrap(<SeenFeedScreen />));
    expect((await screen.findAllByRole("progressbar")).length).toBeGreaterThan(0);
  });

  it("cold start: no strangers, an offer to find friends instead", async () => {
    const h = await b17Harness();
    serve(h, { "GET /me/seen": () => ok({ items: [], coldStart: true, nextPage: null }) });
    render(h.wrap(<SeenFeedScreen />));
    expect(await screen.findByText("Seen starts with your people.")).toBeTruthy();
    expect(screen.getByText(/never reads your contacts/)).toBeTruthy();
    expect(screen.queryByText(/people with your taste/)).toBeNull();
    fireEvent.click(screen.getByText("Find friends"));
    expect(router.push).toHaveBeenCalledWith("/seen?view=find");
  });

  it("the header promises Takes, not where friends have been", async () => {
    const h = await b17Harness();
    render(h.wrap(<SeenFeedScreen />));
    expect(await screen.findByText("Takes from your people")).toBeTruthy();
    expect(screen.queryByText("Where your people have been")).toBeNull();
  });

  it("empty: following people who posted nothing yet says so", async () => {
    const h = await b17Harness();
    serve(h, { "GET /me/seen": () => ok({ items: [], coldStart: false, nextPage: null }) });
    render(h.wrap(<SeenFeedScreen />));
    expect(await screen.findByText("Nothing new from your people yet.")).toBeTruthy();
  });

  it("error: shows the API's sentence and tries again", async () => {
    const h = await b17Harness();
    let n = 0;
    serve(h, { "GET /me/seen": () => (n++ === 0 ? fail(503, "unavailable", "Busy.") : ok({ items: [visitItem], coldStart: false, nextPage: null })) });
    render(h.wrap(<SeenFeedScreen />));
    expect(await screen.findByText("That didn't work on our side. Try again in a moment.")).toBeTruthy();
    fireEvent.click(screen.getByText("Try again"));
    expect(await screen.findByRole("link", { name: "Zawadi went to Kilele Grill with 2 others" })).toBeTruthy();
  });

  it("the header opens Find friends", async () => {
    const h = await b17Harness();
    serve(h, { "GET /me/seen": () => ok({ items: [], coldStart: false, nextPage: null }) });
    render(h.wrap(<SeenFeedScreen />));
    fireEvent.click(await screen.findByLabelText("Find friends"));
    expect(router.push).toHaveBeenCalledWith("/seen?view=find");
  });
});

describe("Find friends", () => {
  const person = { userId: OTHER, handle: "zawadi", firstName: "Zawadi", photoPath: null, sharedCrews: 2, sharedPlans: 1, following: false };

  it("lists people from your crews and plans, and Follow follows them", async () => {
    const h = await b17Harness();
    const calls = serve(h, {
      "GET /me/planned-with": () => ok({ people: [person, { ...person, userId: FRIEND, firstName: "Wanjiru", sharedCrews: 1, sharedPlans: 0, following: true }] }),
      [`POST /users/${OTHER}/follow`]: () => ok({ following: true }),
    });
    render(h.wrap(<FindFriendsScreen />));
    expect(await screen.findByText("In 2 crews · 1 plan with you")).toBeTruthy();
    expect(screen.getByText("In 1 crew with you")).toBeTruthy();
    fireEvent.click(screen.getByTestId(`follow-${OTHER}`));
    await waitFor(() => expect(screen.queryByTestId(`follow-${OTHER}`)).toBeNull());
    expect(screen.getAllByText("Following")).toHaveLength(2);
    expect(calls).toContain(`POST /users/${OTHER}/follow`);
    expect(await h.events()).toContainEqual(["follow", { target: "user" }]);
  });

  it("empty: no crew-mates yet offers to start a plan", async () => {
    const h = await b17Harness();
    serve(h, { "GET /me/planned-with": () => ok({ people: [] }) });
    render(h.wrap(<FindFriendsScreen />));
    expect(await screen.findByText("No crew-mates yet.")).toBeTruthy();
  });

  it("loading and error: a spinner, then the sentence and Try again", async () => {
    const h = await b17Harness();
    let n = 0;
    serve(h, { "GET /me/planned-with": () => (n++ === 0 ? fail(503, "unavailable", "Busy.") : ok({ people: [person] })) });
    render(h.wrap(<FindFriendsScreen />));
    expect(screen.getAllByRole("progressbar").length).toBeGreaterThan(0);
    expect(await screen.findByText("That didn't work on our side. Try again in a moment.")).toBeTruthy();
    fireEvent.click(screen.getByText("Try again"));
    expect(await screen.findByText("In 2 crews · 1 plan with you")).toBeTruthy();
  });

  it("gets an invite link and shares it; the phone's contacts are never asked for", async () => {
    const h = await b17Harness();
    const share = vi.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" } as never);
    const calls = serve(h, {
      "GET /me/planned-with": () => ok({ people: [] }),
      "POST /me/seen/invite-link": () => ({ status: 201, body: { token: TOKEN, path: `/seen/invite/${TOKEN}`, expiresAt: iso(-60 * 24 * 30) } }),
    });
    render(h.wrap(<FindFriendsScreen />));
    fireEvent.click(await screen.findByTestId("get-invite"));
    expect((await screen.findByTestId("invite-url")).textContent).toBe(`/seen/invite/${TOKEN}`);
    fireEvent.click(screen.getByTestId("share-invite"));
    await waitFor(() => expect(share).toHaveBeenCalledWith({ message: expect.stringContaining(`/seen/invite/${TOKEN}`) }));
    expect(calls).toContain("POST /me/seen/invite-link");
    expect(Contacts.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(calls.some((c) => /contact/i.test(c))).toBe(false);
  });

  it("an invite link failure shows the sentence", async () => {
    const h = await b17Harness();
    serve(h, { "GET /me/planned-with": () => ok({ people: [] }), "POST /me/seen/invite-link": () => fail(429, "rate_limited", "Slow down.") });
    render(h.wrap(<FindFriendsScreen />));
    fireEvent.click(await screen.findByTestId("get-invite"));
    expect(await screen.findByText(/Too many tries\./)).toBeTruthy();
  });

  it("signed out: asks to sign in and loads nothing", async () => {
    const h = await b17Harness({ signedIn: false });
    const calls = serve(h, {});
    render(h.wrap(<FindFriendsScreen />));
    expect(screen.getByText("Find your people.")).toBeTruthy();
    expect(calls.filter((c) => c.includes("planned-with"))).toEqual([]);
  });
});

describe("Opening an invite link", () => {
  const preview = (over: Record<string, unknown> = {}) => ok({ inviter: { id: OTHER, handle: "zawadi", firstName: "Zawadi", photoPath: null }, expiresAt: iso(-60), following: false, mine: false, ...over });

  it("shows who sent it; Follow accepts it and then offers Seen", async () => {
    const h = await b17Harness();
    const calls = serve(h, { [`GET /seen/invites/${TOKEN}`]: () => preview(), [`POST /seen/invites/${TOKEN}/accept`]: () => ok({ following: true, user: { id: OTHER, handle: "zawadi", firstName: "Zawadi", photoPath: null } }) });
    render(h.wrap(<InviteScreen token={TOKEN} />));
    expect(await screen.findByText("Zawadi invited you to Plansy")).toBeTruthy();
    // Takes are what a follow shows; friends' nights out are not shared yet.
    expect(screen.getByText("Follow Zawadi to see their Takes in Seen.")).toBeTruthy();
    fireEvent.click(screen.getByTestId("invite-follow"));
    expect(await screen.findByTestId("invite-following")).toBeTruthy();
    expect(calls).toContain(`POST /seen/invites/${TOKEN}/accept`);
    fireEvent.click(screen.getByTestId("open-seen"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/seen"));
  });

  it("takes a pasted full link too", async () => {
    const h = await b17Harness();
    serve(h, { [`GET /seen/invites/${TOKEN}`]: () => preview({ following: true }) });
    render(h.wrap(<InviteScreen token={`https://plansy.example/seen/invite/${TOKEN}`} />));
    expect(await screen.findByTestId("invite-following")).toBeTruthy();
  });

  it("your own link says so and offers no Follow", async () => {
    const h = await b17Harness();
    serve(h, { [`GET /seen/invites/${TOKEN}`]: () => preview({ mine: true }) });
    render(h.wrap(<InviteScreen token={TOKEN} />));
    expect(await screen.findByText("This is your invite link")).toBeTruthy();
    expect(screen.queryByTestId("invite-follow")).toBeNull();
  });

  it("an ended link shows the API's sentence", async () => {
    const h = await b17Harness();
    serve(h, { [`GET /seen/invites/${TOKEN}`]: () => fail(404, "not_found", "This invite link has ended. Ask for a new one.") });
    render(h.wrap(<InviteScreen token={TOKEN} />));
    expect(await screen.findByText("This invite link has ended. Ask for a new one.")).toBeTruthy();
  });

  it("a cut-off link asks for it again and calls nothing", async () => {
    const h = await b17Harness();
    const calls = serve(h, {});
    render(h.wrap(<InviteScreen token="abc" />));
    expect(screen.getByText("That link isn't complete.")).toBeTruthy();
    expect(calls).toEqual([]);
  });

  it("loading, then signed out: Sign in to follow", async () => {
    const h = await b17Harness({ signedIn: false });
    let answer: (a: Answer) => void = () => undefined;
    const wait = new Promise<Answer>((r) => (answer = r));
    vi.stubGlobal("fetch", (async () => {
      const a = (await wait) as { status: number; body: unknown };
      return new Response(JSON.stringify(a.body), { status: a.status, headers: { "content-type": "application/json" } });
    }) as typeof fetch);
    render(h.wrap(<InviteScreen token={TOKEN} />));
    expect(screen.getAllByRole("progressbar").length).toBeGreaterThan(0);
    answer(preview({ following: null }));
    fireEvent.click(await screen.findByTestId("invite-sign-in"));
    expect(router.push).toHaveBeenCalledWith("/welcome");
  });
});

describe("the client matches the API's contract", () => {
  it("same methods and paths as seenRoutes, same token shape", () => {
    for (const [name, p] of Object.entries(seenPaths)) {
      const def = seenRoutes[name as keyof typeof seenRoutes];
      expect({ method: def.method, path: def.path }).toEqual(p);
    }
    expect(INVITE_TOKEN.test(TOKEN)).toBe(true);
    expect(tokenFrom(` https://x.example/seen/invite/${TOKEN}?utm=1 `)).toBe(TOKEN);
    expect(tokenFrom("nope")).toBeNull();
    expect(inviteUrl({ token: TOKEN, path: `/seen/invite/${TOKEN}`, expiresAt: iso(0) }, "https://plansy.example/")).toBe(`https://plansy.example/seen/invite/${TOKEN}`);
    expect(sharedLine({ sharedCrews: 0, sharedPlans: 3 })).toBe("In 3 plans with you");
  });
});
