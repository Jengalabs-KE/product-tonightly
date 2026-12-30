// "via NAME": the event page's one line about where we found it. Made-up event and names.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const EVENT_ID = "00000000-0000-4000-8000-000000000003";
const api = vi.hoisted(() => ({ label: "found", source: undefined as { name: string; url: string | null } | undefined }));

vi.mock("@/src/consumer/lib/server-api", async (original) => ({
  ...(await original<typeof import("@/src/consumer/lib/server-api")>()),
  serverApi: () => ({
    call: async () => ({
      event: {
        id: EVENT_ID, placeId: null, title: "Test Night", category: "events", description: null, startsAt: new Date(Date.now() + 30 * 3600_000).toISOString(), endsAt: null,
        timeZone: "Africa/Nairobi", venueText: "Test Hall", ticketUrl: "https://tickets.example.com/test-night", priceFromMinor: null, currency: null,
        organiserName: "Test Organiser", performers: [], ageLimit: null, dressCode: null, status: "scheduled", label: api.label, lastChecked: null, source: api.source,
      },
    }),
  }),
}));
vi.mock("@/src/consumer/components/PlaceActions", () => {
  const none = () => null;
  return { DirectionsLink: none, ReportProblem: none, SaveButton: none, ShareButton: none, SuggestToPlan: none };
});
vi.mock("@/src/consumer/components/FreedAlert", () => ({ FreedAlertButton: () => null }));

const { default: EventPage } = await import("./page");
const render = async () => renderToStaticMarkup(await EventPage({ params: Promise.resolve({ eventId: EVENT_ID, slug: ["test-night"] }) }));
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
const link = (html: string) => /<a [^>]*>via .*?<\/a>/.exec(html)?.[0];

beforeEach(() => {
  api.label = "found";
  api.source = { name: "Made-up Rooftop & Co", url: "https://rooftop.example/events/7" };
});

describe("the event page's source line", () => {
  it("is a link to the event at the source, and tells a screen reader that a new tab opens", async () => {
    const a = link(await render())!;
    expect(a).toContain('href="https://rooftop.example/events/7"');
    expect(a).toContain('target="_blank"');
    expect(a).toContain('rel="noopener noreferrer"');
    expect(words(a).trim()).toBe("via Made-up Rooftop &amp; Co (opens in a new tab)");
  });

  it("is plain words when there is no https link", async () => {
    for (const url of [null, "http://rooftop.example/events/7", "javascript:alert(1)"]) {
      api.source = { name: "Made-up Rooftop", url };
      const html = await render();
      expect(link(html), String(url)).toBeUndefined();
      expect(words(html)).toContain("via Made-up Rooftop");
      expect(html).not.toContain("javascript:alert");
    }
  });

  it("is the only line about the source; organiser and tickets stay", async () => {
    for (const label of ["found", "verified", "unconfirmed"]) {
      api.label = label;
      const text = words(await render());
      expect(text.match(/via Made-up/g), label).toHaveLength(1);
      expect(text).not.toMatch(/public page|two sources|Source:/);
      expect(text).toContain("Test Organiser");
      expect(text).toContain("Get tickets");
    }
    api.label = "found";
    expect(words(await render())).toContain("Check details before you buy.");
    api.label = "unconfirmed";
    expect(words(await render())).toContain("Not confirmed by the organiser yet. Check before you go.");
  });

  it("is not there without a credit, or from an older server: the page is as it was", async () => {
    api.source = undefined;
    const html = await render();
    expect(words(html)).not.toMatch(/\bvia\b/);
    expect(html).toContain("Found on a public page. Check details before you buy.");
    api.label = "verified";
    expect(await render()).toContain("Listed by two sources, or checked by our team.");
  });
});
