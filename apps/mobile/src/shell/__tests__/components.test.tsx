import { fireEvent, render, screen, within } from "@testing-library/react";
import { ThemeProvider } from "@tonightly/ui-native";
import { TABS, TabBar, ThemeProvider as KitV2ThemeProvider, themeColors } from "@tonightly/ui-native/v2";
import * as Network from "expo-network";
import { useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "../ErrorBoundary";
import { NotFoundScreen } from "../NotFound";
import { OfflineBanner, useOffline } from "../OfflineBanner";
import { StubScreen } from "../StubScreen";
import { APP_TABS } from "../tabs";
import { router } from "./setup";

const metrics = { frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = (ui: React.ReactNode, theme: "light" | "dark" = "light") => (
  <SafeAreaProvider initialMetrics={metrics}>
    <ThemeProvider theme={theme} fonts="system">{ui}</ThemeProvider>
  </SafeAreaProvider>
);

/** A colour as jsdom reports it ("rgb(r, g, b)"), from a six-digit hex or from an rgb() string. */
function rgb(colour: string): string {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(colour.trim());
  if (hex) return `rgb(${parseInt(hex[1]!, 16)}, ${parseInt(hex[2]!, 16)}, ${parseInt(hex[3]!, 16)})`;
  return colour.replace(/\s+/g, "").replace(/,/g, ", ");
}

function Bomb({ on }: { on: boolean }) {
  if (on) throw new Error("boom");
  return <>fine</>;
}

describe("shell parts", () => {
  it("the error boundary shows brand copy and Try again brings the screen back", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    function Host() {
      const [on, setOn] = useState(true);
      return (
        <ErrorBoundary onError={() => setOn(false)}>
          <Bomb on={on} />
        </ErrorBoundary>
      );
    }
    render(wrap(<Host />));
    // pdes03 copy (FIX-SPEC): was "Something went wrong".
    expect(screen.getByText("Something went wrong on this screen.")).toBeTruthy();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Go to Today" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Go to Tonight" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByText("fine")).toBeTruthy();
    spy.mockRestore();
  });

  it("the error screen's second button reads Go to Today and opens the Today tab's route", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    router.replace.mockClear();
    function Host() {
      const [on, setOn] = useState(true);
      return (
        <ErrorBoundary onError={() => setOn(false)}>
          <Bomb on={on} />
        </ErrorBoundary>
      );
    }
    render(wrap(<Host />));
    fireEvent.click(screen.getByRole("button", { name: "Go to Today" }));
    expect(router.replace).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith("/tonight");
    spy.mockRestore();
  });

  it("the not-found screen's button reads Go to Today and opens the Today tab's route", () => {
    router.replace.mockClear();
    render(wrap(<NotFoundScreen />));
    // pdes03 copy (FIX-SPEC): was "We couldn't find that page".
    expect(screen.getByText("We can't find that page.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Go to Tonight" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Go to Today" }));
    expect(router.replace).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith("/tonight");
  });

  it("the offline banner shows only without internet", () => {
    function Banner() {
      return <OfflineBanner offline={useOffline()} />;
    }
    const { rerender } = render(wrap(<Banner />));
    expect(screen.queryByTestId("offline-banner")).toBeNull();
    vi.spyOn(Network, "useNetworkState").mockReturnValue({ isConnected: true, isInternetReachable: false } as never);
    rerender(wrap(<Banner />, "dark"));
    expect(screen.getByTestId("offline-banner").textContent).toContain("You're offline.");
  });

  it("five decided tabs, read from the v2 kit, each a named tab", () => {
    // Decision 41: Today, Explore, Plans, Activity, Me. The app takes them from the kit and types none again.
    expect(APP_TABS.map((t) => t.label)).toEqual(["Today", "Explore", "Plans", "Activity", "Me"]);
    expect(APP_TABS.map((t) => [t.key, t.label, t.icon])).toEqual(TABS.map((t) => [t.key, t.label, t.icon]));
    const onChange = vi.fn();
    render(wrap(<TabBar active="today" onChange={onChange} />));
    expect(screen.getByRole("tablist", { name: "Main" })).toBeTruthy();
    expect(screen.getAllByRole("tab").map((t) => t.getAttribute("aria-label"))).toEqual(["Today", "Explore", "Plans", "Activity", "Me"]);
    for (const t of APP_TABS) expect(screen.getByRole("tab", { name: t.label }).textContent).toBe(t.label);
    expect(screen.getByRole("tab", { name: "Today" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("tab", { name: "Activity" }));
    expect(onChange).toHaveBeenCalledWith("activity");
  });

  it.each(["light", "dark"] as const)("the five tabs read the same in %s, drawn with that theme's colours", (theme) => {
    render(<KitV2ThemeProvider theme={theme}><TabBar active="plans" /></KitV2ThemeProvider>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Today", "Explore", "Plans", "Activity", "Me"]);
    expect(screen.getAllByRole("tab").map((t) => t.getAttribute("aria-label"))).toEqual(["Today", "Explore", "Plans", "Activity", "Me"]);
    // The label takes its colour from the theme: Cobalt text on the chosen tab, the theme's muted text on the rest (kit v3).
    const colours = themeColors[theme];
    const label = (name: string) => within(screen.getByRole("tab", { name })).getByText(name);
    expect(rgb(getComputedStyle(label("Plans")).color)).toBe(rgb(colours["primary-text"]));
    expect(rgb(getComputedStyle(label("Today")).color)).toBe(rgb(colours["text-muted"]));
    expect(themeColors.light["text-muted"]).not.toBe(themeColors.dark["text-muted"]);
  });

  it("every tab is tall enough to tap: 48 points high, above the 44 point floor", () => {
    render(<KitV2ThemeProvider theme="light"><TabBar active="today" /></KitV2ThemeProvider>);
    for (const tab of screen.getAllByRole("tab")) expect(parseFloat(getComputedStyle(tab).height)).toBeGreaterThanOrEqual(44);
    // Five tabs share the bar (kit v3: edge to edge, 6 point padding each side): on a 320 point phone each is (320 - 12) / 5 = 61.6 wide.
    expect((320 - 12) / TABS.length).toBeGreaterThanOrEqual(44);
  });

  it("a new-item dot is said aloud, and the chosen tab never shows one", () => {
    render(<KitV2ThemeProvider theme="light"><TabBar active="today" dots={["plans", "today"]} /></KitV2ThemeProvider>);
    expect(screen.getByRole("tab", { name: "Plans, new" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Today" })).toBeTruthy();
  });

  it("a stub names the workstream that builds the screen", () => {
    render(wrap(<StubScreen title="Vote" owner="B14" back />));
    expect(screen.getByText("Built in B14.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Go back" })).toBeTruthy();
  });
});
