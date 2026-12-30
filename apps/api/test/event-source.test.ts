/** The rule for "via NAME" (modules/places/event-source.ts). Every name and address is made up. No database. */
import { describe, expect, it } from "vitest";
import { pickSource, type Sighting } from "../src/modules/places/event-source";

const at = (day: number) => new Date(Date.UTC(2026, 11, day));
const listing = (over: Partial<Sighting> = {}): Sighting => ({
  eventId: "e", key: "listing-a", type: "feed", credit: "Made-up Listings", url: "https://listings.example/e/7", ticketUrl: "https://tickets.example/7",
  sentUrl: null, gaveTicket: true, off: false, reliability: 0.9, firstSeen: at(2), ...over,
});
/** A partner's sighting. The event's link is the one the partner sent, unless a test says otherwise. */
const partner = (over: Partial<Sighting> = {}): Sighting =>
  listing({ sentUrl: over.ticketUrl === undefined ? "https://rooftop.example/events/7" : over.ticketUrl, key: "partner:a", type: "partner", credit: "Made-up Rooftop", url: "https://rooftop.example/feed/events", ticketUrl: "https://rooftop.example/events/7", reliability: 1, firstSeen: at(9), ...over });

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

describe("a partner's link is the one kept with that partner's own find", () => {
  const nameOnly = { name: "Made-up Rooftop", url: null };

  it("is given on any site, alone or with another source", () => {
    const elsewhere = "https://tickets.example/7";
    for (const others of [[], [listing()], [listing({ credit: null })], [listing({ off: true })]])
      expect(pickSource([partner({ ticketUrl: elsewhere }), ...others])).toEqual({ name: "Made-up Rooftop", url: elsewhere });
  });

  it("is not given when the event holds another link, not even alone or on the partner's own site", () => {
    for (const ticketUrl of ["https://tickets.example/7", "https://rooftop.example/events/8", "https://tickets.rooftop.example/events/7", "https://rooftop.example/events/7?by=staff"])
      for (const others of [[], [listing({ credit: null })]])
        expect(pickSource([partner({ ticketUrl, sentUrl: "https://rooftop.example/events/7" }), ...others]), ticketUrl).toEqual(nameOnly);
  });

  it("is not given when there is no find, or its finds differ", () => {
    expect(pickSource([partner({ sentUrl: null })])).toEqual(nameOnly);
    expect(pickSource([partner({ sentUrl: null, ticketUrl: null })])).toEqual(nameOnly);
  });
});
