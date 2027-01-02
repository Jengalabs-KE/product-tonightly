// pxl6r: the API sends a place's web address only when somebody found it to be the place's own. Without one, the page
// has no link, no "Book on their site" and nothing for search engines. Made-up data only.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const ID = "00000000-0000-4000-8000-000000000001";
const api = vi.hoisted(() => ({ website: null as string | null }));

const place = () => ({
  id: ID, name: "Test Grill", category: "drinks", subcategory: null, location: { lat: -1.268, lng: 36.81 }, areaId: null, priceBand: 2, pricePerHeadMinor: null, currency: null,
  status: "open", isClaimed: false, distanceM: null, address: null, cityId: null, phone: null, whatsapp: null, website: api.website, instagram: null, hours: null,
  bookingMethod: "partner", groupCapacity: null, ageLimit: null, description: null, opensOn: null, lastVerified: null, lastSeen: null, credits: [], bookingNote: null,
});
vi.mock("@/src/consumer/lib/server-api", async (original) => ({
  ...(await original<typeof import("@/src/consumer/lib/server-api")>()),
  serverApi: () => ({
    call: async (name: string) => {
      if (name === "getPlace") return { place: place() };
      if (name === "listEvents") return { events: [] };
      throw new Error(`unexpected route ${name}`);
    },
  }),
}));
// These need a signed-in session (a browser concern); they are not what this tests.
vi.mock("@/src/consumer/components/PlaceActions", () => {
  const none = () => null;
  return { ClaimThisPage: none, DirectionsLink: none, ReportProblem: none, SaveButton: () => <i data-save="yes" />, ShareButton: none, SuggestToPlan: () => <i data-pitch="yes" /> };
});
vi.mock("@/src/consumer/components/FreedAlert", () => ({ FreedAlertButton: () => <i data-alert="yes" /> }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => ({ api: {} }), errorText: String }));
vi.mock("../_lib/takes", async (original) => ({
  ...(await original<typeof import("../_lib/takes")>()), placeTakes: async () => ({ takes: [], failed: false }), placeRatings: async () => ({ ratings: null, failed: false }),
}));

const { default: PlacePage } = await import("./[placeId]/[[...slug]]/page");
const draw = async () => renderToStaticMarkup(await PlacePage({ params: Promise.resolve({ placeId: ID, slug: ["test-grill"] }) }));

describe("the place page and the web address", () => {
  it("links a checked one, also for booking and for search engines", async () => {
    api.website = "https://grill.example/";
    const html = await draw();
    expect(html).toContain('href="https://grill.example/"');
    expect(html).toContain("Book on their site");
    expect(html).toContain("sameAs");
  });

  it("has none when the API sends none", async () => {
    api.website = null;
    const html = await draw();
    expect(html).toContain("Test Grill");
    expect(html).not.toMatch(/Book on their site|sameAs|>Website</);
  });
});
