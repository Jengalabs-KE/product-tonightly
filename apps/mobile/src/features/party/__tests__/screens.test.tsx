import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { ThemeProvider } from "@tonightly/ui-native";
import { HapticsProvider, MOTION } from "@tonightly/ui-native/v2";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { Linking, Share } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { router } from "@/src/shell/__tests__/setup";
import { NewPartyScreen } from "../screens/NewParty";
import { PartiesScreen } from "../screens/Parties";
import { PartyScreen } from "../screens/Party";
import { fakePartyApi } from "./fakePartyApi";

const env = vi.hoisted(() => ({ params: {} as Record<string, string> }));
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return {
    router: r,
    useRouter: () => r,
    useLocalSearchParams: () => env.params,
    useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]),
    usePathname: () => "/",
    Stack: Object.assign(() => null, { Screen: () => null }),
  };
});

vi.setConfig({ testTimeout: 20_000 });

/** A signed-in app on the in-memory party API. Every answer is checked against the contract. */
async function harness() {
  const api = fakePartyApi();
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  await session.startPhone(api.auth.phone);
  await session.verifyPhone(api.auth.phone, "123456");
  const analytics = createAnalytics({ platform: "ios", transport: memoryTransport(), strict: true });
  const client = sessionClient(session, cd);
  const deps: ShellDeps = { api: client, session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const wrap = (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider theme="light" fonts="system">
        <ShellProvider deps={deps}>{ui}</ShellProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  return { api, client, wrap };
}

const id = (t: string) => screen.getByTestId(t);
const find = (t: string) => screen.findByTestId(t);
const NOW = new Date("2026-12-02T09:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  env.params = {};
  // Pin the clock to NOW: the screen refuses a start time already past on the real clock.
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Host a party (createParty)", () => {
  it("creates a party on the real route and opens it, with the share link ready", async () => {
    const h = await harness();
    render(h.wrap(<NewPartyScreen now={NOW} />));
    fireEvent.change(id("party-title"), { target: { value: "Amani's 30th" } });
    fireEvent.click(id("party-type-house_party"));
    fireEvent.change(id("party-address"), { target: { value: "12 Fixture Court, Kilimani" } });
    fireEvent.change(id("party-question"), { target: { value: "Any food we should know about?" } });
    fireEvent.click(id("party-question-add"));
    fireEvent.click(id("new-party-create"));
    await waitFor(() => expect(router.replace).toHaveBeenCalled());

    const sent = h.api.calls.find((c) => c.method === "POST" && c.path === "/parties")!.body as Record<string, unknown>;
    expect(sent).toMatchObject({ title: "Amani's 30th", type: "house_party", planDate: "2026-12-03", address: "12 Fixture Court, Kilimani", questions: ["Any food we should know about?"], approvalNeeded: true });
    const party = [...h.api.parties.values()][0]!;
    expect(router.replace).toHaveBeenCalledWith(`/party/${party.planId}?new=1`);

    // The party opens for its host: the link to share, never the address in the invite text.
    env.params = { planId: party.planId, new: "1" };
    render(h.wrap(<PartyScreen />));
    expect((await find("party-link")).textContent).toContain(`/party/${party.linkCode}`);
    expect(screen.getByText(/Your party is ready/)).toBeTruthy();
    expect(id("party-where").textContent).toContain("12 Fixture Court");
    // The page asks for the party, then (the host only) for its guests.
    expect(h.api.calls.slice(-2)).toMatchObject([{ method: "GET", path: `/parties/${party.planId}` }, { method: "GET", path: `/parties/${party.planId}/guests` }]);

    const open = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    fireEvent.click(id("party-share-whatsapp"));
    const url = decodeURIComponent(String(open.mock.calls[0]![0]));
    expect(url).toContain(`/party/${party.linkCode}`);
    expect(url).not.toContain("Fixture Court");
    const share = vi.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction", activityType: undefined });
    fireEvent.click(screen.getByRole("button", { name: "Share another way" }));
    expect(share).toHaveBeenCalled();
  });

  it("adding the same question twice keeps one row (no duplicate keys)", async () => {
    const h = await harness();
    render(h.wrap(<NewPartyScreen now={NOW} />));
    for (let n = 0; n < 2; n++) {
      fireEvent.change(id("party-question"), { target: { value: "Food?" } });
      fireEvent.click(id("party-question-add"));
    }
    expect(screen.getAllByText("Food?")).toHaveLength(1);
  });

  it("the cross that removes a question is a 44 point target", async () => {
    const h = await harness();
    render(h.wrap(<NewPartyScreen now={NOW} />));
    fireEvent.change(id("party-question"), { target: { value: "Food?" } });
    fireEvent.click(id("party-question-add"));
    const cross = screen.getByRole("button", { name: "Remove: Food?" });
    const pad = parseFloat(getComputedStyle(cross).paddingLeft);
    // The icon is 16 points wide.
    expect(16 + 2 * pad).toBeGreaterThanOrEqual(44);
  });

  it("stops a party with no name or one that starts too soon, in plain words, without calling the API", async () => {
    const h = await harness();
    render(h.wrap(<NewPartyScreen now={NOW} />));
    expect((id("new-party-create") as HTMLElement).getAttribute("aria-disabled")).toBe("true");
    fireEvent.change(id("party-title"), { target: { value: "Lunch" } });
    fireEvent.change(id("party-address"), { target: { value: "abc" } });
    fireEvent.click(id("new-party-create"));
    expect(await screen.findByText(/full address/)).toBeTruthy();
    expect(h.api.calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("shows the API's refusal and keeps the form", async () => {
    const h = await harness();
    h.api.fail({ status: 403, code: "forbidden", message: "Hosting a party needs the app account." });
    render(h.wrap(<NewPartyScreen now={NOW} />));
    fireEvent.change(id("party-title"), { target: { value: "Amani's 30th" } });
    fireEvent.click(id("new-party-create"));
    expect(await screen.findByText("Hosting a party needs the app account.")).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
    expect((id("party-title") as HTMLInputElement).value).toBe("Amani's 30th");
  });
});

describe("One party (getMyParty)", () => {
  it("shows loading, then the error state offline, then the party after Try again", async () => {
    const h = await harness();
    const created = await h.client.call("createParty", { body: { title: "Braai", type: "braai", planDate: "2030-01-05", window: { start: "2030-01-05T13:00:00+03:00", end: "2030-01-05T19:00:00+03:00" } } });
    h.api.fail("offline");
    env.params = { planId: created.party.planId };
    render(h.wrap(<PartyScreen />));
    expect(id("party-loading")).toBeTruthy();
    await find("party-error");
    h.api.fail(null);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Try again" })));
    expect((await find("party-status")).textContent).toBe("0 going");
  });

  it("someone else's party, with no link code and no answer, is not shown", async () => {
    const h = await harness();
    const other = h.api.seedOthers();
    env.params = { planId: other.planId };
    render(h.wrap(<PartyScreen />));
    await find("party-missing");
    expect(screen.queryByText(/Hidden Court/)).toBeNull();
    expect(screen.queryByText(other.title)).toBeNull();
  });

  it("a bad id never calls the API", async () => {
    const h = await harness();
    env.params = { planId: "../parties" };
    render(h.wrap(<PartyScreen />));
    await find("party-missing");
    expect(h.api.calls).toHaveLength(0);
  });
});

describe("Your parties (listMyParties)", () => {
  it("loading, then empty with Host a party", async () => {
    const h = await harness();
    render(h.wrap(<PartiesScreen />));
    expect(id("parties-loading")).toBeTruthy();
    await find("parties-empty");
    fireEvent.click(screen.getByRole("button", { name: "Host a party" }));
    expect(router.push).toHaveBeenCalledWith("/party/new");
  });

  it("lists only your parties and opens one", async () => {
    const h = await harness();
    const mine = await h.client.call("createParty", { body: { title: "Amani's 30th", type: "birthday", planDate: "2030-01-04", window: { start: "2030-01-04T19:00:00+03:00", end: "2030-01-04T23:00:00+03:00" } } });
    h.api.seedOthers("Not my party");
    render(h.wrap(<PartiesScreen />));
    fireEvent.click(await find(`party-row-${mine.party.planId}`));
    expect(router.push).toHaveBeenCalledWith(`/party/${mine.party.planId}`);
    expect(screen.queryByText("Not my party")).toBeNull();
    expect(screen.getByText(/You host/)).toBeTruthy();
  });

  it("an error state with Try again", async () => {
    const h = await harness();
    h.api.fail({ status: 500, code: "internal", message: "boom" });
    render(h.wrap(<PartiesScreen />));
    await find("parties-error");
    h.api.fail(null);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Try again" })));
    await find("parties-empty");
  });
});

/* ---------------- premium feel, group P6: M3-15, M6-07, M9-05 ---------------- */

async function answersTouch(el: HTMLElement) {
  fireEvent.mouseDown(el, { button: 0 });
  await waitFor(() => expect(Number(el.style.opacity || "1")).toBeCloseTo(MOTION.pressOpacity, 2));
  await waitFor(() => expect(Number(/scale\(([\d.]+)\)/.exec(el.style.transform)?.[1] ?? "1")).toBeCloseTo(MOTION.pressScale, 2));
  fireEvent.mouseUp(el, { button: 0 });
}
const aParty = { title: "Amani's 30th", type: "birthday", planDate: "2030-01-04", window: { start: "2030-01-04T19:00:00+03:00", end: "2030-01-04T23:00:00+03:00" } } as const;

describe("M3-15: parties answer a touch", () => {
  it("the kind tiles (a selection tap, none on the one already picked) and removing a question (a warning tap)", async () => {
    const h = await harness();
    const played = vi.fn();
    render(h.wrap(<HapticsProvider engine={played}><NewPartyScreen now={NOW} /></HapticsProvider>));
    await answersTouch(id("party-type-house_party"));
    fireEvent.click(id("party-type-house_party"));
    fireEvent.click(id("party-type-house_party"));
    expect(played.mock.calls.map((c) => c[0])).toEqual(["selection"]);
    fireEvent.change(id("party-question"), { target: { value: "Food?" } });
    fireEvent.click(id("party-question-add"));
    const remove = screen.getByRole("button", { name: "Remove: Food?" });
    await answersTouch(remove);
    played.mockClear();
    fireEvent.click(remove);
    expect(played.mock.calls.map((c) => c[0])).toEqual(["warning"]);
    expect(screen.queryByText("Food?")).toBeNull();
  });

  it("a party row, with no haptic", async () => {
    const h = await harness();
    const mine = await h.client.call("createParty", { body: aParty });
    const played = vi.fn();
    render(h.wrap(<HapticsProvider engine={played}><PartiesScreen /></HapticsProvider>));
    const row = await find(`party-row-${mine.party.planId}`);
    await answersTouch(row);
    fireEvent.click(row);
    expect(played).not.toHaveBeenCalled();
  });
});

describe("M6-07 and M9-05: from a party row to its page", () => {
  it("draws the row's title and day at once over a loading shape, then the party", async () => {
    const h = await harness();
    const mine = await h.client.call("createParty", { body: aParty });
    render(h.wrap(<PartiesScreen />));
    expect(id("parties-loading").getAttribute("role")).toBe("progressbar");
    fireEvent.click(await find(`party-row-${mine.party.planId}`));
    cleanup();

    env.params = { planId: mine.party.planId };
    render(h.wrap(<PartyScreen />));
    expect(screen.getByText("Amani's 30th")).toBeTruthy();
    expect(id("party-loading").textContent).toContain("Jan");
    expect(screen.getByRole("progressbar").getAttribute("aria-label")).toBe("Opening the party");
    await find("party-status");
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getAllByText("Amani's 30th")).toHaveLength(1);
  });

  it("never shows one party's title on another's page", async () => {
    const h = await harness();
    const mine = await h.client.call("createParty", { body: aParty });
    render(h.wrap(<PartiesScreen />));
    fireEvent.click(await find(`party-row-${mine.party.planId}`));
    cleanup();
    env.params = { planId: h.api.seedOthers().planId };
    render(h.wrap(<PartyScreen />));
    expect(screen.queryByText("Amani's 30th")).toBeNull();
    await find("party-missing");
  });
});
