/** The rule for "via NAME" (modules/places/event-source.ts). Every name and address is made up. No database. */
import { describe, expect, it } from "vitest";
import { pickSource, type Sighting } from "../src/modules/places/event-source";

const at = (day: number) => new Date(Date.UTC(2026, 11, day));
const listing = (over: Partial<Sighting> = {}): Sighting => ({
  eventId: "e", key: "listing-a", type: "feed", credit: "Made-up Listings", url: "https://listings.example/e/7", ticketUrl: "https://tickets.example/7",
  gaveTicket: true, off: false, reliability: 0.9, firstSeen: at(2), ...over,
});
const partner = (over: Partial<Sighting> = {}): Sighting =>
  listing({ key: "partner:a", type: "partner", credit: "Made-up Rooftop", url: "https://rooftop.example/feed/events", ticketUrl: "https://rooftop.example/events/7", reliability: 1, firstSeen: at(9), ...over });

describe("the source an event is credited to", () => {
  it("is named only when its credit is stored", () => {
    expect(pickSource([listing()])).toEqual({ name: "Made-up Listings", url: "https://listings.example/e/7" });
    expect(pickSource([])).toBeNull();
    for (const credit of [null, "", "  ", "via ", "someone@example.com", "x".repeat(81)]) expect(pickSource([listing({ credit })]), String(credit)).toBeNull();
  });

  it("is named without a second 'via'", () => {
    expect(pickSource([listing({ credit: "via  Made-up  Listings" })])?.name).toBe("Made-up Listings");
    expect(pickSource([partner({ credit: "Via Made-up" })])?.name).toBe("Via Made-up");
  });

  it("is never one that is switched off or opted out; the next one takes its place", () => {
    expect(pickSource([partner({ off: true })])).toBeNull();
    expect(pickSource([partner({ off: true }), listing()])?.name).toBe("Made-up Listings");
  });

  it("gives an https link or none", () => {
    for (const url of ["http://listings.example/e/7", "javascript:alert(1)", "candidate:123", "partner:rooftop", "https://a:b@listings.example/e", "https://localhost/e"])
      expect(pickSource([listing({ url })]), url).toEqual({ name: "Made-up Listings", url: null });
  });

  it("never gives a partner's feed: the link is the event link they sent", () => {
    expect(pickSource([partner()])).toEqual({ name: "Made-up Rooftop", url: "https://rooftop.example/events/7" });
    expect(pickSource([partner({ gaveTicket: false })])).toEqual({ name: "Made-up Rooftop", url: null });
    expect(pickSource([partner({ ticketUrl: null })])).toEqual({ name: "Made-up Rooftop", url: null });
    for (const ticketUrl of ["https://www.rooftop.example/feed/events/?key=1", "https://rooftop.example/other.ics", "https://rooftop.example/all.json?x=1", "http://rooftop.example/events/7"])
      expect(pickSource([partner({ ticketUrl })])?.url, ticketUrl).toBeNull();
  });

  it("gives no partner link when another partner or the venue sent one too: nobody can say whose it is", () => {
    expect(pickSource([partner(), partner({ key: "partner:b", credit: "Made-up Hall", firstSeen: at(10) })])).toEqual({ name: "Made-up Rooftop", url: null });
    expect(pickSource([partner(), listing({ key: "venue", type: "venue", credit: null })])?.url).toBeNull();
    expect(pickSource([partner(), listing()])?.url).toBe("https://rooftop.example/events/7");
  });

  it("with several: a partner, then one with a link, then the more reliable, then the first, then the key; in any order", () => {
    const pick = (...s: Sighting[]) => {
      const one = pickSource(s);
      expect(pickSource([...s].reverse())).toEqual(one);
      return one?.name;
    };
    expect(pick(listing(), partner({ gaveTicket: false }))).toBe("Made-up Rooftop");
    expect(pick(listing({ url: "http://listings.example/7" }), listing({ key: "b", credit: "Second", reliability: 0.4, firstSeen: at(20) }))).toBe("Second");
    expect(pick(listing(), listing({ key: "b", credit: "Second", reliability: 0.95, firstSeen: at(20) }))).toBe("Second");
    expect(pick(listing(), listing({ key: "z", credit: "Second", firstSeen: at(1) }))).toBe("Second");
    expect(pick(listing(), listing({ key: "a", credit: "Second" }))).toBe("Second");
  });
});

describe("a partner's link, when the event has another source too", () => {
  const link = (ticketUrl: string, url = "https://rooftop.example/feed/events") => pickSource([partner({ ticketUrl, url }), listing({ credit: null })])?.url;

  it("is given on the partner's own site only; alone, the partner's link stands", () => {
    const elsewhere = "https://tickets.example/7";
    expect(pickSource([partner({ ticketUrl: elsewhere })])).toEqual({ name: "Made-up Rooftop", url: elsewhere });
    for (const other of [listing(), listing({ credit: null }), listing({ off: true })])
      expect(pickSource([partner({ ticketUrl: elsewhere }), other, partner({ off: true, key: "partner:b", gaveTicket: false })])?.url ?? null, other.credit ?? "no credit").not.toBe(elsewhere);
    expect(pickSource([partner({ ticketUrl: elsewhere }), listing({ off: true })])).toEqual({ name: "Made-up Rooftop", url: null });
  });

  it("judges a site by its whole domain, never by a part of a name", () => {
    expect(link("https://tickets.rooftop.example/7", "https://feeds.rooftop.example/events")).toBe("https://tickets.rooftop.example/7");
    expect(link("https://www.rooftop.co.ke/e/7", "https://feeds.rooftop.co.ke/events")).toBe("https://www.rooftop.co.ke/e/7");
    for (const [ticket, feed] of [
      ["https://notrooftop.example/7", "https://rooftop.example/feed"],
      ["https://rooftop.example.tickets.example/7", "https://rooftop.example/feed"],
      ["https://rooftop.co.ke/7", "https://hall.co.ke/feed"],
      ["https://rooftop.github.io/7", "https://hall.github.io/feed"],
    ] as const)
      expect(link(ticket, feed), `${ticket} from ${feed}`).toBeNull();
  });
});
