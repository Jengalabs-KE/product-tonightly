import { describe, expect, it } from "vitest";
import { FeedQuery, SearchQuery, GuestAnswerBody, GuestCard, GuestJoinBody, GuestLinkParams, GuestNameBody, GuestVoteBody, guestRoutes, routes } from "../src";

describe("pointFrom marker (pex31)", () => {
  it("accepts device, area and map_pick, and a missing marker, on search and feeds", () => {
    for (const pointFrom of ["device", "area", "map_pick"]) {
      expect(SearchQuery.safeParse({ lat: "-1.2", lng: "36.8", pointFrom }).success, pointFrom).toBe(true);
      expect(FeedQuery.safeParse({ lat: "-1.2", lng: "36.8", pointFrom }).success, pointFrom).toBe(true);
    }
    expect(SearchQuery.safeParse({ lat: "-1.2", lng: "36.8" }).success).toBe(true);
    expect(FeedQuery.safeParse({ lat: "-1.2", lng: "36.8" }).success).toBe(true);
    expect(SearchQuery.parse({ lat: "-1.2", lng: "36.8" }).pointFrom).toBeUndefined();
  });
  it("refuses any other value", () => {
    for (const pointFrom of ["", "gps", "named_place", "DEVICE", "home", "1"]) {
      expect(SearchQuery.safeParse({ lat: "-1.2", lng: "36.8", pointFrom }).success, pointFrom).toBe(false);
      expect(FeedQuery.safeParse({ lat: "-1.2", lng: "36.8", pointFrom }).success, pointFrom).toBe(false);
    }
  });
  it("a date `from` still means a date on search", () => {
    expect(SearchQuery.safeParse({ from: "2026-12-05T18:00:00Z" }).success).toBe(true);
    expect(SearchQuery.safeParse({ from: "device" }).success).toBe(false);
  });
});

describe("guest routes", () => {
  it("are five public routes in the contract, none with a user token", () => {
    const names = Object.keys(guestRoutes);
    expect(names).toHaveLength(5);
    for (const n of names) {
      expect(routes[n as keyof typeof routes].path.startsWith("/guest/plans/:linkCode")).toBe(true);
      expect(routes[n as keyof typeof routes].access).toBe("public");
    }
  });
  it("check link codes, names, votes and answers", () => {
    expect(GuestLinkParams.safeParse({ linkCode: "abc" }).success).toBe(false);
    expect(GuestLinkParams.safeParse({ linkCode: "Abc234XyzQ" }).success).toBe(true);
    expect(GuestNameBody.safeParse({ firstName: "   " }).success).toBe(false);
    expect(GuestNameBody.parse({ firstName: " Amani " }).firstName).toBe("Amani");
    expect(GuestJoinBody.safeParse({}).success).toBe(true);
    expect(GuestVoteBody.safeParse({ pitchId: "00000000-0000-4000-8000-000000000000", value: "love" }).success).toBe(false);
    expect(GuestAnswerBody.safeParse({ state: "maybe" }).success).toBe(false);
  });
  it("a card carries no ids of other guests", () => {
    const card = { planId: "p", status: "voting", mode: "simple", shape: "pick_place", title: null, area: null, date: null, window: null, cutoff: null,
      organiser: null, inCount: 0, options: [], winner: null, you: null, names: null, plusGuests: 0 };
    expect(GuestCard.safeParse(card).success).toBe(true);
    expect(GuestCard.safeParse({ ...card, guestId: "x" }).success).toBe(false);
  });
});
