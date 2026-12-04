/** plg3m3 contracts: the presets, "repeat this plan", and a Crew's usual day. Made-up ids only. */
import { describe, expect, it } from "vitest";
import { CreatePlanBody, Crew, PlanPreset, RepeatDraft, UpdateCrewBody } from "../src";

const id = "11111111-1111-4111-8111-111111111111";
const when = { planDate: "2026-12-11", proposedWindow: { start: "2026-12-11T16:30:00.000Z", end: "2026-12-11T19:00:00.000Z" } };

describe("CreatePlanBody", () => {
  it("has the three presets and the plain Simple one", () => {
    expect(PlanPreset.options).toEqual(["simple", "dinner", "drinks", "picked"]);
  });

  it("needs an occasion unless the preset is Dinner or Drinks, or it repeats a Plan", () => {
    expect(CreatePlanBody.safeParse({ ...when }).success).toBe(false);
    expect(CreatePlanBody.safeParse({ ...when, preset: "simple" }).success).toBe(false);
    expect(CreatePlanBody.safeParse({ ...when, preset: "picked" }).success).toBe(false);
    expect(CreatePlanBody.safeParse({ ...when, preset: "dinner" }).success).toBe(true);
    expect(CreatePlanBody.safeParse({ ...when, preset: "drinks" }).success).toBe(true);
    expect(CreatePlanBody.safeParse({ ...when, repeatOfPlanId: id }).success).toBe(true);
    expect(CreatePlanBody.safeParse({ ...when, occasion: "dinner" }).success).toBe(true);
  });

  it("still refuses unknown fields and a bad repeat id", () => {
    expect(CreatePlanBody.safeParse({ ...when, occasion: "dinner", nope: 1 }).success).toBe(false);
    expect(CreatePlanBody.safeParse({ ...when, repeatOfPlanId: "x" }).success).toBe(false);
  });
});

describe("a Crew's usual day", () => {
  it("is an ISO weekday 1 to 7, or null to clear it; a change must say something", () => {
    for (const d of [1, 4, 7, null]) expect(UpdateCrewBody.safeParse({ usualDay: d }).success).toBe(true);
    for (const d of [0, 8, 2.5, "4"]) expect(UpdateCrewBody.safeParse({ usualDay: d }).success).toBe(false);
    expect(UpdateCrewBody.safeParse({ name: "Thursdays" }).success).toBe(true);
    expect(UpdateCrewBody.safeParse({ name: "Thursdays", usualDay: 4 }).success).toBe(true);
    expect(UpdateCrewBody.safeParse({}).success).toBe(false);
  });

  it("is on the Crew a member reads", () => {
    const crew = { id, name: "Thursdays", cityId: null, usualDay: null, myRole: "owner", members: [], createdAt: "2026-12-03T10:00:00.000Z" };
    expect(Crew.safeParse(crew).success).toBe(true);
    expect(Crew.safeParse({ ...crew, usualDay: 4 }).success).toBe(true);
    expect(Crew.safeParse({ ...crew, usualDay: 9 }).success).toBe(false);
  });
});

describe("RepeatDraft", () => {
  it("is what \"same as last time\" fills", () => {
    const draft = {
      repeatOfPlanId: id, title: null, occasion: "dinner", crewId: id, cityId: null, areaId: null, mode: "simple", shape: "pick_place",
      headCount: null, memberIds: [], suggestedOptions: [id], lastWinnerPlaceId: id,
    };
    expect(RepeatDraft.safeParse(draft).success).toBe(true);
  });
});
