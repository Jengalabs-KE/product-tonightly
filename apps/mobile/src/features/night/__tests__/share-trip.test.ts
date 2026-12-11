import { describe, expect, it } from "vitest";
import { askNoteText, askOffer, crewAskedMe, shareTripMessage } from "../logic/homeSafe";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";
const people = [
  { id: A, state: "in" as const, me: true },
  { id: B, state: "in" as const, me: false },
  { id: C, state: "out" as const, me: false },
];
const view = (o: { homeSafe?: string[]; ask?: { lastAt: string; nextAt: string; toMe?: boolean } | null; meHome?: boolean } = {}) => ({
  planId: "44444444-4444-4444-8444-444444444444", here: [], went: { yes: 0, no: 0 },
  homeSafe: (o.homeSafe ?? []).map((userId) => ({ userId, at: "2026-12-05T21:00:00.000Z" })),
  me: { hereAt: null, homeSafeAt: o.meHome ? "2026-12-05T21:00:00.000Z" : null, went: null },
  ask: o.ask ?? null,
});
const T = Date.parse("2026-12-05T22:00:00.000Z");

describe("Home safe? offer", () => {
  it("is offered to someone in while a friend still in isn't home; someone who left doesn't count", () => {
    expect(askOffer(people, view(), T)).toEqual({ kind: "ready", notHome: 1, guests: 0 });
  });
  it("is not offered when everyone else in is home, to a maybe, or before the marks load", () => {
    expect(askOffer(people, view({ homeSafe: [B] }), T)).toEqual({ kind: "hidden" });
    expect(askOffer(people.map((p) => (p.me ? { ...p, state: "maybe" as const } : p)), view(), T)).toEqual({ kind: "hidden" });
    expect(askOffer(people, undefined, T)).toEqual({ kind: "hidden" });
  });
  it("a web guest is never offered the ask", () => {
    expect(askOffer(people.map((p) => (p.me ? { ...p, guest: true } : p)), view(), T)).toEqual({ kind: "hidden" });
  });
  it("a guest still in is not counted; only guests left means no ask, just a line to message them", () => {
    const G = "55555555-5555-4555-8555-555555555555";
    const withGuest = [...people, { id: G, state: "in" as const, me: false, guest: true }];
    expect(askOffer(withGuest, view(), T)).toEqual({ kind: "ready", notHome: 1, guests: 1 });
    expect(askOffer(withGuest, view({ homeSafe: [B] }), T)).toEqual({ kind: "guests", guests: 1 });
  });
  it("the result says 'sent to' friends with the app and never that they get a notification", () => {
    const night = view();
    const sent = askNoteText({ outcome: "sent", asked: 2, night }, { planDate: "2026-12-05", tz: "Africa/Nairobi" });
    expect(sent).toBe("Sent to 2 friends with the Plansy app. It reaches them only if their Plansy notifications are on. Guests without the app aren't asked: message them yourself.");
    expect(sent).not.toMatch(/they get a notification/i);
    expect(askNoteText({ outcome: "nobody_to_ask", asked: 0, night }, { planDate: "2026-12-05", tz: "Africa/Nairobi" })).toContain("message them yourself");
  });
  it("waits until the next ask may go, then offers again", () => {
    const ask = { lastAt: "2026-12-05T21:50:00.000Z", nextAt: "2026-12-05T22:20:00.000Z" };
    expect(askOffer(people, view({ ask }), T)).toMatchObject({ kind: "wait" });
    expect(askOffer(people, view({ ask }), Date.parse(ask.nextAt))).toEqual({ kind: "ready", notHome: 1, guests: 0 });
  });
  it("the home-safe screen asks 'Did you get home?' only after a friend asked and before you said so", () => {
    const ask = { lastAt: "2026-12-05T21:50:00.000Z", nextAt: "2026-12-05T22:20:00.000Z" };
    expect(crewAskedMe(view({ ask: { ...ask, toMe: true } }))).toBe(true);
    expect(crewAskedMe(view({ ask: { ...ask, toMe: true }, meHome: true }))).toBe(false);
    expect(crewAskedMe(view({ ask: { ...ask, toMe: false } }))).toBe(false); // the asker, or someone not asked
    expect(crewAskedMe(view({ ask }))).toBe(false);
    expect(crewAskedMe(view())).toBe(false);
  });
});

/**
 * "Share my trip" (T42): leaving the venue now, will say when home. Names the place being left, and
 * never carries a home address, a pin, a map link or any location.
 */
describe("share my trip", () => {
  it("names the venue being left and says they'll message when home", () => {
    expect(shareTripMessage("Saffron Yard", "Amani")).toBe("Amani here: I'm leaving Saffron Yard now and heading home. I'll message you when I'm home. Sent from Plansy.");
  });

  it("reads right without a venue or a name", () => {
    expect(shareTripMessage(null, null)).toBe("I'm leaving now and heading home. I'll message you when I'm home. Sent from Plansy.");
    expect(shareTripMessage("   ", null)).toBe("I'm leaving now and heading home. I'll message you when I'm home. Sent from Plansy.");
  });

  it("carries no address, no pin and no link, with or without a venue", () => {
    for (const t of [shareTripMessage("Saffron Yard", "Amani"), shareTripMessage(null, "Amani"), shareTripMessage(null, null)]) {
      expect(t).not.toMatch(/https?:|maps|www\.|-?\d+\.\d{3,}/i);
      expect(t).not.toMatch(/location|address|Mpaka|Westlands/i);
    }
  });

  it("keeps the venue name on one short line", () => {
    const t = shareTripMessage("Saffron\nYard ".repeat(30), null);
    expect(t).not.toContain("\n");
    expect(t.length).toBeLessThan(200);
  });
});
