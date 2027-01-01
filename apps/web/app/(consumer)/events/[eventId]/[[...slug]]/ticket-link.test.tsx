// pf22: the event page's "Get tickets" opens the organiser's own page, and is there only when we hold a
// real web link. Made-up event, no real organiser or venue.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const EVENT_ID = "00000000-0000-4000-8000-000000000002";
const api = vi.hoisted(() => ({ ticketUrl: null as string | null, status: "scheduled", startsInHours: 30, placeId: null as string | null, venueText: "Test Hall" as string | null }));

vi.mock("@/src/consumer/lib/server-api", async (original) => {
  const real = await original<typeof import("@/src/consumer/lib/server-api")>();
  return {
    ...real,
    serverApi: () => ({
      call: async (name: string) => {
        if (name === "getPlace") throw new Error("not there");
        if (name !== "getEvent") throw new Error(`unexpected route ${name}`);
        return {
          event: {
            id: EVENT_ID, placeId: api.placeId, title: "Test Night", category: "events", subcategories: [], description: null,
            startsAt: new Date(Date.now() + api.startsInHours * 3600_000).toISOString(), endsAt: null, timeZone: "Africa/Nairobi",
            venueText: api.venueText, ticketUrl: api.ticketUrl, priceFromMinor: 100_000, currency: "KES", priceTiers: [], organiserName: null,
            performers: [], ageLimit: null, dressCode: null, status: api.status, label: "found", lastChecked: null,
          },
        };
      },
    }),
  };
});
// The action buttons need a signed-in session (a browser concern); they are not what this tests.
vi.mock("@/src/consumer/components/PlaceActions", () => {
  const none = () => null;
  return { DirectionsLink: none, ReportProblem: none, SaveButton: none, ShareButton: none, SuggestToPlan: none };
});
vi.mock("@/src/consumer/components/FreedAlert", () => ({ FreedAlertButton: () => null }));

const { default: EventPage } = await import("./page");
const render = async () => renderToStaticMarkup(await EventPage({ params: Promise.resolve({ eventId: EVENT_ID, slug: ["test-night"] }) }));

beforeEach(() => {
  api.ticketUrl = null;
  api.status = "scheduled";
  api.startsInHours = 30;
  api.placeId = null;
  api.venueText = "Test Hall";
});

describe("the event page's ticket link", () => {
  it("opens the organiser's own page in a new tab", async () => {
    api.ticketUrl = "https://tickets.example.com/test-night";
    const html = await render();
    expect(html).toContain("Get tickets");
    expect(html).toMatch(/<a[^>]+href="https:\/\/tickets\.example\.com\/test-night"[^>]*target="_blank"|<a[^>]+target="_blank"[^>]*href="https:\/\/tickets\.example\.com\/test-night"/);
    expect(html).toContain("Tickets are sold by the organiser, not Plansy.");
  });

  it("is not there without a real link", async () => {
    for (const bad of [null, "javascript:alert(1)", "tickets at the door", "http://localhost/x", "https://a:b@example.com"]) {
      api.ticketUrl = bad;
      const html = await render();
      expect(html, String(bad)).not.toContain("Get tickets");
      expect(html).not.toContain("javascript:alert");
      expect(html).toContain("We have no ticket link for this.");
    }
  });

  it("is not there for a cancelled or finished event", async () => {
    api.ticketUrl = "https://tickets.example.com/test-night";
    api.status = "cancelled";
    expect(await render()).not.toContain("Get tickets");
    api.status = "scheduled";
    api.startsInHours = -48;
    expect(await render()).not.toContain("Get tickets");
  });
});

// The Ask card of an event of ours has no way there of its own: this page has it.
describe("the way to a venue that is words only", () => {
  const way = (html: string) => /<a [^>]*aria-label="Directions to [^>]*>/.exec(html)?.[0];

  it("is a map search for those words, in a new tab", async () => {
    api.venueText = "Test Hall & Garden";
    const a = way(await render())!;
    expect(a).toContain('href="https://www.google.com/maps/dir/?api=1&amp;destination=Test%20Hall%20%26%20Garden%2C%20Nairobi"');
    expect(a).toContain('target="_blank"');
    expect(a).toContain("Directions to Test Hall &amp; Garden (opens a map in a new tab)");
  });

  it("is not there without words, or when a linked place can not be read", async () => {
    for (const none of [null, "  "]) {
      api.venueText = none;
      expect(way(await render()), String(none)).toBeUndefined();
    }
    api.venueText = "Test Hall";
    api.placeId = "00000000-0000-4000-8000-000000000009";
    expect(way(await render())).toBeUndefined();
  });
});
