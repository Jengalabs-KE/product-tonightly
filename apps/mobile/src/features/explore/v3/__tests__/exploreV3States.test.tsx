/** pb3d: the offline and error screens come from real conditions (no internet; a screen that fails to draw), not only the address. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@tonightly/ui-native/v2";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const net = vi.hoisted(() => ({ offline: false, boom: false }));
vi.mock("../../hub/location", () => ({ deviceLocation: { ask: vi.fn() } }));
const push = vi.hoisted(() => vi.fn());
vi.mock("expo-router", async () => {
  const { useEffect } = await import("react");
  return { useRouter: () => ({ push: push, back: vi.fn(), canGoBack: () => false }), useFocusEffect: (cb: () => void | (() => void)) => useEffect(() => cb(), [cb]) };
});
vi.mock("@/src/shell/OfflineBanner", () => ({ useOffline: () => net.offline }));
vi.mock("../screens", async (orig) => {
  const real = await orig<typeof import("../screens")>();
  return { ...real, ExploreArea: (p: Parameters<typeof real.ExploreArea>[0]) => { if (net.boom) throw new Error("boom"); return real.ExploreArea(p); } };
});

const { ExploreV3 } = await import("../ExploreV3");
const { parseV3 } = await import("@tonightly/contracts");

beforeEach(() => { push.mockClear(); net.offline = false; net.boom = false; vi.spyOn(console, "error").mockImplementation(() => undefined); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const show = (raw: Record<string, string> = {}) => render(<ThemeProvider theme="light"><ExploreV3 initial={parseV3(raw)} /></ThemeProvider> as ReactElement);
const has = (id: string) => screen.queryByTestId(id) !== null;
const press = (name: string | RegExp) => fireEvent.click(screen.getAllByRole("button", { name })[0]!);

describe("no internet", () => {
  it("the home, an area and the filtered list become the offline list, with the saved places", () => {
    net.offline = true;
    for (const raw of [{} as Record<string, string>, { screen: "explore-area", area: "Westlands" }, { screen: "explore-filtered", chips: "Rooftop" }]) {
      show(raw);
      expect(has("explore-offline")).toBe(true);
      expect(has("explore-home")).toBe(false);
      cleanup();
    }
  });
  it("the map and a pin become the offline map", () => {
    net.offline = true;
    show({ screen: "explore-map", area: "Westlands" });
    expect(has("explore-map-offline")).toBe(true);
    cleanup();
    show({ screen: "explore-map-pin", area: "Westlands", pin: "p-sky" });
    expect(has("explore-map-offline")).toBe(true);
  });
  it("a saved place tapped offline opens its own page (not the map that cannot load)", () => {
    net.offline = true;
    show({});
    const first = screen.getAllByRole("button").find((b) => /,/.test(b.getAttribute("aria-label") ?? "") && !/Map/.test(b.getAttribute("aria-label") ?? ""))!;
    fireEvent.click(first);
    expect(push).toHaveBeenCalledTimes(1);
    expect(String(push.mock.calls[0]![0])).toMatch(/^\/place\/.+\?from=saved$/);
    expect(has("explore-offline")).toBe(true);
  });
  it("search stays as it is", () => {
    net.offline = true;
    show({ screen: "search", q: "rooftop" });
    expect(has("explore-search")).toBe(true);
  });
  it("online: the asked screen is drawn (nothing changes)", () => {
    show({ screen: "explore-area", area: "Westlands" });
    expect(has("explore-area")).toBe(true);
    expect(has("explore-offline")).toBe(false);
  });
});

describe("a screen that fails to draw", () => {
  it("shows the error screen, and Try again draws it anew", () => {
    net.boom = true;
    show({ screen: "explore-area", area: "Karen" });
    expect(has("explore-error")).toBe(true);
    expect(document.body.textContent).toContain("Karen");
    net.boom = false;
    press("Try again");
    expect(has("explore-area")).toBe(true);
    expect(has("explore-error")).toBe(false);
  });
});
