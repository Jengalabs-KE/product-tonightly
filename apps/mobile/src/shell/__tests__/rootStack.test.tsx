// The root stack's page moves (M3-02): the phone's own push, and a fade as soon as Reduce Motion is on, whether from the
// app's own switch or from the phone. The touch root and the haptics engine wrap it (M3-01).
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { AccessibilityInfo, Platform } from "react-native";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionState } from "../session";

type Options = { animation?: string; animationDuration?: number };
const seen = vi.hoisted(() => ({ options: undefined as unknown, screens: {} as Record<string, unknown>, haptics: null as unknown, switchOn: false, path: "/", clock: "" }));

vi.mock("expo-router", async () => {
  const React = await import("react");
  const { useHaptics } = await import("@tonightly/ui-native/v2");
  const { router } = await import("./setup");
  function Stack({ screenOptions, children }: { screenOptions: unknown; children: React.ReactNode }) {
    const play = useHaptics();
    const screens = Object.fromEntries(React.Children.toArray(children).map((c) => (c as React.ReactElement<{ name: string; options: unknown }>).props).map((p) => [p.name, p.options]));
    React.useEffect(() => { seen.options = screenOptions; seen.haptics = play; seen.screens = screens; });
    return null;
  }
  return { router, useRouter: () => router, useLocalSearchParams: () => ({}), usePathname: () => seen.path, useFocusEffect: () => undefined, Redirect: () => null, Stack: Object.assign(Stack, { Screen: () => null }) };
});
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("expo-status-bar", () => ({ StatusBar: ({ style }: { style: string }) => { seen.clock = style; return null; } }));
vi.mock("@expo-google-fonts/bricolage-grotesque", () => ({ BricolageGrotesque_600SemiBold: 1, BricolageGrotesque_700Bold: 2, BricolageGrotesque_800ExtraBold: 3 }));
vi.mock("@expo-google-fonts/plus-jakarta-sans", () => ({ PlusJakartaSans_400Regular: 1, PlusJakartaSans_500Medium: 2, PlusJakartaSans_600SemiBold: 3, PlusJakartaSans_700Bold: 4, PlusJakartaSans_800ExtraBold: 5 }));
vi.mock("expo-linking", () => ({ openURL: vi.fn(async () => true) }));
const engine = vi.hoisted(() => vi.fn());
vi.mock("../haptics", () => ({ playHaptic: engine }));
vi.mock("@/src/features/settings/appearance", async (real) => ({ ...(await real<object>()), useReduceMotionSwitch: () => seen.switchOn }));

const { RootLayout, PHOTO_PAGES, photoPageMove } = await import("../RootLayout");
const { SessionStore } = await import("../session");
const { router } = await import("./setup");
const { SHARED_PHOTO } = await import("@/src/ui/sharedPhoto");
const options = () => seen.options as Options | undefined;

beforeEach(() => {
  seen.options = undefined;
  seen.switchOn = false;
  seen.path = "/";
  engine.mockClear();
  vi.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("how pages arrive", () => {
  it("with motion on, the phone's own push", async () => {
    render(<RootLayout />);
    await waitFor(() => expect(options()?.animation).toBe("default"));
  });

  it("with the app's Reduce motion switch on, a 150 ms fade", async () => {
    seen.switchOn = true;
    render(<RootLayout />);
    await waitFor(() => expect(options()).toMatchObject({ animation: "fade", animationDuration: 150 }));
  });

  it("with the phone's own setting on, the same fade", async () => {
    vi.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
    render(<RootLayout />);
    await waitFor(() => expect(options()).toMatchObject({ animation: "fade", animationDuration: 150 }));
  });

  it("a tap's haptic reaches the phone's engine", async () => {
    render(<RootLayout />);
    await waitFor(() => expect(seen.haptics).toBeTruthy());
    (seen.haptics as (k: string) => void)("light");
    expect(engine).toHaveBeenCalledWith("light");
  });
});

it("says above every screen that the crew hasn't been told, when a session ended with an \"I'm home\" waiting", async () => {
  render(<RootLayout />);
  await waitFor(() => expect(options()).toBeTruthy());
  const { loadNotTold } = await import("@/src/features/night/data/notTold");
  const { memoryKv } = await import("../kv.web");
  const kept = JSON.stringify({ userId: "u-made-up", homes: [{ planId: "p-made-up", at: Date.now() }], checkOff: false });
  await act(() => loadNotTold(memoryKv({ "tonightly.night.not-told": kept })));
  expect(screen.getByTestId("not-told").textContent).toContain("hasn't been told you're home");
  await act(() => loadNotTold(memoryKv()));
  expect(screen.queryByTestId("not-told")).toBeNull();
});

it("draws a light clock over the dark first-open and welcome pages, and a dark one on every other page in the light theme", async () => {
  for (const [path, clock] of [["/first-open", "light"], ["/welcome", "light"], ["/tonight", "dark"], ["/phone", "dark"]] as const) {
    seen.path = path;
    render(<RootLayout />);
    await waitFor(() => expect(options()).toBeTruthy());
    expect([path, seen.clock]).toEqual([path, clock]);
    cleanup();
    seen.options = undefined;
  }
});

describe("the pages a card's photo grows into (M6-02)", () => {
  it("are real route files, and arrive like any page", async () => {
    for (const name of PHOTO_PAGES) expect(existsSync(join(__dirname, "../../../app", `${name}.tsx`))).toBe(true);
    render(<RootLayout />);
    await waitFor(() => expect(seen.screens["place/[placeId]"]).toEqual({ animation: "default" }));
    expect(Object.keys(seen.screens)).toEqual(expect.arrayContaining([...PHOTO_PAGES]));
  });

  it("fade under Reduce Motion, and on Android if the photo move is switched off there", () => {
    expect(photoPageMove(true).animation).toBe("fade");
    const was = Platform.OS;
    const flags = SHARED_PHOTO as Record<string, boolean>;
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true, writable: true });
    try {
      expect(photoPageMove(false).animation).toBe("default");
      flags.android = false;
      expect(photoPageMove(false).animation).toBe("fade");
    } finally {
      flags.android = true;
      Object.defineProperty(Platform, "OS", { value: was, configurable: true, writable: true });
    }
  });
});

// A link or a tapped notification opens its page without passing the start screen (pxname review 1, finding 1).
describe("an account with no name", () => {
  const open = async (path: string, user: { firstName: string | null; deleteAt?: string } | null) => {
    seen.path = path;
    vi.spyOn(SessionStore.prototype, "restore").mockImplementation(async function (this: unknown) {
      const state = user ? { status: "signedIn", isNewAccount: false, user: { id: "u-made-up", ...user } } : { status: "signedOut" };
      (this as { set(s: SessionState): void }).set(state as SessionState);
    });
    router.replace.mockClear();
    render(<RootLayout />);
    await waitFor(() => expect(options()).toBeTruthy());
    return router.replace.mock.calls;
  };

  it.each(["/plan/00000000-0000-4000-8000-000000000001", "/place/00000000-0000-4000-8000-000000000001", "/tonight", "/me", "/taste"])("%s goes to the name step", async (path) => {
    expect(await open(path, { firstName: null })).toEqual([["/name"]]);
  });

  it.each(["/", "/code", "/name", "/settings"])("%s is left alone", async (path) => {
    expect(await open(path, { firstName: null })).toEqual([]);
  });

  it("nobody else is moved: a named account, a signed-out visitor, an account waiting to be deleted", async () => {
    for (const user of [{ firstName: "Amani" }, null, { firstName: null, deleteAt: "2026-12-29T09:00:00.000Z" }]) {
      expect(await open("/tonight", user)).toEqual([]);
      cleanup();
      seen.options = undefined;
    }
  });
});

it("a page opened by a link shows the loading page while the API is asked about the terms, and stays as it is underneath", async () => {
  let answer: (() => void) | undefined;
  vi.stubGlobal("fetch", vi.fn((url: string) => String(url).endsWith("/me/terms")
    ? new Promise<Response>((done) => (answer = () => done(new Response(JSON.stringify({ agreed: true, version: "made-up" }), { status: 200, headers: { "content-type": "application/json" } }))))
    : Promise.reject(new TypeError("Network request failed"))));
  seen.path = "/place/00000000-0000-4000-8000-000000000001";
  vi.spyOn(SessionStore.prototype, "restore").mockImplementation(async function (this: unknown) {
    const user = { id: "u-made-up-2", firstName: "Amani" };
    Object.assign(this as object, { stored: { refreshToken: "made-up", sessionId: "made-up", user }, access: { token: "made-up", expiresAt: Date.now() + 900_000 } });
    (this as { set(s: SessionState): void }).set({ status: "signedIn", isNewAccount: false, user } as SessionState);
  });
  try {
    render(<RootLayout />);
    expect(await screen.findByTestId("terms-asking")).toBeTruthy();
    expect(options()).toBeTruthy();
    await waitFor(() => expect(answer).toBeTruthy());
    await act(async () => answer!());
    await waitFor(() => expect(screen.queryByTestId("terms-asking")).toBeNull());
  } finally {
    vi.unstubAllGlobals();
  }
});
