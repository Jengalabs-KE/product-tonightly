/**
 * What is on a page belongs to the person who opened it. Ann, then Ben, on one phone; made-up people only. Each page is
 * drawn as the app's navigators draw it, and what Ben asks for is held back, so all there is to see is what the phone kept.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.EXPO_PUBLIC_TILLY_FAST = "1";
  process.env.EXPO_PUBLIC_TILLY = "fixture";
});
vi.mock("@/src/features/ask/voice/recorder", () => ({
  useRecorder: () => ({ available: false, requestPermission: async () => false, start: async () => undefined, stop: async () => null, cancel: async () => undefined, discard: () => undefined }),
}));
vi.mock("expo-notifications", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: false })), getExpoPushTokenAsync: vi.fn(async () => { throw new Error("no project id"); }) }));
vi.mock("expo-contacts", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: false })), getContactsAsync: vi.fn(async () => ({ data: [] })), Fields: { PhoneNumbers: "phoneNumbers" } }));
vi.mock("expo-location", () => ({ getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })), requestForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })), getCurrentPositionAsync: vi.fn(), Accuracy: { Balanced: 3 } }));

import { AskScreen } from "@/src/features/ask/AskScreen";
import { SaveLinkScreen } from "@/src/features/explore/saveLink/SaveLinkScreen";
import { b17Harness } from "@/src/features/me/__tests__/harness";
import { PLACE } from "@/src/features/me/__tests__/b17Fake";
import { fakePartyApi, ME as PARTY_ME } from "@/src/features/party/__tests__/fakePartyApi";
import { PartiesScreen } from "@/src/features/party/screens/Parties";
import { PartyScreen } from "@/src/features/party/screens/Party";
import { CREW_ID, fakePlanApi, WANJIRU } from "@/src/features/plan/__tests__/fakePlanApi";
import { addDays, dayOf, isoAt } from "@/src/features/plan/logic/time";
import { NewPlanScreen } from "@/src/features/plan/screens/NewPlan";
import { PlanScreen } from "@/src/features/plan/screens/PlanHome";
import { PlansScreen } from "@/src/features/plan/screens/Plans";
import { FindFriendsScreen } from "@/src/features/seen/FindFriends";
import { Composer } from "@/src/features/takes/Composer";
import { makeClient, sessionClient } from "../api";
import { AppTheme } from "../AppTheme";
import { memoryKv } from "../kv.web";
import { makePrefs } from "../prefs";
import { SessionStore } from "../session";
import { ShellProvider, type ShellDeps } from "../Shell";
import type { fakeApi } from "./fakeApi";
import { router, searchParams } from "./setup";

vi.setConfig({ testTimeout: 30_000 });

type Drawn = (o: { route: { name: string }; children: ReactElement }) => ReactElement;
const file = join(__dirname, "../onePerson.tsx");
/** How the navigators draw a page: through the app's own page layout, or plain when there is none. */
const draw: Drawn = existsSync(file) ? ((await import(/* @vite-ignore */ file)) as { onePersonPage: Drawn }).onePersonPage : ({ children }) => children;

/** An API whose answers can be held back. Each hold covers the calls made while it is the newest. Signing in and out never waits. */
function slowly(inner: typeof globalThis.fetch) {
  let gate: Promise<void> | null = null;
  let waiting = 0;
  return {
    waiting: () => waiting,
    fetch: (async (url: string, init?: RequestInit) => {
      const mine = /\/auth\//.test(url) ? null : gate;
      if (mine) waiting++;
      const res = await inner(url, init);
      if (mine) await mine;
      return res;
    }) as typeof globalThis.fetch,
    hold() {
      let go = () => {};
      gate = new Promise<void>((r) => (go = r));
      return () => act(async () => {
        go();
        await new Promise((r) => setTimeout(r, 40));
      });
    },
  };
}

/** The app with Ann signed in, on a stand-in API. */
async function phone(auth: ReturnType<typeof fakeApi>, api: ReturnType<typeof slowly>) {
  vi.stubGlobal("fetch", api.fetch);
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test", validate: false };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  await session.startPhone(auth.phone);
  await session.verifyPhone(auth.phone, "123456");
  const analytics = createAnalytics({ platform: "ios", transport: memoryTransport(), strict: true });
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const wrap = (ui: ReactElement) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <AppTheme theme="light" fonts="system"><ShellProvider deps={deps}>{ui}</ShellProvider></AppTheme>
    </SafeAreaProvider>
  );
  return { deps, wrap, ...people(session, auth) };
}

function people(session: SessionStore, auth: Pick<ReturnType<typeof fakeApi>, "phone" | "nextPerson">) {
  const signIn = () => act(async () => {
    await session.startPhone(auth.phone);
    await session.verifyPhone(auth.phone, "123456");
  });
  return {
    signOut: () => act(async () => session.signOut()),
    annAgain: signIn,
    ben: async () => {
      auth.nextPerson();
      await signIn();
    },
  };
}

const shown = () => document.body.textContent ?? "";
const TITLE = "Ann's own evening";

/** Ann's plan. */
async function withPlan() {
  const fake = fakePlanApi();
  const api = slowly(fake.fetch);
  const p = await phone(fake.auth, api);
  const day = addDays(dayOf(new Date()), 7);
  const { plan } = await p.deps.api.call("createPlan", { body: { title: TITLE, occasion: "dinner", planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU] } });
  searchParams.planId = plan.id;
  return { ...p, api, fake };
}

/** Ann's party. */
async function withParty() {
  const fake = fakePartyApi();
  // The stand-in answers everyone as Ann. As the API does, a call with nobody signed in is refused.
  const api = slowly((async (url: string, init?: RequestInit) => {
    const signedIn = !!new Headers(init?.headers).get("authorization");
    if (!signedIn && new URL(url).pathname.startsWith("/parties")) return new Response(JSON.stringify({ error: { code: "unauthorised", message: "Sign in first." } }), { status: 401, headers: { "content-type": "application/json" } });
    return fake.fetch(url, init);
  }) as typeof globalThis.fetch);
  const p = await phone(fake.auth, api);
  const party = fake.seedOthers(TITLE);
  party.hostId = PARTY_ME;
  searchParams.planId = party.planId;
  return { ...p, api };
}

beforeEach(() => {
  vi.clearAllMocks();
  for (const k of Object.keys(searchParams)) delete searchParams[k];
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const LISTS = [
  ["the Plans tab", "plans", withPlan, () => <PlansScreen />],
  ["a plan", "plan/[planId]/index", withPlan, () => <PlanScreen />],
  ["Parties", "parties", withParty, () => <PartiesScreen />],
  ["a party", "party/[planId]", withParty, () => <PartyScreen />],
] as const;

describe.each(LISTS)("%s", (_what, name, open, ui) => {
  it("starts afresh for the next person", async () => {
    const h = await open();
    render(h.wrap(draw({ route: { name }, children: ui() })));
    await waitFor(() => expect(shown()).toContain(TITLE));
    h.api.hold();
    await h.signOut();
    expect(shown()).not.toContain(TITLE);
    await h.ben();
    expect(shown()).not.toContain(TITLE);
  });

  it("an answer for one person is not drawn for the next", async () => {
    const h = await open();
    const answer = h.api.hold();
    render(h.wrap(draw({ route: { name }, children: ui() })));
    await waitFor(() => expect(h.api.waiting()).toBeGreaterThan(0));
    await h.signOut();
    h.api.hold();
    await h.ben();
    await answer();
    expect(shown()).not.toContain(TITLE);
  });

  it("stays as it is while the same person is signed in", async () => {
    const h = await open();
    render(h.wrap(draw({ route: { name }, children: ui() })));
    await waitFor(() => expect(shown()).toContain(TITLE));
    h.api.hold();
    const state = h.deps.session.getState();
    if (state.status !== "signedIn") throw new Error("not signed in");
    await act(async () => h.deps.session.setUser({ ...state.user, firstName: "Ann" }));
    expect(shown()).toContain(TITLE);
  });
});

it("a plan read before signing out is read again after it, by the same person too", async () => {
  const h = await withPlan();
  const page = () => render(h.wrap(draw({ route: { name: "plan/[planId]/index" }, children: <PlanScreen /> })));
  page();
  await waitFor(() => expect(shown()).toContain(TITLE));
  await h.signOut();
  cleanup();
  h.api.hold();
  await h.annAgain();
  page();
  expect(shown()).not.toContain(TITLE);
});

it("a plan being made: the crews and people in it are not on the next person's page", async () => {
  const h = await withPlan();
  // Someone Ann planned with, who is in no crew of hers.
  const friend = "aaaaaaaa-bbbb-4ccc-8ddd-000000000003";
  h.fake.name(friend, "Zawadi");
  h.fake.setFollowers([friend]);
  const day = addDays(dayOf(new Date()), 8);
  await h.deps.api.call("createPlan", { body: { title: "Another evening", occasion: "dinner", planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [friend] } });
  render(h.wrap(draw({ route: { name: "plan/new" }, children: <NewPlanScreen /> })));
  fireEvent.click(await screen.findByTestId("pick-crew"));
  fireEvent.click(await screen.findByTestId(`recent-${friend}`));
  fireEvent.click(await screen.findByTestId(`pick-${CREW_ID}`));
  await waitFor(() => expect(shown()).toContain("Friday crew"));
  h.api.hold();
  await h.signOut();
  await h.ben();
  expect(shown()).not.toContain("Friday crew");
  fireEvent.click(await screen.findByTestId("pick-crew"));
  await screen.findByTestId("pick-none");
  expect(screen.queryByTestId(`pick-${CREW_ID}`)).toBeNull();
  expect(screen.queryByTestId(`recent-${friend}`)).toBeNull();
});

describe("Ask", () => {
  const WORDS = "Rooftop for 6 on Friday, halal, under 2k";
  const open = async () => {
    const h = await b17Harness();
    return { ...h, ...people(h.deps.session, h.api) };
  };

  it("starts empty for the next person, also when it was opened with a question", async () => {
    const h = await open();
    searchParams.q = WORDS;
    render(h.wrap(draw({ route: { name: "ask" }, children: <AskScreen /> })));
    await screen.findByTestId("turn-done");
    expect(shown()).toContain(WORDS);
    await h.signOut();
    // The example questions stand on the empty page, so the question is looked for where it was asked.
    await screen.findByTestId("ask-empty");
    expect(screen.queryByTestId("turn-done")).toBeNull();
    await h.ben();
    await screen.findByTestId("ask-empty");
    expect(screen.queryByTestId("turn-done")).toBeNull();
    expect(screen.queryByTestId("ask-question")?.textContent ?? "").not.toContain(WORDS);
  });

  it("a question asked before signing in stays for the person who signs in", async () => {
    const h = await open();
    await h.signOut();
    searchParams.q = WORDS;
    render(h.wrap(draw({ route: { name: "ask" }, children: <AskScreen /> })));
    await screen.findByTestId("turn-done");
    await h.annAgain();
    expect(screen.getByTestId("turn-done")).toBeTruthy();
  });
});

describe("the smaller pages", () => {
  it("Find friends: an invite link belongs to the person who made it", async () => {
    const h = await b17Harness();
    const p = people(h.deps.session, h.api);
    const next = globalThis.fetch;
    const token = "made-up-invite-token-0000000001";
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    vi.stubGlobal("fetch", (async (url: string, init?: RequestInit) => {
      if (url.includes("/me/planned-with")) return json(200, { people: [] });
      if (url.includes("/me/seen/invite-link")) return json(201, { token, path: `/seen/invite/${token}`, expiresAt: new Date(Date.now() + 86400_000).toISOString() });
      return next(url, init);
    }) as typeof fetch);
    render(h.wrap(draw({ route: { name: "seen" }, children: <FindFriendsScreen /> })));
    fireEvent.click(await screen.findByTestId("get-invite"));
    expect((await screen.findByTestId("invite-url")).textContent).toContain(token);
    await p.signOut();
    await p.ben();
    expect(shown()).not.toContain(token);
  });

  it("a Take that is half written is not the next person's", async () => {
    const h = await b17Harness();
    const p = people(h.deps.session, h.api);
    render(h.wrap(draw({ route: { name: "plan/[planId]/take" }, children: <Composer target={{ kind: "place", id: PLACE }} /> })));
    await screen.findByText("How was Saffron Yard?");
    fireEvent.change(screen.getByTestId("take-text"), { target: { value: "Ann's own words." } });
    await p.signOut();
    await p.ben();
    expect(((await screen.findByTestId("take-text")) as HTMLTextAreaElement).value).toBe("");
  });

  it("a Take whose answer comes after the person left opens no page for the next", async () => {
    const h = await b17Harness();
    const p = people(h.deps.session, h.api);
    const next = globalThis.fetch;
    let go = () => {};
    const gate = new Promise<void>((r) => (go = r));
    let posted = false;
    vi.stubGlobal("fetch", (async (url: string, init?: RequestInit) => {
      const res = await next(url, init);
      if (init?.method === "POST" && url.endsWith("/takes")) {
        posted = true;
        await gate;
      }
      return res;
    }) as typeof fetch);
    render(h.wrap(draw({ route: { name: "plan/[planId]/take" }, children: <Composer target={{ kind: "place", id: PLACE }} /> })));
    await screen.findByText("How was Saffron Yard?");
    fireEvent.click(screen.getByTestId("star-4"));
    fireEvent.click(screen.getByTestId("post-take"));
    await waitFor(() => expect(posted).toBe(true));
    await p.signOut();
    await p.ben();
    router.push.mockClear();
    await act(async () => {
      go();
      await new Promise((r) => setTimeout(r, 40));
    });
    expect(router.push).not.toHaveBeenCalled();
  });

  it("a link shared by one person is not on the save page for the next", async () => {
    const h = await b17Harness();
    const p = people(h.deps.session, h.api);
    const link = "https://example.test/anns-own-place";
    searchParams.url = link;
    const { container } = render(h.wrap(draw({ route: { name: "save-link" }, children: <SaveLinkScreen /> })));
    const all = () => shown() + [...container.querySelectorAll("input,textarea")].map((e) => (e as HTMLInputElement).value).join(" ");
    await waitFor(() => expect(all()).toContain(link));
    await p.signOut();
    await p.ben();
    expect(all()).not.toContain(link);
  });
});
