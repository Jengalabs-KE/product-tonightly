import { describe, expect, it } from "vitest";
import { AddNamedGuestBody, FeedQuery, guestAdminRoutes, GuestAnswerBody, GuestAskBody, GuestCard, GuestJoinBody, GuestPitchBody, GuestSpotsQuery, GuestLinkParams, GuestNameBody, GuestSlotsBody, GuestVoteBody, guestRoutes, PutAvailabilityBody, ResetPlanLinkQuery, routes, SearchQuery } from "../src";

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
  it("are twenty public routes in the contract (plan/25 adds suggest, and the typed words and their deletion; ps11 adds spots, pitch and ask; pt36 the seat and the line; pt38 the guest limits; pt35b still-coming), none with a user token", () => {
    const names = Object.keys(guestRoutes);
    expect(names).toHaveLength(20);
    for (const n of names) {
      expect(routes[n as keyof typeof routes].path.startsWith("/guest/plans/:linkCode")).toBe(true);
      expect(routes[n as keyof typeof routes].access).toBe("public");
    }
  });
  it("a guest pitches one listed thing and asks a short question, nothing more", () => {
    const id = "00000000-0000-4000-8000-000000000000";
    expect(GuestPitchBody.safeParse({ placeId: id }).success).toBe(true);
    expect(GuestPitchBody.safeParse({ eventId: id }).success).toBe(true);
    for (const body of [{}, { placeId: id, eventId: id }, { placeId: id, note: "hi" }]) {
      expect(GuestPitchBody.safeParse(body).success).toBe(false);
    }
    expect(GuestAskBody.safeParse({ question: "rooftop?" }).success).toBe(true);
    expect(GuestAskBody.safeParse({ question: "x".repeat(201) }).success).toBe(false);
    expect(GuestSpotsQuery.safeParse({ q: "a" }).success).toBe(false);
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
  it("the reset query is optional and strict, and the route has no body", () => {
    expect(ResetPlanLinkQuery.safeParse({}).success).toBe(true);
    expect(ResetPlanLinkQuery.safeParse({ confirm: "true" }).success).toBe(true);
    expect(ResetPlanLinkQuery.safeParse({ confirm: "yes" }).success).toBe(false);
    expect(ResetPlanLinkQuery.safeParse({ confirm: "false" }).success).toBe(false);
    expect(ResetPlanLinkQuery.safeParse({ confirm: "true", extra: "1" }).success).toBe(false);
    expect("body" in routes.resetPlanLink).toBe(false);
    expect("query" in routes.resetPlanLink).toBe(true);
  });
  it("a card carries no ids of other guests", () => {
    const card = { planId: "p", status: "voting", mode: "simple", shape: "pick_place", title: null, area: null, date: null, window: null, cutoff: null,
      organiser: null, inCount: 0, options: [], winner: null, you: null, names: null, plusGuests: 0 };
    expect(GuestCard.safeParse(card).success).toBe(true);
    expect(GuestCard.safeParse({ ...card, guestId: "x" }).success).toBe(false);
  });
  it("a card on a \"when?\" plan lists its slots, with a count only after the guest's own tap", () => {
    const card = { planId: "p", status: "voting", mode: "open", shape: "pick_time", title: null, area: null, date: null, window: null, cutoff: null,
      organiser: null, inCount: 0, options: [], winner: null, you: null, names: null, plusGuests: 0 };
    const slot = { slotId: "s1", startsAt: "2026-12-05T16:30:00.000Z", works: null, mine: false };
    expect(GuestCard.safeParse({ ...card, slots: [slot, { ...slot, slotId: "s2", works: 2, mine: true }] }).success).toBe(true);
    expect(GuestCard.safeParse({ ...card, slots: [{ ...slot, who: ["x"] }] }).success).toBe(false);
  });
  it("slot taps: at most 3 ids, all UUIDs; a member's tap is not allowed with can't", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect(GuestSlotsBody.safeParse({ slotIds: [] }).success).toBe(true);
    expect(GuestSlotsBody.safeParse({ slotIds: [id, id, id] }).success).toBe(true);
    expect(GuestSlotsBody.safeParse({ slotIds: [id, id, id, id] }).success).toBe(false);
    expect(GuestSlotsBody.safeParse({ slotIds: ["x"] }).success).toBe(false);
    expect(PutAvailabilityBody.safeParse({ answer: "works", slotIds: [id] }).success).toBe(true);
    expect(PutAvailabilityBody.safeParse({ answer: "works" }).success).toBe(true);
    expect(PutAvailabilityBody.safeParse({ answer: "cant", slotIds: [] }).success).toBe(false);
    expect(PutAvailabilityBody.safeParse({ answer: "works", slotIds: [id, id, id, id] }).success).toBe(false);
  });
  it("the organiser's routes all need a signed-in user, and a chip is optional on the card", () => {
    const names = Object.keys(guestAdminRoutes);
    expect(names).toHaveLength(7);
    for (const n of names) expect(routes[n as keyof typeof routes].access).toBe("user");
    expect(AddNamedGuestBody.safeParse({ firstName: " " }).success).toBe(false);
    const card = { planId: "p", status: "voting", mode: "simple", shape: "pick_place", title: null, area: null, date: null, window: null, cutoff: null,
      organiser: null, inCount: 0, options: [], winner: null, you: null, names: null, plusGuests: 0 };
    expect(GuestCard.safeParse({ ...card, chips: [{ chipId: "00000000-0000-4000-8000-000000000000", firstName: "Baraka" }] }).success).toBe(true);
    expect(GuestCard.safeParse({ ...card, chips: [{ chipId: "x", firstName: "Baraka" }] }).success).toBe(false);
  });
});
