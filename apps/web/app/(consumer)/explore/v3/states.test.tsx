// pb3d: the offline screens come from the browser having no internet; a screen that fails to draw becomes the error screen.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const net = vi.hoisted(() => ({ offline: false }));
vi.mock("./useOffline", () => ({ useOffline: () => net.offline }));
vi.mock("@/src/consumer/components/ExploreMapLoader", () => ({ ExploreMapLoader: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));

const { ExploreV3 } = await import("./ExploreV3");
const { ScreenBoundary } = await import("./ScreenBoundary");
const { parseV3, EXPLORE_NOW } = await import("@tonightly/contracts");
const draw = (raw: Record<string, string>) => renderToStaticMarkup(<ExploreV3 state={parseV3(raw)} nowIso={EXPLORE_NOW} />);

describe("no internet", () => {
  it("lists become the offline list, the map and a pin the offline map; search stays", () => {
    net.offline = true;
    for (const raw of [{} as Record<string, string>, { screen: "explore-area", area: "Westlands" }, { screen: "explore-filtered", chips: "Rooftop" }]) expect(draw(raw)).toContain('id="explore-offline"');
    for (const raw of [{ screen: "explore-map" } as Record<string, string>, { screen: "explore-map-pin", pin: "p-sky" }]) expect(draw(raw)).toContain('id="explore-map-offline"');
    expect(draw({ screen: "search", q: "rooftop" })).toContain('data-testid="search"');
  });
  it("online: the asked screen", () => {
    net.offline = false;
    expect(draw({ screen: "explore-area", area: "Westlands" })).toContain('id="explore-area"');
  });
});

describe("ScreenBoundary", () => {
  it("a failure turns into the fallback, and a new screen (new key) clears it", () => {
    expect(ScreenBoundary.getDerivedStateFromError()).toEqual({ failed: true });
    expect(ScreenBoundary.getDerivedStateFromProps({ resetKey: "b" } as never, { failed: true, key: "a" })).toEqual({ failed: false, key: "b" });
    expect(ScreenBoundary.getDerivedStateFromProps({ resetKey: "a" } as never, { failed: true, key: "a" })).toBeNull();
    const b = new ScreenBoundary({ resetKey: "a", fallback: () => "FALLBACK", children: "CHILD" });
    expect(b.render()).toBe("CHILD");
    b.state = { failed: true, key: "a" };
    expect(b.render()).toBe("FALLBACK");
  });
});
