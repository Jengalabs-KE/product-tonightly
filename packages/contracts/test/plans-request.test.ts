/** pbp62 contracts: a plan made from an Ask (the one input type, and what the plan keeps). Made-up ids only. */
import { describe, expect, it } from "vitest";
import { CreatePlanBody, Plan, PlanRequest, PlanRequestInput } from "../src";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const when = { planDate: "2026-12-11", proposedWindow: { start: "2026-12-11T16:30:00.000Z", end: "2026-12-11T19:00:00.000Z" } };

/** "Tonight, Westlands, 4 people, 2,000 each", with the 3 cards the Ask showed. */
const request = {
  planDate: "2026-12-11",
  window: { start: "2026-12-11T16:30:00.000Z", end: "2026-12-11T19:00:00.000Z" },
  areaId: id(10),
  budgetPerHeadMinor: 200_000,
  currency: "KES",
  headCount: 4,
  cards: [{ placeId: id(1) }, { placeId: id(2) }, { eventId: id(3) }],
};

describe("PlanRequestInput", () => {
  it("takes the five fields and the cards", () => {
    const r = PlanRequestInput.safeParse(request);
    expect(r.success).toBe(true);
  });

  it("needs only the day, the window and one card; the rest may be left out", () => {
    expect(PlanRequestInput.safeParse({ planDate: request.planDate, window: request.window, cards: [{ placeId: id(1) }] }).success).toBe(true);
    expect(PlanRequestInput.safeParse({ ...request, cards: [] }).success).toBe(false);
    expect(PlanRequestInput.safeParse({ ...request, planDate: undefined }).success).toBe(false);
    expect(PlanRequestInput.safeParse({ ...request, window: undefined }).success).toBe(false);
  });

  it("a budget needs its currency", () => {
    expect(PlanRequestInput.safeParse({ ...request, currency: undefined }).success).toBe(false);
    expect(PlanRequestInput.safeParse({ ...request, budgetPerHeadMinor: undefined, currency: undefined }).success).toBe(true);
    expect(PlanRequestInput.safeParse({ ...request, budgetPerHeadMinor: -1 }).success).toBe(false);
    expect(PlanRequestInput.safeParse({ ...request, currency: "kes" }).success).toBe(false);
  });

  it("a head count is 1 to 40 and at most 6 cards", () => {
    expect(PlanRequestInput.safeParse({ ...request, headCount: 0 }).success).toBe(false);
    expect(PlanRequestInput.safeParse({ ...request, headCount: 41 }).success).toBe(false);
    const seven = Array.from({ length: 7 }, (_, i) => ({ placeId: id(i + 1) }));
    expect(PlanRequestInput.safeParse({ ...request, cards: seven }).success).toBe(false);
  });

  it("a card is exactly one of a place or an event, and carries no label or link of its own", () => {
    expect(PlanRequestInput.safeParse({ ...request, cards: [{ placeId: id(1), eventId: id(2) }] }).success).toBe(false);
    expect(PlanRequestInput.safeParse({ ...request, cards: [{ reason: "x" }] }).success).toBe(false);
    // A personal line from the caller is refused, not kept.
    expect(PlanRequestInput.safeParse({ ...request, cards: [{ placeId: id(1), reason: "You've been here 3 times" }] }).success).toBe(false);
    // The trust label and the sources are read from our data. A phone cannot send its own.
    expect(PlanRequestInput.safeParse({ ...request, cards: [{ placeId: id(1), trust: "verified" }] }).success).toBe(false);
    expect(PlanRequestInput.safeParse({ ...request, cards: [{ placeId: id(1), sources: [{ url: "https://x.example" }] }] }).success).toBe(false);
  });
});

describe("CreatePlanBody with a request", () => {
  it("is one input: the request alone is enough with an occasion", () => {
    expect(CreatePlanBody.safeParse({ occasion: "birthday", request }).success).toBe(true);
    expect(CreatePlanBody.safeParse({ preset: "dinner", request }).success).toBe(true);
  });

  it("does not also take the fields the request brings", () => {
    expect(CreatePlanBody.safeParse({ occasion: "birthday", request, ...when }).success).toBe(false);
    expect(CreatePlanBody.safeParse({ occasion: "birthday", request, planDate: when.planDate }).success).toBe(false);
    expect(CreatePlanBody.safeParse({ occasion: "birthday", request, areaId: id(10) }).success).toBe(false);
    expect(CreatePlanBody.safeParse({ occasion: "birthday", request, headCount: 4 }).success).toBe(false);
    expect(CreatePlanBody.safeParse({ occasion: "birthday", request, options: [id(1), id(2)] }).success).toBe(false);
    expect(CreatePlanBody.safeParse({ occasion: "birthday", request, repeatOfPlanId: id(9) }).success).toBe(false);
  });

  it("still says what the plan is for", () => {
    expect(CreatePlanBody.safeParse({ request }).success).toBe(false);
  });

  it("without a request, the day and the window are still needed (older apps)", () => {
    expect(CreatePlanBody.safeParse({ occasion: "dinner" }).success).toBe(false);
    expect(CreatePlanBody.safeParse({ occasion: "dinner", planDate: when.planDate }).success).toBe(false);
    expect(CreatePlanBody.safeParse({ occasion: "dinner", ...when }).success).toBe(true);
  });
});

describe("what the plan keeps", () => {
  const kept = {
    planDate: "2026-12-11",
    window: request.window,
    areaId: id(10),
    budgetPerHeadMinor: 200_000,
    currency: "KES",
    headCount: 4,
    cards: [
      {
        placeId: id(1), eventId: null, pitchId: id(21), name: "Kito Grill", trust: "verified" as const,
        sources: [{ label: "Venue", url: "https://kito.example/", seenAt: "2026-12-04T08:00:00.000Z" }],
        reason: "Good for big groups", checkedAt: "2026-12-04T08:00:00.000Z",
      },
    ],
  };

  it("reads back with sources and trust labels", () => {
    expect(PlanRequest.safeParse(kept).success).toBe(true);
    expect(PlanRequest.safeParse({ ...kept, cards: [{ ...kept.cards[0], trust: "great" }] }).success).toBe(false);
  });

  it("is optional on a Plan, so a plan made the old way still parses", () => {
    const base = {
      id: id(50), title: null, occasion: "dinner", kind: "plan", status: "voting", crewId: null, cityId: null, areaId: null,
      planDate: "2026-12-11", proposedWindow: request.window, agreedWindow: null, deadline: null, extended: false,
      settings: { anonymousPitches: false, openVoting: false, showPitchedBy: false, tillyPicks: true, pitchLimit: null, anyoneWithLink: true, approvalNeeded: false },
      linkCode: null, keycode: null, organiserId: id(60), myRole: "organiser", myState: "in", members: [],
      pitchAllowance: { limit: 3, used: 0, left: 3 }, version: 1, createdAt: "2026-12-04T08:00:00.000Z",
    };
    expect(Plan.safeParse(base).success).toBe(true);
    expect(Plan.safeParse({ ...base, request: null }).success).toBe(true);
    expect(Plan.safeParse({ ...base, request: kept }).success).toBe(true);
  });
});
