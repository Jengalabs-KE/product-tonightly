/**
 * Pure tests for pbp62: what makes a card unpitchable, how its trust label and sources are read,
 * and how a request is flattened. No database needed: run with TEST_DB_REUSE=1.
 * Every name here is made up.
 */
import { describe, expect, it } from "vitest";
import {
  flattenRequest,
  loadCards,
  keptCard,
  keptRequest,
  requestOut,
  sourcesOf,
  trustOf,
  whyNotPitchable,
  type EventFacts,
  type PlaceFacts,
} from "../src/modules/plans/from-request";

const NOW = Date.parse("2026-12-11T15:00:00Z");
const at = (iso: string) => new Date(iso);
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const place = (over: Partial<PlaceFacts> = {}): PlaceFacts => ({
  kind: "place", id: id(1), name: "Kito Grill", listed: true, status: "open", website: "https://kito.example/",
  isClaimed: false, lastVerified: null, checkedAt: at("2026-12-01T08:00:00Z"), sources: ["osm"], ...over,
});
const event = (over: Partial<EventFacts> = {}): EventFacts => ({
  kind: "event", id: id(3), name: "Mvua Rooftop Night", listed: true, status: "scheduled",
  startsAt: at("2026-12-11T17:00:00Z"), endsAt: at("2026-12-11T22:00:00Z"), ticketUrl: "https://tickets.example/mvua",
  label: "found", checkedAt: at("2026-12-10T08:00:00Z"), ...over,
});

describe("an ended card cannot be pitched", () => {
  it("an event that is over", () => {
    expect(whyNotPitchable(event({ endsAt: at("2026-12-11T14:00:00Z") }), NOW)).toBe("Mvua Rooftop Night has ended.");
  });
  it("an event with no end time runs 3 hours, as the Ask's catalog counts it", () => {
    const e = event({ startsAt: at("2026-12-11T11:30:00Z"), endsAt: null });
    expect(whyNotPitchable(e, NOW)).toBe("Mvua Rooftop Night has ended.");
    expect(whyNotPitchable({ ...e, startsAt: at("2026-12-11T12:30:00Z") }, NOW)).toBeNull();
  });
  it("an event that is on tonight, and one that has not started", () => {
    expect(whyNotPitchable(event(), NOW)).toBeNull();
    expect(whyNotPitchable(event({ startsAt: at("2026-12-11T14:00:00Z"), endsAt: at("2026-12-11T16:00:00Z") }), NOW)).toBeNull();
  });
  it("a cancelled event", () => {
    expect(whyNotPitchable(event({ status: "cancelled" }), NOW)).toBe("Mvua Rooftop Night was cancelled.");
  });
  it("a place that closed, for good or for now", () => {
    expect(whyNotPitchable(place({ status: "closed_permanently" }), NOW)).toBe("Kito Grill has closed.");
    expect(whyNotPitchable(place({ status: "closed_temporarily" }), NOW)).toBe("Kito Grill is closed for now.");
  });
  it("anything taken off the listing (the sweep that hides ended things)", () => {
    expect(whyNotPitchable(place({ listed: false }), NOW)).toBe("Kito Grill isn't listed any more.");
    expect(whyNotPitchable(event({ listed: false }), NOW)).toBe("Mvua Rooftop Night isn't listed any more.");
  });
  it("an open place, one opening soon, and a sold out event can be pitched", () => {
    expect(whyNotPitchable(place(), NOW)).toBeNull();
    expect(whyNotPitchable(place({ status: "opening_soon" }), NOW)).toBeNull();
    expect(whyNotPitchable(event({ status: "sold_out" }), NOW)).toBeNull();
  });
});

describe("trust label", () => {
  it("a place is Verified when claimed or checked within 180 days, otherwise Found", () => {
    expect(trustOf(place({ isClaimed: true }), NOW)).toBe("verified");
    expect(trustOf(place({ lastVerified: at("2026-10-01T00:00:00Z") }), NOW)).toBe("verified");
    expect(trustOf(place({ lastVerified: at("2026-04-01T00:00:00Z") }), NOW)).toBe("found");
    expect(trustOf(place(), NOW)).toBe("found");
  });
  it("an event keeps its own label; an unknown one is Unconfirmed", () => {
    expect(trustOf(event({ label: "verified" }), NOW)).toBe("verified");
    expect(trustOf(event({ label: "found" }), NOW)).toBe("found");
    expect(trustOf(event({ label: "unconfirmed" }), NOW)).toBe("unconfirmed");
    expect(trustOf(event({ label: "mystery" }), NOW)).toBe("unconfirmed");
  });
});

describe("sources", () => {
  it("a place links its own https page and is credited to where we found it", () => {
    expect(sourcesOf(place())).toEqual([{ label: "OpenStreetMap", url: "https://kito.example/", seenAt: "2026-12-01T08:00:00.000Z" }]);
  });
  it("a place from Foursquare's open places is credited to Foursquare by name, also beside OpenStreetMap", () => {
    expect(sourcesOf(place({ sources: ["fsq"] }))[0]!.label).toBe("Foursquare");
    expect(sourcesOf(place({ sources: ["fsq", "osm"] }))[0]!.label).toBe("Foursquare");
  });
  it("a place with no page links its own listing; no recorded source is credited to Plansy", () => {
    expect(sourcesOf(place({ website: null, sources: [] }))).toEqual([{ label: "Plansy listing", url: `/places/${id(1)}`, seenAt: "2026-12-01T08:00:00.000Z" }]);
  });
  it("a page that is not http(s) is never linked", () => {
    expect(sourcesOf(place({ website: "javascript:alert(1)" }))[0]!.url).toBe(`/places/${id(1)}`);
  });
  it("an event links its https ticket page, otherwise its listing", () => {
    expect(sourcesOf(event())).toEqual([{ label: "Ticket page", url: "https://tickets.example/mvua", seenAt: "2026-12-10T08:00:00.000Z" }]);
    expect(sourcesOf(event({ ticketUrl: "http://plain.example" }))[0]).toMatchObject({ label: "Plansy listing", url: `/events/${id(3)}` });
  });
});

const request = {
  planDate: "2026-12-11",
  window: { start: "2026-12-11T16:30:00.000Z", end: "2026-12-11T19:00:00.000Z" },
  areaId: id(10),
  budgetPerHeadMinor: 200_000,
  currency: "KES",
  headCount: 4,
  cards: [{ placeId: id(1) }, { placeId: id(2) }, { eventId: id(3) }],
};

describe("loadCards for one item added to an existing plan", () => {
  // A stand-in for the database: the first query (places) and the second (events) return what we set.
  const fakeTx = (places: object[], events: object[]) => {
    const tx = ((s: TemplateStringsArray) => Promise.resolve(s.join("").includes("public.events e") ? events : places)) as never;
    return tx;
  };
  const ended = { id: id(3), name: "Mvua Rooftop Night", listed: true, status: "scheduled", startsAt: at("2026-12-11T10:00:00Z"), endsAt: null, ticketUrl: null, label: "found", checkedAt: at("2026-12-10T08:00:00Z") };
  it("refuses an ended event with 409 and the reason alone", async () => {
    const e = await loadCards(fakeTx([], [ended]), [{ eventId: id(3) }], NOW, true).catch((x) => x);
    expect(e).toMatchObject({ status: 409 });
    expect(e.message).toBe("Mvua Rooftop Night has ended.");
  });
});

describe("flattenRequest", () => {
  it("gives the plan its day, window, area and head count, and the cards as the places to offer", () => {
    const flat = flattenRequest({ occasion: "birthday" as const, request });
    expect(flat).toEqual({
      occasion: "birthday", planDate: "2026-12-11", proposedWindow: request.window, areaId: id(10), headCount: 4,
      options: [id(1), id(2), id(3)],
    });
    expect("request" in flat).toBe(false);
  });
  it("leaves out an area or head count the Ask did not give", () => {
    const flat = flattenRequest({ request: { planDate: request.planDate, window: request.window, cards: [{ placeId: id(1) }] } });
    expect(flat).toEqual({ planDate: "2026-12-11", proposedWindow: request.window, options: [id(1)] });
  });
  it("refuses the same card twice", () => {
    expect(() => flattenRequest({ request: { ...request, cards: [{ placeId: id(1) }, { placeId: id(1) }] } })).toThrow(/twice/);
  });
});

describe("what the plan keeps", () => {
  it("keeps the five fields, and each card with its label, sources and pitch (no line)", () => {
    const cards = [
      // Even if a line got past the contract, the plan keeps none.
      keptCard({ ...request.cards[0]!, reason: "You've been here 3 times" } as never, place({ isClaimed: true }), id(21), NOW),
      keptCard(request.cards[2]!, event(), id(23), NOW),
    ];
    const kept = keptRequest(request, cards);
    expect(kept).toMatchObject({
      planDate: "2026-12-11", window: request.window, areaId: id(10), budgetPerHeadMinor: 200_000, currency: "KES", headCount: 4,
    });
    expect(kept.cards[0]).toEqual({
      placeId: id(1), eventId: null, pitchId: id(21), name: "Kito Grill", trust: "verified",
      sources: [{ label: "OpenStreetMap", url: "https://kito.example/", seenAt: "2026-12-01T08:00:00.000Z" }],
      reason: null, checkedAt: "2026-12-01T08:00:00.000Z",
    });
    expect(kept.cards[1]).toMatchObject({ placeId: null, eventId: id(3), pitchId: id(23), trust: "found", reason: null });
    expect(kept.cards.every((c) => c.sources.length > 0)).toBe(true);
  });
  it("keeps no budget and no currency when the Ask named none", () => {
    const kept = keptRequest({ planDate: request.planDate, window: request.window, cards: [{ placeId: id(1) }] }, []);
    expect(kept).toMatchObject({ areaId: null, budgetPerHeadMinor: null, currency: null, headCount: null });
  });
  it("reads back from a plan's settings; a plan made the old way has none", () => {
    const kept = keptRequest(request, [keptCard(request.cards[0]!, place(), id(21), NOW)]);
    expect(requestOut({ open_voting: false, request: kept })).toEqual(kept);
    expect(requestOut({ open_voting: false })).toBeNull();
    // A plan saved before this rule may hold a line: it is read back as null.
    const old = { ...kept, cards: kept.cards.map((c) => ({ ...c, reason: "Under your KES 2,000 a head" })) };
    expect(requestOut({ request: old })!.cards.every((c) => c.reason === null)).toBe(true);
    expect(requestOut({ request: { planDate: "nope" } })).toBeNull();
  });
});
