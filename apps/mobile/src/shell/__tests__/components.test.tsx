import { fireEvent, render, screen } from "@testing-library/react";
import { TabBar, ThemeProvider } from "@tonightly/ui-native";
import * as Network from "expo-network";
import { useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "../ErrorBoundary";
import { OfflineBanner, useOffline } from "../OfflineBanner";
import { StubScreen } from "../StubScreen";
import { APP_TABS } from "../tabs";

const metrics = { frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = (ui: React.ReactNode, theme: "light" | "dark" = "light") => (
  <SafeAreaProvider initialMetrics={metrics}>
    <ThemeProvider theme={theme} fonts="system">{ui}</ThemeProvider>
  </SafeAreaProvider>
);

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
    expect(screen.getByText("Something went wrong")).toBeTruthy();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Go to Tonight" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByText("fine")).toBeTruthy();
    spy.mockRestore();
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

  it("five tabs from the build plan, each a named tab", () => {
    expect(APP_TABS.map((t) => t.label)).toEqual(["Tonight", "Explore", "Plan", "Activity", "Me"]);
    const onChange = vi.fn();
    render(wrap(<TabBar items={APP_TABS} active="tonight" onChange={onChange} />));
    expect(screen.getAllByRole("tab")).toHaveLength(5);
    fireEvent.click(screen.getByRole("tab", { name: "Activity" }));
    expect(onChange).toHaveBeenCalledWith("activity");
  });

  it("a stub names the workstream that builds the screen", () => {
    render(wrap(<StubScreen title="Vote" owner="B14" back />));
    expect(screen.getByText("Built in B14.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Go back" })).toBeTruthy();
  });
});
