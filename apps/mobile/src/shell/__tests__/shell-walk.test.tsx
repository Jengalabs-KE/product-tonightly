// Walks the five tabs inside the real shell: RootLayout (fonts, both themes, services, error
// boundary) around TabsLayout (the v2 tab bar) around each tab's own route file from app/(tabs)/.
// Old screens must keep drawing inside the new shell, in light and in dark. The API is the fakes
// the screen tests already use (made-up Nairobi from packages/fixtures); nothing leaves the machine.
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useTheme as useOldTheme } from "@tonightly/ui-native";
import { useTheme as useKitV2Theme } from "@tonightly/ui-native/v2";
import { useEffect, type ComponentType, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hubFake } from "@/src/features/explore/__tests__/hubFake";
import { b17World } from "@/src/features/me/__tests__/b17Fake";
import { makeClient } from "../api";
import { SessionStore } from "../session";
import { router } from "./setup";

// A whole app on a shared machine can take a while to settle.
configure({ asyncUtilTimeout: 8000 });
vi.setConfig({ testTimeout: 60_000 });

/** The phone's light or dark setting. react-native-web reads it through matchMedia, once, when it loads. */
const phone = vi.hoisted(() => {
  const p = { dark: false };
  window.matchMedia = ((query: string) => ({
    media: query,
    get matches() {
      return /prefers-color-scheme:\s*dark/.test(query) && p.dark;
    },
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
  return p;
});

const walk = vi.hoisted(() => {
  const w = {
    /** What the root stack shows: set by the test to the tabs layout. */
    stack: null as null | (() => unknown),
    /** Route name to the default export of its file in app/(tabs)/. */
    screens: {} as Record<string, unknown>,
    navigated: [] as string[],
    /** The route names the layout gave the navigator, in order. */
    registered: [] as string[],
    register(names: string[]) {
      w.registered = names;
    },
  };
  return w;
});

vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("./setup");
  type Route = { key: string; name: string };
  type TabBarArgs = { state: { index: number; routes: Route[] }; emitter: { emit: (e: unknown) => { defaultPrevented: boolean } }; navigateToTab: (key: string) => void };
  /** As the real navigator: one scene at a time, and the bar from the `tabBar` prop under it. */
  function Tabs(props: { tabBar: (a: TabBarArgs) => React.ReactNode; children?: React.ReactNode }) {
    const names = React.Children.toArray(props.children).map((c) => (c as React.ReactElement<{ name: string }>).props.name);
    const routes = names.map((name) => ({ key: `${name}-key`, name }));
    const [index, setIndex] = React.useState(0);
    const registered = names.join(",");
    React.useEffect(() => walk.register(registered.split(",")), [registered]);
    const Scene = walk.screens[names[index] ?? ""] as React.ComponentType | undefined;
    return (
      <>
        {Scene ? <Scene /> : null}
        {props.tabBar({
          state: { index, routes },
          emitter: { emit: () => ({ defaultPrevented: false }) },
          navigateToTab: (key) => {
            walk.navigated.push(key);
            setIndex(routes.findIndex((x) => x.key === key));
          },
        })}
      </>
    );
  }
  const Stack = () => (walk.stack ? (walk.stack() as React.ReactNode) : null);
  return {
    router: r,
    useRouter: () => r,
    useLocalSearchParams: () => ({}),
    usePathname: () => "/tonight",
    useFocusEffect: (fn: () => void | (() => void)) => React.useEffect(fn, [fn]),
    Redirect: () => null,
    Stack: Object.assign(Stack, { Screen: () => null }),
    Tabs: Object.assign(Tabs, { Screen: () => null }),
  };
});
// Fonts and the status bar are native: the root needs them loaded, the walk does not need them drawn.
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("expo-status-bar", () => ({ StatusBar: () => null }));
vi.mock("@expo-google-fonts/bricolage-grotesque", () => ({ BricolageGrotesque_600SemiBold: 1, BricolageGrotesque_700Bold: 2, BricolageGrotesque_800ExtraBold: 3 }));
vi.mock("@expo-google-fonts/plus-jakarta-sans", () => ({ PlusJakartaSans_400Regular: 1, PlusJakartaSans_500Medium: 2, PlusJakartaSans_600SemiBold: 3, PlusJakartaSans_700Bold: 4, PlusJakartaSans_800ExtraBold: 5 }));
// The same stand-ins the Explore, Plan and Me screen tests use for the phone's own modules.
vi.mock("expo-location", () => ({
  getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })),
  requestForegroundPermissionsAsync: vi.fn(async () => ({ granted: false })),
  getLastKnownPositionAsync: vi.fn(async () => null),
  getCurrentPositionAsync: vi.fn(async () => ({ coords: { latitude: -1.26351, longitude: 36.80312 } })),
  Accuracy: { Balanced: 3 },
}));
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
vi.mock("expo-crypto", () => ({ randomUUID: () => "11111111-2222-4333-8444-555555555555", CryptoDigestAlgorithm: { SHA256: "SHA-256" }, digestStringAsync: async (_a: string, t: string) => `sha(${t})` }));

const { RootLayout } = await import("../RootLayout");
const { TabsLayout } = await import("../TabsLayout");
const { kv } = await import("../kv");
const { ASK_PLACEHOLDER } = await import("@/src/features/tonight/AskBar");
walk.screens = {
  tonight: (await import("@/app/(tabs)/tonight")).default,
  explore: (await import("@/app/(tabs)/explore")).default,
  plans: (await import("@/app/(tabs)/plans")).default,
  activity: (await import("@/app/(tabs)/activity")).default,
  me: (await import("@/app/(tabs)/me")).default,
} satisfies Record<string, ComponentType>;

/** The five tabs: the bar's label, the route it opens, and the testID of that route's root screen. */
const TABS_TO_WALK = [
  { label: "Today", route: "tonight", root: "tonight" },
  { label: "Explore", route: "explore", root: "explore" },
  { label: "Plans", route: "plans", root: "plans" },
  { label: "Activity", route: "activity", root: "activity" },
  { label: "Me", route: "me", root: "me" },
] as const;

const seen = { old: [] as string[], v2: [] as string[] };
/** Reads both themes where the screens sit, to show the root mounted both and both follow the phone. */
function ThemeProbe() {
  const old = useOldTheme().name;
  const v2 = useKitV2Theme().name;
  useEffect(() => {
    seen.old.push(old);
    seen.v2.push(v2);
  }, [old, v2]);
  return null;
}

/** A signed-in phone: the fake API behind fetch, and a session saved where the app looks for it on start. */
async function signedInPhone() {
  const hub = hubFake({ newAccount: false });
  const world = b17World();
  const api = world.wrap(hub.fetch);
  const failed: string[] = [];
  const fetchFake = (async (url: string | URL | Request, init?: RequestInit) => {
    const res = await api(String(url instanceof Request ? url.url : url), init);
    if (res.status >= 500) failed.push(`${init?.method ?? "GET"} ${String(url)} -> ${res.status}`);
    return res;
  }) as typeof fetch;
  vi.stubGlobal("fetch", fetchFake);
  const cd = { deviceId: "device-abc-123", fetch: fetchFake, baseUrl: "http://api.test" };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "web", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  await session.startPhone(hub.phone);
  await session.verifyPhone(hub.phone, "123456");
  return { hub, world, failed };
}

async function open(scheme: "light" | "dark") {
  phone.dark = scheme === "dark";
  const fake = await signedInPhone();
  walk.stack = () => (
    <>
      <ThemeProbe />
      <TabsLayout />
    </>
  );
  const crashed = vi.spyOn(console, "error");
  const view = render(<RootLayout />);
  await screen.findByRole("tablist", { name: "Main" });
  // The theme probe and the navigator report from effects, which React may run after the bar is already on the page.
  await waitFor(() => {
    expect(seen.old.length).toBeGreaterThan(0);
    expect(walk.registered.length).toBeGreaterThan(0);
  });
  return { ...fake, view, crashed };
}

/** The bottom bar. Old screens have tab rows of their own (For you / Seen), so every tab query stays inside it. */
const bar = () => within(screen.getByRole("tablist", { name: "Main" }));
const chosen = () => bar().getAllByRole("tab").filter((t) => t.getAttribute("aria-selected") === "true").map((t) => t.getAttribute("aria-label"));
const settle = () => act(async () => void (await new Promise<void>((r) => setTimeout(r, 150))));

beforeEach(() => {
  localStorage.clear();
  walk.navigated.length = 0;
  walk.registered = [];
  seen.old.length = 0;
  seen.v2.length = 0;
  router.push.mockClear();
});
afterEach(() => {
  cleanup();
  walk.stack = null;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each(["light", "dark"] as const)("the shell in %s", (scheme) => {
  it("opens on Today and walks every tab: each old screen draws under the new bar, and none crashes", async () => {
    const app = await open(scheme);

    // Both kits' themes are mounted by the root, and both follow the phone.
    expect(new Set(seen.old)).toEqual(new Set([scheme]));
    expect(new Set(seen.v2)).toEqual(new Set([scheme]));

    // The bar reads the decided labels and the route files keep their names.
    expect(bar().getAllByRole("tab").map((t) => t.getAttribute("aria-label"))).toEqual(["Today", "Explore", "Plans", "Activity", "Me"]);
    expect(walk.registered).toEqual(["tonight", "explore", "plans", "activity", "me"]);

    for (const t of TABS_TO_WALK) {
      fireEvent.click(bar().getByRole("tab", { name: t.label }));
      const root = await screen.findByTestId(t.root);
      await settle();
      expect(chosen()).toEqual([t.label]);
      expect(root.textContent?.length ?? 0).toBeGreaterThan(0);
      // Only this tab's screen is up, and the error boundary has not taken over.
      for (const other of TABS_TO_WALK) if (other.root !== t.root) expect(screen.queryByTestId(other.root)).toBeNull();
      expect(screen.queryByTestId("error-boundary")).toBeNull();
      expect(screen.queryByText("Something went wrong")).toBeNull();
      expect(screen.getByRole("tablist", { name: "Main" })).toBeTruthy();
      // The screens run on the shell's own services: Activity shows this signed-in account's list from the API.
      if (t.root === "activity") expect(await within(root).findByText("Wanjiru pitched Kiko's Kitchen.")).toBeTruthy();
    }
    // Today was already open, so the walk navigated four times, in the bar's order.
    expect(walk.navigated).toEqual(["explore-key", "plans-key", "activity-key", "me-key"]);

    // And back to Today from the last tab.
    fireEvent.click(bar().getByRole("tab", { name: "Today" }));
    await screen.findByTestId("tonight");
    expect(chosen()).toEqual(["Today"]);
    expect(walk.navigated.at(-1)).toBe("tonight-key");

    // No screen threw while drawing (React reports that through console.error) and the fake API never fell over.
    const thrown = app.crashed.mock.calls.map((c) => String(c[0])).filter((m) => /The above error occurred|Uncaught|Error boundary|Cannot read|is not a function|outside ShellProvider/.test(m));
    expect(thrown).toEqual([]);
    expect(app.failed).toEqual([]);
  });

  it("Today shows the Tilly bar at the top; a tap opens Ask and the mic opens Ask by voice", async () => {
    await open(scheme);
    const today = await screen.findByTestId("tonight");
    expect(within(today).getByText(ASK_PLACEHOLDER)).toBeTruthy();
    fireEvent.click(within(today).getByRole("button", { name: ASK_PLACEHOLDER }));
    expect(router.push).toHaveBeenLastCalledWith("/ask");
    const mics = within(today).getAllByRole("button", { name: "Ask by voice" });
    expect(mics).toHaveLength(1);
    fireEvent.click(mics[0]!);
    expect(router.push).toHaveBeenLastCalledWith("/ask?voice=1");
    // The chips under it are untouched (their move to v2 is another row).
    expect(within(today).getByText("Dinner for 6 in Kilimani")).toBeTruthy();
  });
});

describe("the walk's stand-in navigator", () => {
  it("shows nothing for a route with no screen, so a missing route file fails the walk", () => {
    const Missing = walk.screens.nowhere as ReactNode | undefined;
    expect(Missing).toBeUndefined();
    expect(Object.keys(walk.screens).sort()).toEqual(["activity", "explore", "me", "plans", "tonight"]);
  });
});
