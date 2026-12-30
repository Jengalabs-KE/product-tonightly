// The offline words only when the phone is offline, and and one line on what is safe (F19; Today, Explore, search).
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
  it("with the phone online, says what happened and what is safe, not that the person is offline or that a vote was just saved", () => {
    const retry = show();
    expect(screen.getByText("We couldn't load this")).toBeTruthy();
    expect(screen.getByText("We can't reach Plansy right now.")).toBeTruthy();
    expect(screen.getByText("Your votes and plans are safe.")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/offline|vote is saved|saved your vote/i);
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
