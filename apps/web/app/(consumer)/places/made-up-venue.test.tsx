// pt4: during the friends' test a made-up venue carries its label, and a real-looking one says that booking
// isn't available, with no way to book. Place, event, thing to do, place card and the decided plan. Made-up data only.
import { MADE_UP_VENUE, TEST_NO_BOOKING } from "@tonightly/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { slugify } from "@/src/consumer/lib/format";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "00000000-0000-4000-8000-000000000001";
const api = vi.hoisted(() => ({ name: "", note: null as string | null }));

const place = () => ({
  id: ID, name: api.name, category: "drinks", subcategory: null, location: { lat: -1.268, lng: 36.81 }, areaId: null, priceBand: 2, pricePerHeadMinor: null, currency: null,
  status: "open", isClaimed: false, distanceM: null, address: null, cityId: null, phone: null, whatsapp: null, website: null, instagram: null, hours: null,
  bookingMethod: null, groupCapacity: null, ageLimit: null, description: null, opensOn: null, lastVerified: null, lastSeen: null, credits: [], bookingNote: api.note,
});
const event = () => ({
  id: ID, placeId: ID, title: "Test Night", category: "events", subcategories: [], description: null, startsAt: new Date(Date.now() + 30 * 3_600_000).toISOString(), endsAt: null,
  timeZone: "Africa/Nairobi", venueText: null, ticketUrl: null, priceFromMinor: 100_000, currency: "KES", priceTiers: [], organiserName: null, performers: [], ageLimit: null,
  dressCode: null, status: "sold_out", label: "found", lastChecked: null, bookingNote: api.note,
});
const activity = () => ({
  id: ID, title: "Test Walk", kind: "outdoors", kindName: "Outdoors", areaName: "Test Area", placeName: api.name, priceMinMinor: null, priceMaxMinor: null, currency: null,
  checkedAt: "2026-12-04T09:00:00Z", placeId: ID, location: { lat: -1.28, lng: 36.8 }, dayParts: ["morning"], durationMinMinutes: 60, durationMaxMinutes: 120, bestAt: null,
  bookingMethod: null, bookingUrl: null, setting: "outdoor", groupMin: null, groupMax: null, ageLimit: null, goodWithKids: null, bookingNote: api.note,
  sources: [{ name: "Made-up source", url: null, checkedAt: null }],
});

vi.mock("@/src/consumer/lib/server-api", async (original) => ({
  ...(await original<typeof import("@/src/consumer/lib/server-api")>()),
  serverApi: () => ({
    call: async (name: string) => {
      if (name === "getPlace") return { place: place() };
      if (name === "getEvent") return { event: event() };
      if (name === "getActivity") return { activity: activity() };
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
const { default: EventPage } = await import("../events/[eventId]/[[...slug]]/page");
const { default: ThingPage } = await import("../activities/[activityId]/page");
const pages: Array<[string, () => Promise<string>]> = [
  ["place", async () => renderToStaticMarkup(await PlacePage({ params: Promise.resolve({ placeId: ID, slug: [slugify(api.name)] }) }))],
  ["event", async () => renderToStaticMarkup(await EventPage({ params: Promise.resolve({ eventId: ID, slug: ["test-night"] }) }))],
  ["thing to do", async () => renderToStaticMarkup(await ThingPage({ params: Promise.resolve({ activityId: ID }) }))],
];
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

beforeEach(() => Object.assign(api, { name: "Test Grill", note: null }));

describe.each(pages)("the %s page", (kind, draw) => {
  it("carries the label at a made-up venue only", async () => {
    expect(words(await draw())).not.toContain(MADE_UP_VENUE);
    api.name = "Test Rooftop (demo)";
    expect(words(await draw())).toContain(MADE_UP_VENUE);
  });

  it("says booking isn't available at a real one, and can still be saved and planned", async () => {
    expect(words(await draw())).not.toContain(TEST_NO_BOOKING);
    api.note = TEST_NO_BOOKING;
    const html = await draw();
    expect(words(html)).toContain(TEST_NO_BOOKING);
    expect(words(html)).not.toMatch(/[Cc]all ahead|Get tickets|Check with the organiser/);
    expect(html).toContain('data-save="yes"');
    expect(html).toMatch(/\/plans\/new\?|data-pitch="yes"/);
    if (kind === "event") expect(html).not.toContain("data-alert");
  });
});
