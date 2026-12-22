// pf22-fix1: search-engine data uses the same ticket link rule as the event page.
import { describe, expect, it } from "vitest";
import { eventJsonLd } from "../lib/structured";

const PAGE = "https://plansy.example.com/events/x";
const event = (ticketUrl: string) =>
  ({ id: "e", title: "Test Night", startsAt: "2026-12-24T18:00:00.000Z", endsAt: null, description: null, venueText: "Test Hall", organiserName: null, performers: [], priceFromMinor: 100_000, currency: "KES", status: "scheduled", ticketUrl }) as never;
const offer = (link: string) => (JSON.parse(eventJsonLd(event(link), null, PAGE)) as { offers: { url: string } }).offers.url;

describe("the ticket link given to search engines", () => {
  it("is a real web address, else the event's own page", () => {
    expect(offer("https://tickets.example.com/x")).toBe("https://tickets.example.com/x");
    for (const bad of ["http://10.0.0.1/x", "https://a:b@example.com", "javascript:alert(1)"]) expect(offer(bad), bad).toBe(PAGE);
  });
});
