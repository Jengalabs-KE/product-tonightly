import { describe, expect, it } from "vitest";
import { AdvisoryList, AdvisoryListQuery, EventList, FeedResponse, routes, SearchResponse } from "../src/index";

/** Area advisories (ps30): the public list, and the optional lists on search, feeds and events. Made-up ids. */
const ID = "00000000-0000-4000-8000-0000000d0001";
const AREA = "00000000-0000-4000-8000-0000000a0001";
const CITY = "00000000-0000-4000-8000-0000000c0001";
const advisory = { id: ID, areaId: AREA, areaName: "CBD", cityId: CITY, level: "hide", message: "Made-up protest march: roads closed.", firstDay: "2026-12-10", lastDay: "2026-12-10" };

describe("area advisories", () => {
  it("GET /advisories is public and takes a city and a moment", () => {
    expect(routes.listAdvisories).toMatchObject({ method: "GET", path: "/advisories", access: "public" });
    expect(AdvisoryListQuery.safeParse({ cityId: CITY, at: "2026-12-10T16:00:00Z" }).success).toBe(true);
    expect(AdvisoryListQuery.safeParse({ cityId: "cbd" }).success).toBe(false);
    expect(AdvisoryListQuery.safeParse({ raisedBy: ID }).success).toBe(false);
    expect(AdvisoryList.safeParse({ at: "2026-12-10T16:00:00Z", advisories: [advisory] }).success).toBe(true);
    expect(AdvisoryList.safeParse({ at: "2026-12-10T16:00:00Z", advisories: [{ ...advisory, level: "close" }] }).success).toBe(false);
  });

  it("search, feeds and the events list may carry the advisories, and old answers without them still parse", () => {
    const understood = { text: "", areaIds: [], areas: [], categories: [], boostCategories: [], subcategories: [], tags: [], diets: [], corrections: [] };
    expect(SearchResponse.safeParse({ results: [], understood, hasMore: false, tookMs: 1 }).success).toBe(true);
    expect(SearchResponse.safeParse({ results: [], understood, hasMore: false, tookMs: 1, advisories: [advisory] }).success).toBe(true);
    expect(FeedResponse.safeParse({ feed: "for_you", items: [], page: 0, hasMore: false, tookMs: 1, advisories: [advisory] }).success).toBe(true);
    const event = {
      id: ID, title: "Test gig", category: "music", startsAt: "2026-12-11T17:00:00Z", endsAt: null, placeId: null, venueText: null,
      priceFromMinor: null, currency: null, status: "scheduled", label: "found", lastChecked: null,
    };
    expect(EventList.safeParse({ events: [event] }).success).toBe(true);
    expect(EventList.safeParse({ events: [{ ...event, advisory: { id: ID, areaId: AREA, level: "warn", message: "Expect slow traffic." } }], advisories: [advisory] }).success).toBe(true);
  });
});
