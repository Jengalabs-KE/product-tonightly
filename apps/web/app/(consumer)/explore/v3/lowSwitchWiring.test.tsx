// pb3d: the container hands the one real switch to the screens (a stubbed switch, no DOM needed).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const on = vi.hoisted(() => ({ v: false }));
vi.mock("@/src/consumer/components/LowDataSwitch", () => ({ useLowData: () => on.v }));
vi.mock("@/src/consumer/components/ExploreMapLoader", () => ({ ExploreMapLoader: () => <div data-testid="the-map" /> }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));

const { ExploreV3 } = await import("./ExploreV3");
const { parseV3, EXPLORE_NOW } = await import("@tonightly/contracts");
const map = parseV3({ screen: "explore-map", area: "Westlands" });

describe("ExploreV3 and the one switch", () => {
  it("switch on, nothing in the address: the map waits", () => {
    on.v = true;
    const html = renderToStaticMarkup(<ExploreV3 state={map} nowIso={EXPLORE_NOW} />);
    expect(html).toContain("map-wait");
    expect(html).not.toContain("the-map");
    expect(html).not.toContain("lowdata=1");
  });
  it("switch off, nothing in the address: the map draws", () => {
    on.v = false;
    const html = renderToStaticMarkup(<ExploreV3 state={map} nowIso={EXPLORE_NOW} />);
    expect(html).not.toContain("map-wait");
    expect(html).toContain("the-map");
  });
  it("the address alone (?lowdata=1) still makes the map wait", () => {
    on.v = false;
    const html = renderToStaticMarkup(<ExploreV3 state={{ ...map, lowData: true }} nowIso={EXPLORE_NOW} />);
    expect(html).toContain("map-wait");
  });
});
