// pui15 fix1: the after-save toast and tray, wired into the real screens. A heart on a place page, an
// event page and Opening soon's bell, each with one AfterSaveHost mounted beside it, as the root layout does.
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { ThemeProvider } from "@tonightly/ui-native";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { AccessibilityInfo } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { router } from "@/src/shell/__tests__/setup";
import type { AfterSaveController } from "@/src/features/suggest/afterSave/controller";
import { saveStore } from "../hub/saves";
import { hubFake } from "./hubFake";

const params = vi.hoisted(() => ({ value: {} as Record<string, string> }));

vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  const React = await import("react");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => params.value, usePathname: () => "/", Redirect: () => null, useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]) };
});
vi.mock("expo-location", () => ({
  getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })),
  requestForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })),
  getLastKnownPositionAsync: vi.fn(async () => ({ coords: { latitude: -1.26351, longitude: 36.80312 } })),
  getCurrentPositionAsync: vi.fn(async () => ({ coords: { latitude: -1.26351, longitude: 36.80312 } })),
  Accuracy: { Balanced: 3 },
}));

const { PlaceScreen } = await import("../../place/PlaceScreen");
const { EventScreen } = await import("../../event/EventScreen");
const { ExploreScreen } = await import("../ExploreScreen");
const { AfterSaveHost } = await import("../../suggest/afterSave");
const { fixturePort } = await import("../../suggest/afterSave/fixturePort");

const SAVED = "Saved to Want to go";

async function setup() {
  const api = hubFake();
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: api.fetch as typeof fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  await session.startPhone(api.phone);
  await session.verifyPhone(api.phone, "123456");
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics: createAnalytics({ platform: "ios", transport: memoryTransport(), strict: true }), prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const realFetch = globalThis.fetch;
  globalThis.fetch = ((url: string, init?: RequestInit) => api.fetch(String(url).replace(/^\/api/, "http://api.test"), init)) as typeof fetch;
  const ref: { current: AfterSaveController | null } = { current: null };
  const wrap = (ui: ReactNode, port = fixturePort()) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider theme="light" fonts="system">
        <ShellProvider deps={deps}>
          {ui}
          <AfterSaveHost port={port} controllerRef={ref} />
        </ShellProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  return { api, deps, wrap, ref, restore: () => void (globalThis.fetch = realFetch) };
}

let restore: (() => void) | null = null;
beforeEach(() => {
  params.value = {};
  router.push.mockClear();
  saveStore.reset();
  // react-native-web says "a screen reader is on" for everyone; these tests are about no reader.
  vi.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
});
afterEach(() => {
  cleanup();
  restore?.();
  restore = null;
  vi.restoreAllMocks();
});

const toasts = () => screen.queryAllByText(SAVED);
const tick = (ms = 30) => act(async () => void (await new Promise<void>((r) => setTimeout(r, ms))));

describe("a save from a place page", () => {
  it("shows one toast with the place's name kept for the tray", async () => {
    const s = await setup();
    restore = s.restore;
    const p = s.api.places[0]!;
    params.value = { placeId: p.id };
    render(s.wrap(<PlaceScreen />));
    fireEvent.click(await screen.findByLabelText(`Save ${p.name}`));
    await screen.findByText(SAVED);
    expect(toasts()).toHaveLength(1); // exactly one host: one save, one toast
    expect(s.ref.current?.getState().toast?.name).toBe(p.name);
    expect(screen.queryByTestId("after-save-tray")).toBeNull(); // off by default
  });

  it("scrolling the page closes the tray", async () => {
    const s = await setup();
    restore = s.restore;
    const p = s.api.places[0]!;
    params.value = { placeId: p.id };
    render(s.wrap(<PlaceScreen />));
    await tick();
    await act(async () => void (await s.ref.current!.setTrayOn(true)));
    fireEvent.click(await screen.findByLabelText(`Save ${p.name}`));
    await screen.findByText(SAVED);
    await waitFor(() => expect(s.ref.current?.getState().toast).toBeTruthy());
    await tick(); // the ideas arrive
    act(() => s.ref.current!.toastEnded());
    await screen.findByText(`More like ${p.name}`);
    const list = screen.getByTestId("place-scroll");
    fireEvent.scroll(list, { target: { scrollTop: 0 } });
    await tick(40);
    expect(screen.queryByTestId("after-save-tray")).not.toBeNull();
    fireEvent.scroll(list, { target: { scrollTop: 300 } });
    await waitFor(() => expect(screen.queryByTestId("after-save-tray")).toBeNull());
    expect(s.ref.current?.lastClose).toBe("scroll");
  });

  it("a new port object on a re-render does not drop the toast", async () => {
    const s = await setup();
    restore = s.restore;
    const p = s.api.places[0]!;
    params.value = { placeId: p.id };
    const view = render(s.wrap(<PlaceScreen />));
    fireEvent.click(await screen.findByLabelText(`Save ${p.name}`));
    await screen.findByText(SAVED);
    view.rerender(s.wrap(<PlaceScreen />, fixturePort()));
    await tick();
    expect(toasts()).toHaveLength(1);
  });

  it("Undo while still saved removes the save", async () => {
    const s = await setup();
    restore = s.restore;
    const p = s.api.places[0]!;
    params.value = { placeId: p.id };
    render(s.wrap(<PlaceScreen />));
    fireEvent.click(await screen.findByLabelText(`Save ${p.name}`));
    await screen.findByText(SAVED);
    await waitFor(() => expect(s.api.saves.size).toBe(1));
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(s.api.saves.size).toBe(0));
    expect(toasts()).toHaveLength(0);
  });

  it("turning the same heart off closes the toast", async () => {
    const s = await setup();
    restore = s.restore;
    const p = s.api.places[0]!;
    params.value = { placeId: p.id };
    render(s.wrap(<PlaceScreen />));
    fireEvent.click(await screen.findByLabelText(`Save ${p.name}`));
    await screen.findByText(SAVED);
    fireEvent.click(await screen.findByLabelText(`Saved: ${p.name}. Tap to unsave`));
    await waitFor(() => expect(s.api.saves.size).toBe(0));
    await waitFor(() => expect(toasts()).toHaveLength(0));
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("Undo after the save went another way never saves it again", async () => {
    const s = await setup();
    restore = s.restore;
    const p = s.api.places[0]!;
    params.value = { placeId: p.id };
    render(s.wrap(<PlaceScreen />));
    fireEvent.click(await screen.findByLabelText(`Save ${p.name}`));
    await screen.findByText(SAVED);
    await waitFor(() => expect(s.api.saves.size).toBe(1));
    // Removed behind the toast's back (no unsave event): Undo must not flip it back on.
    await act(async () => void (await saveStore.toggle(s.deps.api, { placeId: p.id })));
    await waitFor(() => expect(s.api.saves.size).toBe(0));
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await tick(80);
    expect(s.api.saves.size).toBe(0);
    expect(saveStore.isSaved({ placeId: p.id })).toBe(false);
  });
});

describe("a save from an event page", () => {
  it("shows the toast with the event's title kept for the tray", async () => {
    const s = await setup();
    restore = s.restore;
    const e = s.api.events[0]!;
    params.value = { eventId: e.id };
    render(s.wrap(<EventScreen />));
    fireEvent.click(await screen.findByLabelText(`Save ${e.title}`));
    await screen.findByText(SAVED);
    expect(toasts()).toHaveLength(1);
    expect(s.ref.current?.getState().toast?.name).toBe(e.title);
  });
});

describe("Opening soon's Notify me", () => {
  it("shows no save toast and no tray, even with the tray switched on", async () => {
    const s = await setup();
    restore = s.restore;
    params.value = { feed: "opening_soon" };
    render(s.wrap(<ExploreScreen />));
    await tick();
    await act(async () => void (await s.ref.current!.setTrayOn(true)));
    const buttons = await screen.findAllByText("Notify me");
    await act(async () => void fireEvent.click(buttons[0]!));
    await screen.findByText("We'll tell you when it opens");
    expect(s.api.saves.size).toBe(1);
    await tick(80);
    expect(toasts()).toHaveLength(0);
    expect(s.ref.current?.getState()).toEqual({ toast: null, tray: null });
  });
});
