// pt26: the place page shows the vibe tags the place's live Takes carry (the API's `vibes`), each a link
// to Explore with that chip on, and nothing when there are none. Made-up place, no real venue or person.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PlaceVibes, vibesOf } from "../../../_lib/Vibes";

const api = vi.hoisted(() => ({ vibes: undefined as string[] | undefined }));
const PLACE_ID = "00000000-0000-4000-8000-000000000001";

vi.mock("@/src/consumer/lib/server-api", async (original) => {
  const real = await original<typeof import("@/src/consumer/lib/server-api")>();
  return {
    ...real,
    serverApi: () => ({
      call: async (name: string) => {
        if (name === "getPlace") {
          return {
            place: {
              id: PLACE_ID, name: "Test Vibe Lounge", category: "drinks", subcategory: null, location: { lat: -1.268, lng: 36.81 },
              areaId: null, priceBand: 2, pricePerHeadMinor: null, currency: null, status: "open", isClaimed: false, distanceM: null,
              address: null, cityId: null, phone: null, whatsapp: null, website: null, instagram: null, hours: null, bookingMethod: null,
              groupCapacity: null, ageLimit: null, description: null, opensOn: null, lastVerified: null, lastSeen: null, credits: [],
              ...(api.vibes ? { vibes: api.vibes } : {}),
            },
          };
        }
        if (name === "listEvents") return { events: [] };
        throw new Error(`unexpected route ${name}`);
      },
    }),
  };
});
// The action buttons need a signed-in session (a browser concern); they are not what this tests.
vi.mock("@/src/consumer/components/PlaceActions", () => {
  const none = () => null;
  return { DirectionsLink: none, ReportProblem: none, SaveButton: none, ShareButton: none, SuggestToPlan: none };
});
// The live Takes parts read the session too; here nobody is signed in.
vi.mock("@/src/consumer/session/SessionProvider", () => ({
  useSession: () => ({ state: { status: "signed-out" }, getToken: async () => null }),
  deviceId: () => "test-device",
}));
vi.mock("../../../_lib/takes", async (original) => {
  const real = await original<typeof import("../../../_lib/takes")>();
  return { ...real, placeTakes: async () => ({ takes: [], full: [], failed: false }), placeRatings: async () => ({ ratings: null, failed: false }) };
});

const { default: PlacePage } = await import("./page");
const render = async () => renderToStaticMarkup(await PlacePage({ params: Promise.resolve({ placeId: PLACE_ID, slug: ["test-vibe-lounge"] }) }));

beforeEach(() => {
  api.vibes = undefined;
});

describe("the place page's vibe tags", () => {
  it("shows each vibe from live Takes, most used first, linked to Explore", async () => {
    api.vibes = ["chill", "good-for-dates"];
    const html = await render();
    expect(html).toContain('data-testid="place-vibes"');
    expect(html.indexOf(">Chill<")).toBeLessThan(html.indexOf(">Date night<"));
    expect(html).toContain('href="/explore?vibe=good-for-dates"');
  });

  it("shows nothing when no live Take carries a vibe, or the API is older", async () => {
    api.vibes = [];
    expect(await render()).not.toContain("place-vibes");
    api.vibes = undefined;
    expect(await render()).not.toContain("place-vibes");
  });

  it("ignores a tag that is not a vibe", () => {
    expect(vibesOf(["chill", "rooftop", "chill"])).toEqual([{ slug: "chill", label: "Chill" }]);
    expect(renderToStaticMarkup(<PlaceVibes vibes={["rooftop"]} />)).toBe("");
  });
});
