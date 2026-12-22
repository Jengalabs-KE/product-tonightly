/** pb3d: Back remembers where you came from, and Android's back button goes up one step (and leaves the home to the app). */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@tonightly/ui-native/v2";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hw = vi.hoisted(() => ({ handler: null as null | (() => boolean) }));
const net = vi.hoisted(() => ({ offline: false }));
vi.mock("@/src/shell/OfflineBanner", () => ({ useOffline: () => net.offline }));
vi.mock("../hardwareBack", () => ({ useHardwareBack: (h: () => boolean) => { hw.handler = h; } }));
vi.mock("../../hub/location", () => ({ deviceLocation: { ask: vi.fn() } }));
vi.mock("expo-router", async () => {
  const { useEffect } = await import("react");
  return { useRouter: () => ({ push: vi.fn(), back: vi.fn(), canGoBack: () => false }), useFocusEffect: (cb: () => void | (() => void)) => useEffect(() => cb(), [cb]) };
});

const { ExploreV3 } = await import("../ExploreV3");
const { parseV3 } = await import("@tonightly/contracts");

beforeEach(() => { hw.handler = null; net.offline = false; });
afterEach(cleanup);
const show = (raw: Record<string, string> = {}) => render(<ThemeProvider theme="light"><ExploreV3 initial={parseV3(raw)} /></ThemeProvider>);
const press = (name: string | RegExp) => fireEvent.click(screen.getAllByRole("button", { name })[0]!);
const has = (id: string) => screen.queryByTestId(id) !== null;
const hardware = () => { let took = false; act(() => { took = hw.handler!(); }); return took; };

describe("Back remembers where you came from", () => {
  it("an empty search goes back to the page that opened the search", () => {
    show({ screen: "search", q: "zzzz", from: "explore-area", area: "Kilimani" });
    expect(has("explore-search-empty")).toBe(true);
    press("Cancel");
    expect(has("explore-area")).toBe(true);
  });
  it("area -> map -> Back is the area (not the home)", () => {
    show({ screen: "explore-area", area: "Kilimani" });
    press("Map");
    expect(has("explore-map")).toBe(true);
    press("Back");
    expect(has("explore-area")).toBe(true);
    press("Back");
    expect(has("explore-home")).toBe(true);
  });
  it("home -> map -> Back is the home", () => {
    show();
    press("Map");
    press("Back");
    expect(has("explore-home")).toBe(true);
  });
});

describe("Android's back button", () => {
  it("goes up one step like the on-screen Back, and says it took the press", () => {
    show({ screen: "explore-area", area: "Kilimani" });
    press("Map");
    expect(has("explore-map")).toBe(true);
    expect(hardware()).toBe(true);
    expect(has("explore-area")).toBe(true);
    expect(hardware()).toBe(true);
    expect(has("explore-home")).toBe(true);
  });
  it("offline, on the offline home, the press is the app's even if a page is stored below it", () => {
    net.offline = true;
    show({ screen: "explore-area", area: "Kilimani" });
    expect(has("explore-offline")).toBe(true);
    expect(hardware()).toBe(false);
    net.offline = false;
  });
  it("at the home it leaves the press to the app", () => {
    show();
    expect(hardware()).toBe(false);
    expect(has("explore-home")).toBe(true);
  });
  it("a sheet (filters) goes back too", () => {
    show();
    press("Filters");
    expect(has("explore-filters")).toBe(true);
    expect(hardware()).toBe(true);
    expect(has("explore-home")).toBe(true);
  });
});
