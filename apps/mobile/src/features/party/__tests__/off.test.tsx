// EXPO_PUBLIC_PARTIES off, the default: a typed party address opens the ordinary "We can't find that page",
// and no other screen leads to one.
import { cleanup, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@tonightly/ui-native";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import NewPartyRoute from "@/app/party/new";
import PartyRoute from "@/app/party/[planId]";
import PartiesRoute from "@/app/parties";
import { feedbackScreen } from "@/src/features/feedback/screen";
import { NOT_FOUND } from "@/src/shell/NotFound";
import { safeSystemPath } from "@/src/shell/links";

const ID = "3f2b8c1e-5d4a-4e6b-9c7d-1a2b3c4d5e6f";
vi.mock("expo-router", async () => {
  const { router } = await import("@/src/shell/__tests__/setup");
  return { router, useRouter: () => router, useLocalSearchParams: () => ({ planId: ID }), usePathname: () => "/", useFocusEffect: () => undefined, Stack: Object.assign(() => null, { Screen: () => null }) };
});
// The party screens need the app around them; here they only say which one opened.
vi.mock("../screens/NewParty", () => ({ NewPartyScreen: () => "host a party" }));
vi.mock("../screens/Party", () => ({ PartyScreen: () => "one party" }));
vi.mock("../screens/Parties", () => ({ PartiesScreen: () => "your parties", NEW_PARTY_PATH: "/party/new" }));

const show = (Route: () => React.ReactNode) => render(
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    <ThemeProvider theme="light" fonts="system"><Route /></ThemeProvider>
  </SafeAreaProvider>,
).container;

const ROUTES = [["/party/new", NewPartyRoute, "host a party"], [`/party/${ID}`, PartyRoute, "one party"], ["/parties", PartiesRoute, "your parties"]] as const;

afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

describe.each([undefined, "", "off", "1", "true"])("EXPO_PUBLIC_PARTIES=%s", (value) => {
  beforeEach(() => void vi.stubEnv("EXPO_PUBLIC_PARTIES", value));

  it.each(ROUTES)("%s is the ordinary not-found page", (path, Route) => {
    // A link typed or tapped on the phone reaches the same page as in the web build.
    expect(safeSystemPath(`tonightly:/${path}`)).toBe(path);
    const words = show(Route).textContent ?? "";
    expect(screen.getByTestId("not-found")).toBeTruthy();
    expect(words).toContain(NOT_FOUND.title);
    expect(words).not.toMatch(/part(y|ies)/i);
    expect(feedbackScreen(path)).toBe("other");
  });
});

it.each(ROUTES)("with the setting on, %s opens its screen", (path, Route, words) => {
  vi.stubEnv("EXPO_PUBLIC_PARTIES", "on");
  expect(show(Route).textContent).toBe(words);
  expect(feedbackScreen(path)).toBe("party");
});

it("no screen outside the party screens leads to a party", () => {
  const app = resolve(__dirname, "../../../..");
  const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return ["__tests__", "dev", "node_modules"].includes(n) ? [] : files(p);
    return /\.tsx?$/.test(n) ? [p] : [];
  });
  const leading = [...files(join(app, "app")), ...files(join(app, "src"))]
    .filter((f) => /["'`]\/part(y|ies)\b/.test(readFileSync(f, "utf8")))
    .map((f) => relative(app, f).split(sep).join("/"));
  // links.ts only reads a typed or tapped link; the screen it names is closed by the setting.
  expect(leading.filter((f) => !f.startsWith("src/features/party/")).sort()).toEqual(["src/features/feedback/screen.ts", "src/shell/links.ts"]);
});
