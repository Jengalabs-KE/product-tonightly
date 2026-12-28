/**
 * What a person takes back counts at once: several withdrawals go out together, a page asked for before a block adds
 * nobody, and nothing is said as saved, off or deleted before the server has it. Made-up people only.
 */
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { aiAnswer, C_AI } from "../../ask/aiConsent";
import { useAiGate } from "../../ask/useAiGate";
import { HubLocationProvider, useHubLocation, type DeviceLocation } from "../../explore/hub/location";
import { PermissionsPage } from "../../settings/Privacy";
import { usePersonalisation } from "../../tonight/picks/usePersonalised";
import { choose } from "../data/choices";
import { b17Harness } from "./harness";

vi.setConfig({ testTimeout: 20_000 });
type H = Awaited<ReturnType<typeof b17Harness>>;
const press = (el: HTMLElement) => fireEvent.click(el);
const calm = (ms = 40) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const open = (h: H, ui: ReactNode) => render(h.wrap(ui));
const yes = (h: H, type: string) => h.deps.api.call("recordConsent", { body: { type: type as never, granted: true, wordingVersion: "v-test", surface: "ios.onboarding" } });
const CONSENT = "POST /me/consents";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("several permissions taken back in a row", () => {
  it("each goes out in its own tap, without waiting for the one before", async () => {
    const h = await b17Harness();
    await yes(h, "location");
    await yes(h, "notifications");
    open(h, <PermissionsPage />);
    await screen.findByTestId("perm-location-off");
    h.api.calls.length = 0;
    const first = h.hold(CONSENT);
    press(screen.getByTestId("perm-location-off"));
    press(screen.getByTestId("perm-notifications-off"));
    await calm();
    const sent = () => h.api.calls.filter((c) => c.method === "POST" && c.path === "/me/consents").map((c) => (c.body as { type: string }).type);
    expect(sent()).toEqual(["notifications"]);
    first.answer();
    await waitFor(() => expect(sent()).toEqual(["notifications", "location"]));
  });
});

/** A withdrawal as Settings sends it, held on its way until the test answers. */
function takeBack(h: H, type: string) {
  const send = h.hold(CONSENT);
  act(() => void choose({
    about: "consent", field: type, value: false, what: "a permission", queue: type, unsure: true,
    run: async () => (await h.deps.api.call("recordConsent", { body: { type: type as never, granted: false, wordingVersion: "v-test", surface: "ios.settings" } })).consent,
  }));
  return send;
}
const inside = (h: H, ui?: (children: ReactNode) => ReactNode) => ({ wrapper: ({ children }: { children: ReactNode }) => h.wrap(ui ? ui(children) : children) });
const phone: DeviceLocation = { allowed: async () => true, ask: async () => true, current: async () => ({ lat: -1.264, lng: 36.803 }) };

describe("a permission on its way off is not used", () => {
  it("Explore stops measuring from the phone at once, and stays off when it is saved", async () => {
    const h = await b17Harness();
    await yes(h, "location");
    const { result } = renderHook(() => useHubLocation(), inside(h, (c) => <HubLocationProvider device={phone}>{c}</HubLocationProvider>));
    await waitFor(() => expect(result.current.state.kind).toBe("device"));
    const send = takeBack(h, "location");
    expect(result.current.state.kind).not.toBe("device");
    expect(result.current.where).toEqual({});
    expect(result.current.canUseDevice).toBe(false);
    await act(async () => result.current.locateMe());
    await calm();
    expect(result.current.state.kind).not.toBe("device");
    send.answer();
    await calm();
    expect(result.current.consent).toBe("no");
    expect(result.current.where).toEqual({});
  });

  it("Explore measures from the phone again when the withdrawal is refused", async () => {
    const h = await b17Harness();
    await yes(h, "location");
    const { result } = renderHook(() => useHubLocation(), inside(h, (c) => <HubLocationProvider device={phone}>{c}</HubLocationProvider>));
    await waitFor(() => expect(result.current.state.kind).toBe("device"));
    const send = takeBack(h, "location");
    await calm();
    send.refuse();
    await waitFor(() => expect(result.current.state.kind).toBe("device"));
  });

  it("the picks are off from the tap, on the tab that stays in view", async () => {
    const h = await b17Harness();
    await yes(h, "personalisation");
    const { result } = renderHook(() => usePersonalisation(), inside(h));
    await waitFor(() => expect(result.current).toBe("on"));
    const send = takeBack(h, "personalisation");
    expect(result.current).toBe("off");
    send.answer();
    await calm();
    expect(result.current).toBe("off");
  });

  const answerOf = (h: H) => aiAnswer({ kv: h.kv, who: "x", api: h.deps.api });
  it("Tilly reads no while it is on its way, and from a read that set out before it was saved", async () => {
    const h = await b17Harness();
    await h.deps.api.call("recordConsent", { body: { type: "ai_assistant", granted: true, wordingVersion: C_AI.version, surface: "ios.ask" } });
    const early = h.hold("GET /me/consents");
    const before = answerOf(h);
    const send = takeBack(h, "ai_assistant");
    expect(await answerOf(h)).toBe("no");
    send.answer();
    await calm();
    early.answer({ consents: [{ type: "ai_assistant", granted: true, wordingVersion: C_AI.version, surface: "ios.ask", at: new Date().toISOString() }] });
    expect(await before).toBe("no");
  });

  it("a Tilly page that stays open asks again instead of sending", async () => {
    const h = await b17Harness();
    await h.deps.api.call("recordConsent", { body: { type: "ai_assistant", granted: true, wordingVersion: C_AI.version, surface: "ios.ask" } });
    const sent = vi.fn();
    function Ask() {
      const gate = useAiGate("ask");
      return <><button onClick={() => gate.run(sent)}>send</button>{gate.card}</>;
    }
    open(h, <Ask />);
    await calm();
    press(screen.getByText("send"));
    expect(sent).toHaveBeenCalledTimes(1);
    const send = takeBack(h, "ai_assistant");
    press(screen.getByText("send"));
    expect(sent).toHaveBeenCalledTimes(1);
    expect(screen.getByText(C_AI.title)).toBeTruthy();
    send.answer();
    await calm();
    press(screen.getByText("send"));
    expect(sent).toHaveBeenCalledTimes(1);
  });
});
