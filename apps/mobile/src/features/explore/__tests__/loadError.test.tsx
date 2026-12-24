// The offline words only when the phone is offline, and never a line about a vote (Today, Explore, search).
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ApiCallError } from "@tonightly/contracts";
import { ThemeProvider } from "@tonightly/ui-native";
import { ThemeProvider as KitV2ThemeProvider } from "@tonightly/ui-native/v2";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoadError } from "../components/Parts";

const net = vi.hoisted(() => ({ isConnected: true, isInternetReachable: true }));
vi.mock("expo-network", () => ({ useNetworkState: () => ({ ...net }) }));

afterEach(() => {
  cleanup();
  net.isConnected = true;
  net.isInternetReachable = true;
});

const show = (onRetry = vi.fn()) => {
  render(<ThemeProvider theme="light" fonts="system"><KitV2ThemeProvider theme="light"><LoadError error={new ApiCallError(0, "network", "failed")} onRetry={onRetry} /></KitV2ThemeProvider></ThemeProvider>);
  return onRetry;
};

describe("a load that could not reach us", () => {
  it("with the phone online, does not say the person is offline or that a vote is saved", () => {
    const retry = show();
    expect(screen.getByText("We can't load this right now. Try again.")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/offline|vote/i);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("with the phone offline, says so, with no line about a vote", () => {
    net.isConnected = false;
    net.isInternetReachable = false;
    show();
    expect(document.body.textContent).toMatch(/You're offline/);
    expect(document.body.textContent).not.toMatch(/vote/i);
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
