// pwalk1 M5: a friend who reads only the shared preview of a called-off event must see that it is off,
// in the words and in the picture. Made-up event, no real organiser or venue.
import { beforeEach, describe, expect, it, vi } from "vitest";

const EVENT_ID = "00000000-0000-4000-8000-000000000002";
const api = vi.hoisted(() => ({ status: "scheduled" }));
const card = vi.hoisted(() => ({ drawn: null as null | { over?: string; title: string; line?: string; noFooter?: boolean } }));

vi.mock("@/src/consumer/lib/server-api", async (original) => {
  const real = await original<typeof import("@/src/consumer/lib/server-api")>();
  return {
    ...real,
    serverApi: () => ({
      call: async (name: string) => {
        if (name !== "getEvent") throw new Error(`unexpected route ${name}`);
        return {
          event: {
            id: EVENT_ID, placeId: null, title: "Test Night", category: "events", subcategories: [],
            description: "Tickets on the door or online.",
            startsAt: "2030-01-04T17:00:00.000Z", endsAt: null, timeZone: "Africa/Nairobi",
            venueText: "Test Hall", ticketUrl: null, priceFromMinor: 100_000, currency: "KES", priceTiers: [], organiserName: null,
            performers: [], ageLimit: null, dressCode: null, status: api.status, label: "found", lastChecked: null,
          },
        };
      },
    }),
  };
});
vi.mock("@/src/consumer/lib/share-card", () => ({
  shareCard: (spec: { over?: string; title: string; line?: string; noFooter?: boolean }) => {
    card.drawn = spec;
    return new Response();
  },
  siteShareCard: () => new Response(),
}));
vi.mock("@/src/consumer/components/PlaceActions", () => {
  const none = () => null;
  return { DirectionsLink: none, ReportProblem: none, SaveButton: none, ShareButton: none, SuggestToPlan: none };
});
vi.mock("@/src/consumer/components/FreedAlert", () => ({ FreedAlertButton: () => null }));

const { generateMetadata } = await import("./page");
const { GET } = await import("../../../cards/event/[eventId]/route");

const words = async () => {
  const m = await generateMetadata({ params: Promise.resolve({ eventId: EVENT_ID }) });
  const og = m.openGraph as { title: string; description: string; images: { alt: string }[] };
  return { title: m.title as string, description: m.description as string, og };
};
const picture = async () => {
  await GET(new Request("http://localhost/"), { params: Promise.resolve({ eventId: EVENT_ID }) });
  return card.drawn!;
};

beforeEach(() => {
  api.status = "scheduled";
  card.drawn = null;
});

describe.each([
  ["cancelled", "Cancelled"],
  ["postponed", "Postponed"],
])("the shared preview of a %s event", (status, word) => {
  it("says so first in the words, with nothing about tickets", async () => {
    api.status = status;
    const m = await words();
    for (const text of [m.title, m.description, m.og.title, m.og.description, m.og.images[0]!.alt]) {
      expect(text.startsWith(word), text).toBe(true);
      expect(text).not.toContain("Tickets");
    }
    expect(m.description).toContain("Test Hall");
  });

  it("says so first in the picture", async () => {
    api.status = status;
    const p = await picture();
    expect(p.over!.startsWith(word), p.over).toBe(true);
    expect(p.title).toBe(`${word}: Test Night`);
    expect(p.noFooter).toBe(true); // no "Everyone's in." on a night that is off
  });
});

describe("the shared preview of an event that is on", () => {
  it("is unchanged", async () => {
    const m = await words();
    expect(m.title).toBe("Test Night, Fri 4 Jan");
    expect(m.og.title).toBe("Test Night");
    expect(m.description).toBe("Fri 4 Jan, 8pm at Test Hall. Tickets on the door or online.");
    const p = await picture();
    expect(p.title).toBe("Test Night");
    expect(p.over).toBe("Fri 4 Jan · 8pm");
    expect(p.noFooter).toBeFalsy();
  });
});
