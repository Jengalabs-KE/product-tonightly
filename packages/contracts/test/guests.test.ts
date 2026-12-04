import { describe, expect, it } from "vitest";
import { AddNamedGuestBody, guestAdminRoutes, GuestAnswerBody, GuestCard, GuestJoinBody, GuestLinkParams, GuestNameBody, GuestVoteBody, guestRoutes, ResetPlanLinkQuery, routes } from "../src";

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
