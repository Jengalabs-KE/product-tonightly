// Expo's native modules do not load in jsdom. Each is replaced by a small stand-in; tests that care
// about one (the router, permissions) override it with vi.mocked(...).
import { vi } from "vitest";

// Tests run as a marked preview build (__DEV__ is false in vitest); gate tests clear this with vi.stubEnv.
process.env.EXPO_PUBLIC_PREVIEW_BUILD = "1";

// The waiting helpers (waitFor, findBy) give up after 1 second of clock time, which a busy machine can
// spend before the screen has had a turn. 5 seconds, for the whole phone app. The API run has no window.
if (typeof window !== "undefined") (await import("@testing-library/react")).configure({ asyncUtilTimeout: 5000 });

// jsdom has no matchMedia, and Reanimated asks it once about Reduce Motion as it loads: motion on, light.
if (typeof window !== "undefined") window.matchMedia ??= ((media: string) => ({ media, matches: false, onchange: null, addListener: () => undefined, removeListener: () => undefined, addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false })) as typeof window.matchMedia;

/** The route's search params, as `useLocalSearchParams` gives them; tests set and clear keys. */
export const searchParams: Record<string, string> = {};
export const router = { push: vi.fn(), replace: vi.fn(), back: vi.fn(), canGoBack: vi.fn(() => true), canDismiss: vi.fn(() => true), dismissAll: vi.fn(), dismissTo: vi.fn() };

vi.mock("expo-router", async () => {
  const React = await import("react");
  return {
  router,
  useRouter: () => router,
  useLocalSearchParams: () => searchParams,
  useFocusEffect: (fn: () => void | (() => void)) => React.useEffect(fn, [fn]),
  usePathname: () => "/",
  Redirect: ({ href }: { href: string }) => `redirect:${href}`,
  Stack: Object.assign(() => null, { Screen: () => null }),
  Tabs: Object.assign(() => null, { Screen: () => null }),
  };
});
vi.mock("expo-constants", () => ({ default: { expoConfig: { version: "0.0.1" } } }));
vi.mock("expo-crypto", () => ({ randomUUID: () => "11111111-2222-4333-8444-555555555555" }));
vi.mock("expo-secure-store", () => ({ getItemAsync: vi.fn(async () => null), setItemAsync: vi.fn(async () => undefined), deleteItemAsync: vi.fn(async () => undefined) }));
vi.mock("expo-network", () => ({ useNetworkState: () => ({ isConnected: true, isInternetReachable: true }) }));
vi.mock("expo-location", () => ({ requestForegroundPermissionsAsync: vi.fn(async () => ({ granted: true })) }));
vi.mock("expo-contacts", () => ({ requestPermissionsAsync: vi.fn(async () => ({ granted: true })) }));
vi.mock("expo-notifications", () => ({}));
vi.mock("expo-splash-screen", () => ({ preventAutoHideAsync: async () => undefined, hideAsync: async () => undefined }));
