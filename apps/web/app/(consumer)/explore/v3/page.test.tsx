// TONIGHTLY_EXPLORE=v3 draws the v3 Explore from the address; unset keeps the place search; "fixtures" keeps the old new-Explore.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

// The made-up screens show only where the server says it is local, a test or staging (madeUpAllowed).
process.env.TONIGHTLY_ENV = "test";

vi.mock("@/src/consumer/components/ExploreMapLoader", () => ({ ExploreMapLoader: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));
const { default: ExplorePage, generateMetadata } = await import("../page");

afterEach(() => vi.unstubAllEnvs());

describe("the v3 setting", () => {
  it("draws the screen the address names", async () => {
    vi.stubEnv("TONIGHTLY_EXPLORE", "v3");
    const html = renderToStaticMarkup(await ExplorePage({ searchParams: Promise.resolve({ screen: "explore-error", area: "Kilimani" }) }));
    expect(html).toContain('data-testid="explore-error"');
    expect(html).toContain("didn&#x27;t load");
  });
  it("opens on the home with no address", async () => {
    vi.stubEnv("TONIGHTLY_EXPLORE", "v3");
    expect(renderToStaticMarkup(await ExplorePage({ searchParams: Promise.resolve({}) }))).toContain('data-testid="explore-home"');
  });
  it("is never indexed (the data is made up)", async () => {
    vi.stubEnv("TONIGHTLY_EXPLORE", "v3");
    expect((await generateMetadata({ searchParams: Promise.resolve({}) })).robots).toEqual({ index: false, follow: false });
  });
});
