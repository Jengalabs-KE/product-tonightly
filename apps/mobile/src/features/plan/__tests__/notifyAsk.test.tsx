// The push token and the notifications answer: turning notifications off deletes the token on the server,
// so a phone whose person said yes registers it again. Every name is made up.
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NotifyAsk } from "../ui/NotifyAsk";
import { planHarness } from "./harness";

vi.mock("expo-network", () => ({ useNetworkState: () => ({ isConnected: true, isInternetReachable: true }) }));
vi.mock("expo-crypto", () => ({ randomUUID: () => "11111111-2222-4333-8444-555555555555", CryptoDigestAlgorithm: { SHA256: "SHA-256" }, digestStringAsync: async (_a: string, t: string) => `sha(${t})` }));
vi.mock("expo-contacts", () => ({ Fields: {} }));
vi.mock("expo-location", () => ({ Accuracy: { Balanced: 3 } }));
vi.mock("expo-notifications", () => ({}));

afterEach(cleanup);

const TOKEN = "ExponentPushToken[made-up-0001]";

async function open(answered: boolean | null) {
  const h = await planHarness();
  if (answered !== null) await h.client.call("recordConsent", { body: { type: "notifications", granted: answered, wordingVersion: "c-not-1", surface: "web.privacy" } });
  const push = { request: vi.fn(async () => TOKEN) };
  const reads = () => h.api.calls.filter((c) => c.path === "/me/consents" && c.method === "GET").length;
  render(h.wrap(<NotifyAsk push={push} surface="plan_join" />));
  await waitFor(() => expect(reads()).toBeGreaterThan(0));
  await new Promise((r) => setTimeout(r, 50));
  return { h, push };
}

describe("NotifyAsk", () => {
  it("a yes on record: no ask, and the token is registered again", async () => {
    const { h } = await open(true);
    await waitFor(() => expect(h.api.writes("/me/devices").map((c) => c.body)).toEqual([expect.objectContaining({ pushToken: TOKEN })]));
    expect(screen.queryByTestId("consent-notifications-yes")).toBeNull();
  });

  it("a no on record: no ask, no phone pop-up, nothing registered", async () => {
    const { h, push } = await open(false);
    expect(push.request).not.toHaveBeenCalled();
    expect(h.api.writes("/me/devices")).toHaveLength(0);
    expect(screen.queryByTestId("consent-notifications-yes")).toBeNull();
  });

  it("not answered yet: our ask shows first, and nothing is registered before a yes", async () => {
    const { h, push } = await open(null);
    expect(await screen.findByTestId("consent-notifications-yes")).toBeTruthy();
    expect(push.request).not.toHaveBeenCalled();
    expect(h.api.writes("/me/devices")).toHaveLength(0);
  });
});
