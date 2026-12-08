import { describe, expect, it } from "vitest";
import { PlaceResponse, PlaceSearchQuery, SearchQuery, VIBE_TAGS } from "../src";

describe("pt26 vibe tags and Explore chips in the contract", () => {
  it("has the four vibe tags, each a shared tag slug with what the apps show", () => {
    expect(VIBE_TAGS.map((v) => v.label)).toEqual(["Date night", "Chill", "With friends", "Quick bite"]);
    expect(VIBE_TAGS.map((v) => v.slug)).toEqual(["good-for-dates", "chill", "with-friends", "quick-bite"]);
  });

  it("reads vibes from the query string and refuses one that is not on the list", () => {
    expect(SearchQuery.parse({ vibes: "chill,good-for-dates" }).vibes).toEqual(["chill", "good-for-dates"]);
    expect(SearchQuery.safeParse({ vibes: "romantic" }).success).toBe(false);
  });

  it("a search without vibes parses as before", () => {
    const q = SearchQuery.parse({ openNow: "true", radiusKm: "2", minRating: "4", maxPriceMinor: "250000" });
    expect(q).toMatchObject({ openNow: true, radiusKm: 2, minRating: 4, maxPriceMinor: 250000 });
    expect(q.vibes).toBeUndefined();
  });

  it("goingOut reads like openNow in the query string, and is off when not sent", () => {
    for (const v of ["true", "1"]) {
      expect(SearchQuery.parse({ goingOut: v }).goingOut).toBe(true);
      expect(PlaceSearchQuery.parse({ goingOut: v }).goingOut).toBe(true);
    }
    for (const v of ["false", "0"]) {
      expect(SearchQuery.parse({ goingOut: v }).goingOut).toBe(false);
      expect(PlaceSearchQuery.parse({ goingOut: v }).goingOut).toBe(false);
    }
    expect(SearchQuery.parse({}).goingOut).toBeUndefined();
    expect(PlaceSearchQuery.parse({}).goingOut).toBeUndefined();
    expect(SearchQuery.safeParse({ goingOut: "maybe" }).success).toBe(false);
  });

  it("a place reply may carry vibes; an older reply without them still parses", () => {
    const place = {
      id: "00000000-0000-4000-8000-000000000001", name: "Test Place", category: "food", subcategory: null,
      location: { lat: -1.29, lng: 36.82 }, areaId: null, priceBand: null, pricePerHeadMinor: null, currency: null,
      status: "open", isClaimed: false, distanceM: null, address: null, cityId: null, phone: null, whatsapp: null,
      website: null, instagram: null, hours: null, bookingMethod: null, groupCapacity: null, ageLimit: null,
      description: null, opensOn: null, lastVerified: null, lastSeen: null, credits: [],
    };
    expect(PlaceResponse.parse({ place: { ...place, vibes: ["chill"] } }).place.vibes).toEqual(["chill"]);
    expect(PlaceResponse.parse({ place }).place.vibes).toBeUndefined();
  });
});
