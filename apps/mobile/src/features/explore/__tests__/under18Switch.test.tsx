// "I'm under 18" switched while screens are open (they stay open under the tabs): every list loads again, and what was
// on screen goes at once, so no 18+ place is left there. Made-up names only.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { ThemeProvider } from "@tonightly/ui-native";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { saveStore } from "../hub/saves";
import { hubFake } from "./hubFake";

process.env.EXPO_PUBLIC_TILLY_FAST = "1";
process.env.EXPO_PUBLIC_TILLY = "fixture";

const params = vi.hoisted(() => ({ value: {} as Record<string, string> }));
vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  const React = await import("react");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => params.value, usePathname: () => "/", Redirect: () => null, useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]) };
});
vi.mock("expo-location", () => ({ getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })), Accuracy: { Balanced: 3 } }));

const { TonightScreen } = await import("../../tonight/TonightScreen");
const { ExploreScreen } = await import("../ExploreScreen");
const { PlaceScreen } = await import("../../place/PlaceScreen");
const { SearchView } = await import("../../search/SearchScreen");
const { applyQuery, toResponse } = await import("../../search/__tests__/fakeSearch");
const { AskScreen } = await import("../../ask/AskScreen");
const { useAsync, useWho } = await import("../hub/useHub");
const { useLoad } = await import("../../me/data/load");
const { clearNameCache, useTargetNames } = await import("../../me/data/names");

async function setup() {
  const api = hubFake();
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  await session.startPhone(api.phone);
  await session.verifyPhone(api.phone, "123456");
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics: createAnalytics({ platform: "ios", transport: memoryTransport(), strict: true }), prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const real = globalThis.fetch;
  globalThis.fetch = ((url: string, init?: RequestInit) => api.fetch(String(url).replace(/^\/api/, "http://api.test"), init)) as typeof fetch;
  restore = () => void (globalThis.fetch = real);
  const wrap = (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider theme="light" fonts="system"><ShellProvider deps={deps}>{ui}</ShellProvider></ThemeProvider>
    </SafeAreaProvider>
  );
  /** What the switch in Settings does: saved by the API, then the session has the new account. */
  const say = (saidUnder18: boolean) => act(async () => session.setUser(await deps.api.call("updateMe", { body: { saidUnder18 } })));
  const isYoung = () => {
    const s = session.getState();
    return s.status === "signedIn" && s.user.saidUnder18 === true;
  };
  return { api, wrap, say, isYoung };
}

let restore: (() => void) | null = null;
beforeEach(() => {
  params.value = {};
  saveStore.reset();
  clearNameCache();
});
afterEach(() => {
  cleanup();
  restore?.();
  restore = null;
});

/** Paths read more than once: what the screen loaded, then loaded again. */
const reads = (hits: string[], path: string) => hits.filter((h) => h.startsWith(`GET ${path}`)).length;

describe("lists already open load again", () => {
  it.each([
    ["Today", () => <TonightScreen />, ["/feeds/for_you"]],
    ["Explore", () => <ExploreScreen />, ["/feeds/collections", "/trending", "/activities"]],
  ] as const)("%s", async (_name, ui, paths) => {
    const s = await setup();
    render(s.wrap(ui()));
    await waitFor(() => paths.forEach((p) => expect([p, reads(s.api.hits, p) > 0]).toEqual([p, true])));
    await act(async () => new Promise((r) => setTimeout(r, 50)));
    const once = [...new Set(s.api.hits.filter((h) => /^GET \/(feeds|trending|activities|places|events|today|search)/.test(h)))];
    s.api.hits.length = 0;
    await s.say(true);
    // Every list read, not only the ones named above.
    await waitFor(() => expect(once.filter((h) => !s.api.hits.some((x) => x.split("from=")[0] === h.split("from=")[0]))).toEqual([]));
  });

  it("an open place page", async () => {
    const s = await setup();
    const id = s.api.places[0]!.id;
    params.value = { placeId: id };
    render(s.wrap(<PlaceScreen />));
    await waitFor(() => expect(reads(s.api.hits, `/places/${id}`)).toBeGreaterThan(0));
    s.api.hits.length = 0;
    await s.say(true);
    await waitFor(() => expect(s.api.hits).toContain(`GET /places/${id}`));
  });
});

describe("what was on screen goes at once", () => {
  it("useAsync, useLoad and useWho: nothing from before the switch is drawn while the new answer loads", async () => {
    const s = await setup();
    let hold: Promise<void> | null = null;
    const read = async () => {
      const mine = s.isYoung() ? "for everyone" : "18+ bar";
      await hold;
      return mine;
    };
    function Probe() {
      const a = useAsync("list", read);
      const b = useLoad(read, "list");
      return <div data-testid="probe">{`${a.data ?? "-"} | ${b.data ?? "-"} | ${useWho().endsWith(":u18")}`}</div>;
    }
    render(s.wrap(<Probe />));
    const shown = () => screen.getByTestId("probe").textContent;
    await waitFor(() => expect(shown()).toBe("18+ bar | 18+ bar | false"));
    let go = () => {};
    hold = new Promise((r) => (go = r));
    await s.say(true);
    expect(shown()).toBe("- | - | true");
    await act(async () => go());
    await waitFor(() => expect(shown()).toBe("for everyone | for everyone | true"));
    await s.say(false);
    await waitFor(() => expect(shown()).toBe("18+ bar | 18+ bar | false"));
  });

  it("a name looked up before is looked up again, not kept", async () => {
    const s = await setup();
    const id = s.api.places[0]!.id;
    function Name() {
      return <div data-testid="name">{useTargetNames([{ kind: "place", id }]).get(`place:${id}`)?.name ?? "-"}</div>;
    }
    render(s.wrap(<Name />));
    await waitFor(() => expect(screen.getByTestId("name").textContent).toBe(s.api.places[0]!.name));
    s.api.places.splice(0, 1); // the API now answers "not listed" for it
    await s.say(true);
    await waitFor(() => expect(screen.getByTestId("name").textContent).toBe("-"));
    expect(reads(s.api.hits, `/places/${id}`)).toBe(2);
  });

  it("search results, the last ones kept on screen while the next search runs included", async () => {
    const s = await setup();
    let hold: Promise<void> | null = null;
    const load = async (q: Parameters<typeof applyQuery>[0]) => {
      const rows = applyQuery(q).filter((r) => !s.isYoung() || r.category !== "drinks");
      await hold;
      return toResponse(rows, q);
    };
    render(s.wrap(<SearchView load={load} initial={{ rightNow: true }} onOpen={() => {}} />));
    expect(await screen.findByText("Skyline Test Bar")).toBeTruthy();
    let go = () => {};
    hold = new Promise((r) => (go = r));
    await s.say(true);
    expect(screen.queryByText("Skyline Test Bar")).toBeNull();
    await act(async () => go());
    expect(await screen.findByText("Mama Test Kitchen")).toBeTruthy();
    expect(screen.queryByText("Skyline Test Bar")).toBeNull();
  });

  it("an open chat with Tilly starts again, empty, and asks nothing by itself", async () => {
    const s = await setup();
    params.value = { q: "Dinner for 4 on Saturday" };
    render(s.wrap(<AskScreen />));
    await screen.findByTestId("turn-done");
    await s.say(true);
    expect(screen.queryByTestId("turn-done")).toBeNull();
    expect(screen.queryAllByTestId(/^option-/)).toHaveLength(0);
    expect(await screen.findByTestId("ask-empty")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Rooftop for 6 on Friday, halal, under 2k" }));
    expect(await screen.findByTestId("turn-done")).toBeTruthy();
  });
});
