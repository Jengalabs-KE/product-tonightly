/**
 * The frame (pdes03): the floating tab bar's inset, the Plans tab without the party bar, the Screen header, and the
 * cold open (the splash waits for the app, never for a timer, and a failed load still lets it go).
 */
import { act, cleanup, render, screen } from "@testing-library/react";
import { ThemeProvider, themeColors } from "@tonightly/ui-native/v2";
import * as SplashScreen from "expo-splash-screen";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Text } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The phone's safe area (jsdom has none): a home indicator 34 points high.
vi.mock("react-native-safe-area-context", async () => {
  const React = await import("react");
  const insets = { top: 47, left: 0, right: 0, bottom: 34 };
  return {
    useSafeAreaInsets: () => insets,
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
    SafeAreaInsetsContext: React.createContext(insets),
  };
});
vi.mock("expo-splash-screen", () => ({ preventAutoHideAsync: vi.fn(async () => true), hideAsync: vi.fn(async () => undefined), setOptions: vi.fn() }));
vi.mock("@/src/features/plan", () => ({ PlansScreen: () => "plans-screen" }));

const { OnTabProvider, TAB_BAR_HEIGHT, tabBarInset, useTabBarInset } = await import("../frame");
const { Screen, gutterFor } = await import("../Screen");
const { holdSplash, paintWebPage, splashCanHide, useHideSplash } = await import("../coldOpen");
const { ShellProvider } = await import("../Shell");
const { default: PlansTab } = await import("@/app/(tabs)/plans");

const SRC = join(__dirname, "..", "..");
afterEach(() => cleanup());

/** The padding-bottom of the scroll content the Screen drew. */
function contentBottom(container: HTMLElement): number[] {
  return Array.from(container.querySelectorAll<HTMLElement>("*")).map((el) => parseFloat(el.style.paddingBottom)).filter((n) => !Number.isNaN(n));
}

describe("the floating tab bar's inset", () => {
  it("is the bar's height, the safe area and 16", () => {
    expect(tabBarInset(34)).toBe(TAB_BAR_HEIGHT + 34 + 16);
    // No home indicator: the bar keeps its own 25-point gap, so that is the safe area under it.
    expect(tabBarInset(0)).toBe(TAB_BAR_HEIGHT + 25 + 16);
  });

  it("a Screen on a tab ends tab bar + safe area + 16 above the bottom", () => {
    const { container } = render(<ThemeProvider theme="light"><OnTabProvider><Screen><Text>Row</Text></Screen></OnTabProvider></ThemeProvider>);
    expect(contentBottom(container)).toContain(64 + 34 + 16);
  });

  it("a Screen off a tab does not: it ends at the safe area plus 24", () => {
    const { container } = render(<ThemeProvider theme="light"><Screen><Text>Row</Text></Screen></ThemeProvider>);
    const bottoms = contentBottom(container);
    expect(bottoms).toContain(34 + 24);
    expect(bottoms).not.toContain(64 + 34 + 16);
  });

  it("a Screen with a sticky bottom bar on a tab lifts the bar clear of the tab bar", () => {
    const { container } = render(<ThemeProvider theme="light"><OnTabProvider><Screen bottom={<Text>Act</Text>}><Text>Row</Text></Screen></OnTabProvider></ThemeProvider>);
    expect(contentBottom(container)).toContain(64 + 34 + 16 + 12);
  });

  it("the hook gives features the same number on a tab, and 0 off one", () => {
    const seen: number[] = [];
    function Probe() {
      seen.push(useTabBarInset());
      return null;
    }
    render(<><OnTabProvider><Probe /></OnTabProvider><Probe /></>);
    expect(seen).toEqual([64 + 34 + 16, 0]);
  });

  it("the gutter is 16, and 20 from 430 points wide", () => {
    expect(gutterFor(320)).toBe(16);
    expect(gutterFor(393)).toBe(16);
    expect(gutterFor(430)).toBe(20);
  });
});

describe("the Plans tab", () => {
  it("has no party bar: no host-a-party or your-parties button", () => {
    const { container } = render(<ThemeProvider theme="light"><PlansTab /></ThemeProvider>);
    expect(container.textContent).toBe("plans-screen");
    expect(screen.queryByTestId("host-a-party")).toBeNull();
    expect(screen.queryByTestId("your-parties")).toBeNull();
    const src = readFileSync(join(SRC, "..", "app", "(tabs)", "plans.tsx"), "utf8");
    expect(src).not.toMatch(/host-a-party|your-parties|@tonightly\/ui-native"/);
  });
});

describe("the Screen header", () => {
  it("shows the large title, and at most two buttons on the right", () => {
    render(
      <ThemeProvider theme="light">
        <Screen header={{ title: "Plans", right: ["one", "two", "three"].map((l) => ({ icon: "plus" as const, label: l, onPress: () => undefined })) }}>
          <Text>Row</Text>
        </Screen>
      </ThemeProvider>,
    );
    expect(screen.getAllByText("Plans").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("heading", { name: "Plans" })).toBeTruthy();
    expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["one", "two"]);
  });
});

describe("cold open", () => {
  beforeEach(() => {
    vi.mocked(SplashScreen.hideAsync).mockClear();
    vi.useFakeTimers();
    holdSplash();
  });
  afterEach(() => vi.useRealTimers());

  it.each([
    [{ fonts: "loading", shell: "booting" }, false],
    [{ fonts: "loaded", shell: "booting" }, false],
    [{ fonts: "loading", shell: "ready" }, false],
    [{ fonts: "loaded", shell: "ready" }, true],
    [{ fonts: "failed", shell: "ready" }, true],
    [{ fonts: "loaded", shell: "failed" }, true],
    [{ fonts: "failed", shell: "failed" }, true],
  ] as const)("hides when %o: %s", (state, hides) => {
    expect(splashCanHide(state)).toBe(hides);
  });

  function Host({ ready }: { ready: boolean }) {
    useHideSplash(ready);
    return null;
  }

  it("holds the splash while the app is not ready, however long it takes: no fixed timer", () => {
    render(<Host ready={false} />);
    act(() => void vi.advanceTimersByTime(60_000));
    expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
  });

  it("hides once, on the frame after the app is ready", () => {
    const { rerender } = render(<Host ready={false} />);
    rerender(<Host ready />);
    act(() => void vi.advanceTimersByTime(50));
    expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
    rerender(<Host ready={false} />);
    rerender(<Host ready />);
    act(() => void vi.advanceTimersByTime(50));
    expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
  });

  it("web: paints the page colour before anything draws, light or dark", () => {
    const fake = { documentElement: { style: { backgroundColor: "" } }, body: { style: { backgroundColor: "" } } };
    paintWebPage(fake, true);
    expect(fake.documentElement.style.backgroundColor).toBe(themeColors.dark.bg);
    expect(fake.body.style.backgroundColor).toBe(themeColors.dark.bg);
    paintWebPage(fake, false);
    expect(fake.body.style.backgroundColor).toBe(themeColors.light.bg);
    // holdSplash ran in beforeEach, in jsdom (web): the real page has the light page colour.
    expect(document.documentElement.style.backgroundColor).not.toBe("");
  });

  describe("web page template (public/index.html)", () => {
    const html = readFileSync(join(SRC, "..", "public", "index.html"), "utf8");
    const head = html.slice(html.indexOf("<head>"), html.indexOf("</head>"));
    const hex = (s: string) => s.toLowerCase();

    it("paints the light page colour by default and the dark one under prefers-color-scheme: dark, in <head>", () => {
      const style = /<style id="page-colour">([\s\S]*?)<\/style>/.exec(head)?.[1] ?? "";
      const lightRule = /html,\s*body\s*\{\s*background-color:\s*(#[0-9a-fA-F]{6});/.exec(style);
      const darkRule = /@media \(prefers-color-scheme: dark\)\s*\{\s*html,\s*body\s*\{\s*background-color:\s*(#[0-9a-fA-F]{6});/.exec(style);
      expect(hex(lightRule?.[1] ?? "")).toBe(hex(themeColors.light.bg));
      expect(hex(darkRule?.[1] ?? "")).toBe(hex(themeColors.dark.bg));
      // The light rule comes before the dark media rule, so dark wins only when asked.
      expect(style.indexOf(lightRule![0])).toBeLessThan(style.indexOf("@media"));
    });

    it("holds both theme-color metas, viewport-fit=cover, the title placeholder and the root", () => {
      expect(head).toContain(`<meta name="theme-color" media="(prefers-color-scheme: light)" content="${themeColors.light.bg}"`);
      expect(head).toContain(`<meta name="theme-color" media="(prefers-color-scheme: dark)" content="${themeColors.dark.bg}"`);
      expect(head).toContain("viewport-fit=cover");
      expect(head).toContain("%WEB_TITLE%");
      expect(html).toContain('lang="%LANG_ISO_CODE%"');
      expect(html).toContain('<div id="root"></div>');
    });
  });

  it("asks for the 180 ms cross-fade", () => {
    expect(SplashScreen.setOptions).toHaveBeenCalledWith({ duration: 180, fade: true });
  });

  it("a failed load still lets the splash go: the services fail even on memory, and the error screen shows", async () => {
    vi.useRealTimers();
    const failed = vi.fn();
    const boot = vi.fn(async () => {
      throw new Error("keychain");
    });
    render(
      <ThemeProvider theme="light">
        <ShellProvider boot={boot} onFailed={failed}><Text>app</Text></ShellProvider>
      </ThemeProvider>,
    );
    await screen.findByTestId("error-boundary");
    expect(boot).toHaveBeenCalledTimes(2);
    expect(failed).toHaveBeenCalledTimes(1);
    expect(splashCanHide({ fonts: "loaded", shell: "failed" })).toBe(true);
  });

  it("the root layout waits on readiness, not on a timer", () => {
    for (const f of ["shell/RootLayout.tsx", "shell/coldOpen.ts"]) {
      const src = readFileSync(join(SRC, f), "utf8");
      expect(src).not.toMatch(/setTimeout|setInterval/);
    }
    expect(readFileSync(join(SRC, "shell/RootLayout.tsx"), "utf8")).toMatch(/useHideSplash\(splashCanHide\(/);
  });
});
