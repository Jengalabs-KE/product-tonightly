import { describe, expect, it } from "vitest";
import { GuestAnswerBody, GuestCard, GuestJoinBody, GuestLinkParams, GuestNameBody, GuestSlotsBody, GuestVoteBody, PutAvailabilityBody, guestRoutes, routes } from "../src";

describe("guest routes", () => {
  it("are six public routes in the contract, none with a user token", () => {
    const names = Object.keys(guestRoutes);
    expect(names).toHaveLength(6);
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
});
