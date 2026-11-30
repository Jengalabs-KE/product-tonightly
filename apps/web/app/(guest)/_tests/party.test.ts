import { beforeAll, describe, expect, it } from "vitest";
import { partyTypeLabel, rsvpProblem, type PartyPreview } from "../_lib/party";
import { mockPreview, mockRsvp, mockView, partyMockOn } from "../_lib/party-mock";

const base: PartyPreview = {
  planId: "p", title: "Kevin's birthday", type: "birthday", hostFirstName: "Kevin", planDate: "2027-02-13", window: null,
  areaName: "Kilimani", adultsOnly: true, plusOnesAllowed: 1, rsvpDeadline: null, questions: ["Any food we should know about?"],
  approvalNeeded: true, joinable: true, rsvpOpen: true, goingCount: 4,
};

describe("RSVP rules", () => {
  it("needs the 18+ answer to come to an 18+ party, not to decline", () => {
    expect(rsvpProblem(base, { answer: "going", answers: {}, plusOnes: 0, confirmed18Plus: false })).toMatch(/18/);
    expect(rsvpProblem(base, { answer: "cant", answers: {}, plusOnes: 0, confirmed18Plus: false })).toBeNull();
    expect(rsvpProblem(base, { answer: "maybe", answers: {}, plusOnes: 1, confirmed18Plus: true })).toBeNull();
  });
  it("holds plus-ones and answers to the invite", () => {
    expect(rsvpProblem(base, { answer: "going", answers: {}, plusOnes: 2, confirmed18Plus: true })).toMatch(/up to 1/);
    expect(rsvpProblem({ ...base, plusOnesAllowed: 0 }, { answer: "going", answers: {}, plusOnes: 1, confirmed18Plus: true })).toMatch(/no plus-ones/);
    expect(rsvpProblem(base, { answer: "going", answers: { "Made up?": "x" }, plusOnes: 0, confirmed18Plus: true })).toMatch(/isn't on this invite/);
    expect(rsvpProblem(base, { answer: "going", answers: { "Any food we should know about?": "x".repeat(301) }, plusOnes: 0, confirmed18Plus: true })).toMatch(/300/);
  });
  it("names party types in words", () => {
    expect(partyTypeLabel("house_party")).toBe("House party");
    expect(partyTypeLabel(null)).toBe("Party");
  });
});

describe("the local party mock (fixture party)", () => {
  const code = "WRD7DAC6";
  beforeAll(() => {
    process.env.GUEST_PARTY_MOCK = "1";
    process.env.TONIGHTLY_ENV = "test";
  });
  it("is on only with the flag in a local or test environment", () => {
    for (const env of ["production", "staging", undefined]) {
      if (env) process.env.TONIGHTLY_ENV = env;
      else delete process.env.TONIGHTLY_ENV;
      expect(partyMockOn()).toBe(false);
    }
    process.env.TONIGHTLY_ENV = "local";
    expect(partyMockOn()).toBe(true);
    process.env.GUEST_PARTY_MOCK = "0";
    expect(partyMockOn()).toBe(false);
    process.env.GUEST_PARTY_MOCK = "1";
    process.env.TONIGHTLY_ENV = "test";
  });
  it("never puts the address in the preview", () => {
    const p = mockPreview(code)!;
    expect(p.title).toBe("Kevin's birthday");
    expect(JSON.stringify(p)).not.toMatch(/Fixture Court/);
  });
  it("shows the address only after the host accepts", () => {
    const t0 = 1_000_000;
    expect(mockView(code, "guest-a", t0)!.address).toBeNull();
    const v = mockRsvp(code, "guest-a", { answer: "going", answers: {}, plusOnes: 0, confirmed18Plus: true }, t0)!;
    expect(v.rsvp?.accepted).toBe(false);
    expect(v.address).toBeNull();
    const later = mockView(code, "guest-a", t0 + 5000)!;
    expect(later.rsvp?.accepted).toBe(true);
    expect(later.address).toMatch(/Fixture Court/);
    // Another guest still sees nothing.
    expect(mockView(code, "guest-b", t0 + 5000)!.address).toBeNull();
  });
  it("hides the address again after a can't-go", () => {
    const v = mockRsvp(code, "guest-a", { answer: "cant", answers: {}, plusOnes: 0, confirmed18Plus: false }, 2_000_000)!;
    expect(v.address).toBeNull();
    expect(mockView(code, "guest-a", 3_000_000)!.address).toBeNull();
  });
});
