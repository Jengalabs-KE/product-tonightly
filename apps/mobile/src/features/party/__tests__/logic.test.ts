import { CreatePartyBody } from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import { createBody, draftProblem, newDraft, partyInvite, partyLink, partyTypeLabel, statusLine } from "../logic/party";

const now = new Date("2026-12-02T09:00:00Z");
const ok = { ...newDraft("2026-12-02"), title: "Amani's 30th" };

describe("party draft", () => {
  it("defaults to tomorrow, 7 to 11pm, host lets guests in", () => {
    const d = newDraft("2026-12-02");
    expect(d.day).toBe("2026-12-03");
    expect(d.window).toEqual([19 * 60, 23 * 60]);
    expect(d.approvalNeeded).toBe(true);
    expect(draftProblem(d, now)).toMatch(/name/);
  });

  it("builds a body the contract accepts, with the window in the city's time", () => {
    const body = createBody({ ...ok, address: "  12 Fixture Court, Kilimani ", questions: [" Any food? ", ""], plusOnes: 1, adultsOnly: true });
    const parsed = CreatePartyBody.parse(body);
    expect(parsed.window).toEqual({ start: "2026-12-03T19:00:00+03:00", end: "2026-12-03T23:00:00+03:00" });
    expect(parsed.address).toBe("12 Fixture Court, Kilimani");
    expect(parsed.questions).toEqual(["Any food?"]);
    expect(parsed.adultsOnly).toBe(true);
  });

  it("leaves the address out when it is empty, and runs past midnight into the next day", () => {
    const body = createBody({ ...ok, window: [21 * 60, 26 * 60] });
    expect("address" in body).toBe(false);
    expect(CreatePartyBody.parse(body).window.end).toBe("2026-12-04T02:00:00+03:00");
  });

  it("catches what the API would refuse, in plain words", () => {
    expect(draftProblem(ok, now)).toBeNull();
    expect(draftProblem({ ...ok, window: [20 * 60, 20 * 60] }, now)).toMatch(/end after/);
    expect(draftProblem({ ...ok, day: "2026-12-02", window: [12 * 60, 14 * 60] }, now)).toMatch(/too soon/);
    expect(draftProblem({ ...ok, address: "abc" }, now)).toMatch(/full address/);
    expect(draftProblem({ ...ok, questions: ["Food?", "food?"] }, now)).toMatch(/once/);
    expect(draftProblem({ ...ok, questions: ["a", "b", "c", "d", "e", "f"] }, now)).toMatch(/up to 5/);
    expect(draftProblem({ ...ok, title: "x".repeat(81) }, now)).toMatch(/80/);
  });
});

describe("sharing", () => {
  it("links to the web guest page and never carries the address", () => {
    expect(partyLink("AbC123xy")).toMatch(/\/party\/AbC123xy$/);
    const msg = partyInvite({ host: "Amani", title: "Amani's 30th", planDate: "2026-12-05", window: { start: "2026-12-05T19:00:00+03:00", end: "2026-12-05T23:00:00+03:00" } }, "AbC123xy");
    expect(msg).toMatch(/^Amani invited you to Amani's 30th, Saturday/);
    expect(msg).toMatch(/no app needed: .*\/party\/AbC123xy$/);
  });

  it("names types and states in words", () => {
    expect(partyTypeLabel("nyama_choma")).toBe("Nyama choma");
    expect(statusLine("cancelled")).toBe("Called off");
    expect(statusLine("open", { going: 3, maybe: 1, waiting: 2, plusOnes: 1 })).toBe("4 going · 1 maybe · 2 waiting for you");
  });
});
