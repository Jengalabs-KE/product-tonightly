// The Save heart on a place and on an event behaves as on a thing to do (features/thing): the same
// spoken names, a pressed state, a filled heart, and reachable by keyboard. Made-up places and events.
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppTheme } from "@/src/shell/AppTheme";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { hubFake } from "../../explore/__tests__/hubFake";
import { saveStore } from "../../explore/hub/saves";

const params = vi.hoisted(() => ({ value: {} as Record<string, string> }));

vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  const React = await import("react");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => params.value, usePathname: () => "/", Redirect: () => null, useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]) };
});
vi.mock("expo-location", () => ({
  getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })),
  requestForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })),
  getLastKnownPositionAsync: vi.fn(async () => null),
  getCurrentPositionAsync: vi.fn(async () => null),
  Accuracy: { Balanced: 3 },
}));

const { PlaceScreen } = await import("../PlaceScreen");
const { EventScreen } = await import("../../event/EventScreen");

// Whole-screen flows on a shared, busy machine can run past vitest's default 5 s.
vi.setConfig({ testTimeout: 20_000 });

let restore: (() => void) | null = null;
afterEach(() => {
  cleanup();
  restore?.();
  restore = null;
  saveStore.reset();
});

async function setup() {
  const api = hubFake({});
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  await session.startPhone(api.phone);
  await session.verifyPhone(api.phone, "123456");
  const analytics = createAnalytics({ platform: "ios", transport: memoryTransport(), strict: true });
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const realFetch = globalThis.fetch;
  globalThis.fetch = ((url: string, init?: RequestInit) => api.fetch(String(url).replace(/^\/api/, "http://api.test"), init)) as typeof fetch;
  restore = () => void (globalThis.fetch = realFetch);
  const wrap = (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <AppTheme theme="light" fonts="system">
        <ShellProvider deps={deps}>{ui}</ShellProvider>
      </AppTheme>
    </SafeAreaProvider>
  );
  return { api, wrap };
}

const tap = async (el: Element) => act(async () => void fireEvent.click(el));
const off = (name: string) => screen.getByRole("button", { name: `Save ${name}` });
const on = (name: string) => screen.getByRole("button", { name: `Saved: ${name}. Tap to unsave` });

/** Saves and unsaves through the named heart, as a screen reader finds it. */
async function saveAndUnsave(name: string) {
  const heart = await screen.findByRole("button", { name: `Save ${name}` });
  expect(heart.getAttribute("aria-pressed")).toBe("false");
  expect(heart.getAttribute("tabindex")).toBe("0");
  await tap(heart);
  await waitFor(() => expect(on(name).getAttribute("aria-pressed")).toBe("true"));
  expect(on(name).querySelector('[data-testid$="heart-fill"]')).toBeTruthy();
  await tap(on(name));
  await waitFor(() => expect(off(name).getAttribute("aria-pressed")).toBe("false"));
}

describe("the Save heart on a place and on an event", () => {
  it("a place: the heart on the photo and the Save button agree", async () => {
    const s = await setup();
    const p = s.api.places[1]!;
    params.value = { placeId: p.id };
    render(s.wrap(<PlaceScreen />));
    await saveAndUnsave(p.name);
    const button = () => screen.getByRole("button", { name: /^Saved?$/ });
    expect(button().getAttribute("aria-pressed")).toBe("false");
    await tap(button());
    await waitFor(() => expect(button().getAttribute("aria-pressed")).toBe("true"));
    expect(button().querySelector('[data-testid$="heart-fill"]')).toBeTruthy();
    expect(on(p.name)).toBeTruthy();
    await tap(button());
    await waitFor(() => expect(button().getAttribute("aria-pressed")).toBe("false"));
    expect(off(p.name)).toBeTruthy();
  });

  it("an event", async () => {
    const s = await setup();
    const e = s.api.events[0]!;
    params.value = { eventId: e.id };
    render(s.wrap(<EventScreen />));
    await saveAndUnsave(e.title);
  });
});
