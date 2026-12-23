// pf20-fix1 M2 and M3: made-up Explore, trends and sources are refused on production and when the server does not
// say where it runs, whatever the switches say; where they do show, a line says "Example data".
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { exploreSource, u1Source } from "../lib/config";

vi.mock("@/src/consumer/components/ExploreMapLoader", () => ({ ExploreMapLoader: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }), notFound: () => { throw new Error("NOT_FOUND"); } }));
const { default: ExplorePage } = await import("@/app/(consumer)/explore/page");
const { default: TrendingPage } = await import("@/app/(consumer)/trending/page");
const { default: SourcesPage } = await import("@/app/(consumer)/sources/page");
const { default: U1Layout } = await import("@/app/(consumer)/u1/layout");

afterEach(() => vi.unstubAllEnvs());
const none = { searchParams: Promise.resolve({}) };

describe("the made-up screens", () => {
  it.each(["production", "", "Staging", "prod"])("TONIGHTLY_ENV=%j refuses every switch", async (env) => {
    vi.stubEnv("TONIGHTLY_ENV", env);
    vi.stubEnv("TONIGHTLY_U1", "fixtures");
    for (const v of ["v3", "fixtures"]) {
      vi.stubEnv("TONIGHTLY_EXPLORE", v);
      expect(exploreSource()).toBeNull();
    }
    expect(u1Source()).toBeNull();
    await expect(TrendingPage(none)).rejects.toThrow("NOT_FOUND");
    await expect(SourcesPage(none)).rejects.toThrow("NOT_FOUND");
    expect(() => U1Layout({ children: null })).toThrow("NOT_FOUND");
  });

  it("on staging each one says it is example data", async () => {
    vi.stubEnv("TONIGHTLY_ENV", "staging");
    vi.stubEnv("TONIGHTLY_U1", "fixtures");
    for (const v of ["v3", "fixtures"]) {
      vi.stubEnv("TONIGHTLY_EXPLORE", v);
      expect(renderToStaticMarkup(await ExplorePage(none))).toContain("Example data.");
    }
    for (const html of [await TrendingPage(none), await SourcesPage(none), U1Layout({ children: "x" })]) expect(renderToStaticMarkup(<>{html}</>)).toContain("Example data.");
  });
});
