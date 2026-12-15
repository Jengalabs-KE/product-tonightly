// Made-up test data only.
import { describe, expect, it } from "vitest";
import { GuestJoinBody, GuestLimitsResponse, NeedsResponse, PutGuestLimitsBody, PutNeedsBody, PutSensitiveBody, routes, Sensitive } from "../src";

const area = "00000000-0000-4000-8000-000000000001";

describe("pt38 limits contracts", () => {
  it("a member sets, changes and clears the three limits for a plan", () => {
    expect(PutNeedsBody.safeParse({ diet: ["vegetarian"], allergies: ["peanut"], budgetCapMinor: 150000, cantTravelAreaIds: [area] }).success).toBe(true);
    expect(PutNeedsBody.safeParse({ diet: [], allergies: [], budgetCapMinor: null, cantTravelAreaIds: [] }).success).toBe(true);
    expect(PutNeedsBody.safeParse({ cantTravelAreaIds: ["not-a-uuid"] }).success).toBe(false);
    expect(PutNeedsBody.safeParse({ name: "x" }).success).toBe(false);
  });
  it("the taste profile holds the same three, and a partial write is allowed", () => {
    expect(PutSensitiveBody.safeParse({ maxSpendMinor: 200000, cantTravelAreaIds: [area], diet: ["vegan"], allergies: ["nuts"] }).success).toBe(true);
    expect(PutSensitiveBody.safeParse({ maxSpendMinor: null, cantTravelAreaIds: [] }).success).toBe(true);
    expect(Object.keys(Sensitive.shape)).toEqual(expect.arrayContaining(["diet", "allergies", "maxSpendMinor", "cantTravelAreaIds"]));
  });
  it("the needs answer carries a pre-fill from the profile", () => {
    const needs = { budgetCapMinor: null, currency: null, notTonight: [], startAreaId: null, startPoint: null, diet: [], allergies: [], cantTravelAreaIds: [] };
    const prefill = { diet: ["vegan"], allergies: [], maxSpendMinor: 1000, currency: "KES", cantTravelAreaIds: [] };
    expect(NeedsResponse.safeParse({ needs: null, prefill }).success).toBe(true);
    expect(NeedsResponse.safeParse({ needs }).success).toBe(true);
  });
  it("a guest sets limits at join, and later; unknown fields are refused", () => {
    const limits = { diet: ["vegetarian"], allergies: ["shellfish"], maxSpendMinor: 100000, cantTravelAreaIds: [area], consent: true };
    expect(PutGuestLimitsBody.safeParse(limits).success).toBe(true);
    expect(GuestJoinBody.safeParse({ firstName: "Amani", limits }).success).toBe(true);
    expect(PutGuestLimitsBody.safeParse({ ...limits, name: "Amani" }).success).toBe(false);
    expect(PutGuestLimitsBody.safeParse({ diet: [], allergies: [], maxSpendMinor: null, cantTravelAreaIds: [] }).success).toBe(true);
  });
  it("the guest answer holds only their own limits, nothing about anyone else", () => {
    expect(GuestLimitsResponse.safeParse({ limits: null }).success).toBe(true);
    expect(GuestLimitsResponse.safeParse({ limits: { diet: [], allergies: [], maxSpendMinor: null, currency: null, cantTravelAreaIds: [] } }).success).toBe(true);
    expect(GuestLimitsResponse.safeParse({ limits: { diet: [], allergies: [], maxSpendMinor: null, currency: null, cantTravelAreaIds: [], guestId: "x" } }).success).toBe(false);
  });
  it("the guest limit routes are public routes under the guest link", () => {
    for (const n of ["getGuestLimits", "putGuestLimits", "deleteGuestLimits"] as const) {
      expect(routes[n].path).toBe("/guest/plans/:linkCode/limits");
      expect(routes[n].access).toBe("public");
    }
  });
});
