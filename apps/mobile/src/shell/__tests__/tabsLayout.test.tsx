// The tab layout with a stand-in for expo-router's Tabs that calls the `tabBar` prop the way the
// real navigator does (state, emitter, navigateToTab), so presses can be followed end to end.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
<<<<<<< HEAD
=======
import { ThemeProvider } from "@tonightly/ui-native";
>>>>>>> origin/main
import { ThemeProvider as KitV2ThemeProvider, themeColors } from "@tonightly/ui-native/v2";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type FakeRoute = { key: string; name: string };
const nav = vi.hoisted(() => ({
  state: { index: 0, routes: [] as { key: string; name: string }[] },
  prevent: false,
  emit: null as unknown as ReturnType<typeof import("vitest").vi.fn>,
  navigateToTab: null as unknown as ReturnType<typeof import("vitest").vi.fn>,
  screens: [] as { name: string; options?: { title?: string } }[],
  screenOptions: null as unknown,
}));

vi.mock("expo-router", async () => {
  const React = await import("react");
  type TabBarArgs = { state: typeof nav.state; emitter: { emit: typeof nav.emit }; navigateToTab: typeof nav.navigateToTab };
  function Tabs(props: { tabBar: (a: TabBarArgs) => React.ReactNode; screenOptions?: unknown; children?: React.ReactNode }) {
    nav.screens = React.Children.toArray(props.children).map((c) => (c as React.ReactElement<{ name: string; options?: { title?: string } }>).props);
    nav.screenOptions = props.screenOptions;
    return <>{props.tabBar({ state: nav.state, emitter: { emit: nav.emit }, navigateToTab: nav.navigateToTab })}</>;
  }
  return { Tabs: Object.assign(Tabs, { Screen: () => null }) };
});

// The phone's safe area (jsdom has none): the home indicator's height, set per test.
const safe = vi.hoisted(() => ({ bottom: 0 }));
vi.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: safe.bottom }) }));

const { TabsLayout } = await import("../TabsLayout");

const ROUTES: FakeRoute[] = ["tonight", "explore", "plans", "activity", "me"].map((name) => ({ key: `${name}-k1`, name }));

function show(active: string, routes: FakeRoute[] = ROUTES) {
  nav.state = { index: Math.max(0, routes.findIndex((r) => r.name === active)), routes };
  return render(<KitV2ThemeProvider theme="light"><TabsLayout /></KitV2ThemeProvider>);
}
const tab = (name: string) => screen.getByRole("tab", { name });
const selected = () => screen.getAllByRole("tab").filter((t) => t.getAttribute("aria-selected") === "true").map((t) => t.getAttribute("aria-label"));

beforeEach(() => {
  safe.bottom = 0;
  nav.prevent = false;
  nav.emit = vi.fn(() => ({ defaultPrevented: nav.prevent }));
  nav.navigateToTab = vi.fn();
});
afterEach(() => cleanup());

describe("the tab layout", () => {
  it("registers the five route files under their own names, titled with the kit's labels", () => {
    show("tonight");
    expect(nav.screens.map((s) => s.name)).toEqual(["tonight", "explore", "plans", "activity", "me"]);
    expect(nav.screens.map((s) => s.options?.title)).toEqual(["Today", "Explore", "Plans", "Activity", "Me"]);
  });

<<<<<<< HEAD
  it.each(["light", "dark"] as const)("hides the navigator's own header and paints each scene in the v2 kit's %s page colour", (theme) => {
    nav.state = { index: 0, routes: ROUTES };
    render(<KitV2ThemeProvider theme={theme}><TabsLayout /></KitV2ThemeProvider>);
=======
  // pdes03: the shell is on kit v2, so a scene takes the v2 page colour (was the old kit's).
  it.each(["light", "dark"] as const)("hides the navigator's own header and paints each scene in the v2 kit's %s page colour", (theme) => {
    nav.state = { index: 0, routes: ROUTES };
    render(
      <ThemeProvider theme={theme} fonts="system">
        <KitV2ThemeProvider theme={theme}><TabsLayout /></KitV2ThemeProvider>
      </ThemeProvider>,
    );
>>>>>>> origin/main
    expect(nav.screenOptions).toEqual({ headerShown: false, sceneStyle: { backgroundColor: themeColors[theme].bg } });
    expect(themeColors.light.bg).not.toBe(themeColors.dark.bg);
  });

  it("draws the kit's bar with five named tabs and marks the tab of the open route", () => {
    show("tonight");
    expect(screen.getAllByRole("tab").map((t) => t.getAttribute("aria-label"))).toEqual(["Today", "Explore", "Plans", "Activity", "Me"]);
    expect(selected()).toEqual(["Today"]);
    cleanup();
    show("plans");
    expect(selected()).toEqual(["Plans"]);
    cleanup();
    show("me");
    expect(selected()).toEqual(["Me"]);
  });

  it.each([["Explore", "explore"], ["Plans", "plans"], ["Activity", "activity"], ["Me", "me"]])("pressing %s tells the screen and opens the %s route", (label, route) => {
    show("tonight");
    fireEvent.click(tab(label));
    expect(nav.emit).toHaveBeenCalledTimes(1);
    expect(nav.emit).toHaveBeenCalledWith({ type: "tabPress", target: `${route}-k1`, canPreventDefault: true });
    expect(nav.navigateToTab).toHaveBeenCalledTimes(1);
    expect(nav.navigateToTab).toHaveBeenCalledWith(`${route}-k1`);
  });

  it("pressing Today from another tab opens the tonight route", () => {
    show("activity");
    fireEvent.click(tab("Today"));
    expect(nav.emit).toHaveBeenCalledWith({ type: "tabPress", target: "tonight-k1", canPreventDefault: true });
    expect(nav.navigateToTab).toHaveBeenCalledWith("tonight-k1");
  });

  it.each([["Today", "tonight"], ["Plans", "plans"]])("pressing the open tab (%s) still sends tabPress, and does not navigate again", (label, route) => {
    show(route);
    fireEvent.click(tab(label));
    fireEvent.click(tab(label));
    expect(nav.emit).toHaveBeenCalledTimes(2);
    expect(nav.emit).toHaveBeenLastCalledWith({ type: "tabPress", target: `${route}-k1`, canPreventDefault: true });
    expect(nav.navigateToTab).not.toHaveBeenCalled();
  });

  it("a screen that handles the press itself stops the navigation", () => {
    show("tonight");
    nav.prevent = true;
    fireEvent.click(tab("Explore"));
    expect(nav.emit).toHaveBeenCalledTimes(1);
    expect(nav.navigateToTab).not.toHaveBeenCalled();
  });

  it("a route the navigator does not have is left alone: no event, no navigation", () => {
    show("tonight", ROUTES.filter((r) => r.name !== "activity"));
    fireEvent.click(tab("Activity"));
    expect(nav.emit).not.toHaveBeenCalled();
    expect(nav.navigateToTab).not.toHaveBeenCalled();
  });

  it("an open route that is no tab shows Today as chosen, and Today still opens", () => {
    show("seen", [{ key: "seen-k1", name: "seen" }, ...ROUTES]);
    expect(selected()).toEqual(["Today"]);
    fireEvent.click(tab("Today"));
    expect(nav.navigateToTab).toHaveBeenCalledWith("tonight-k1");
  });

  it("floats over the page; Today and Explore (own scroll views) still stop above it until they take the inset", () => {
    safe.bottom = 34;
    show("tonight");
    expect(screen.getByTestId("tab-bar").style.position).toBe("absolute");
    const pad = Object.fromEntries(nav.screens.map((s) => [s.name, (s.options as { sceneStyle?: { paddingBottom?: number } }).sceneStyle?.paddingBottom]));
    expect(pad).toEqual({ tonight: 64 + 34, explore: 64 + 34, plans: undefined, activity: undefined, me: undefined });
  });

  it("keeps clear of the home indicator: the bar's bottom gap is the safe area when that is larger", () => {
    const gap = () => parseFloat(getComputedStyle(screen.getByRole("tablist")).marginBottom);
    safe.bottom = 34;
    show("tonight");
    expect(gap()).toBe(34);
    cleanup();
    safe.bottom = 0;
    show("tonight");
    expect(gap()).toBe(25);
  });
});
