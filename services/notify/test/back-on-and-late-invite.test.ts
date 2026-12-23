import { describe, expect, it } from "vitest";
import { typeDef } from "../src/catalogue";
import { DEFAULT_CONFIG } from "../src/config";
import { decide, type Facts, type PlanFacts } from "../src/policy";
import { render } from "../src/templates";
import { zoned } from "../src/time";

// "Back on" after a called-off plan is brought back, and invites sent once a plan is decided.
const TZ = "Africa/Nairobi";
const at = (hhmm: string, date = "2027-02-05") => zoned(date, hhmm, TZ);
const OPEN = ["draft", "gathering", "voting"];
const DECIDED = ["locked", "booking", "booked"];

function facts(type: string, status: string, o: Partial<PlanFacts> = {}, had: { counted: number; changes: number } | null = null): Facts {
  const now = at("12:00");
  return {
    now,
    tz: TZ,
    def: typeDef(type)!,
    createdAt: now,
    expiresAt: null,
    crewId: null,
    user: { status: "active", deleted: false, kind: "member" },
    consent: { notifications: true, whatsapp: true, marketing: true, notificationsWording: "C-NOT-2", whatsappWording: "c-war-2" },
    prefs: { all: null, type: null },
    devices: 1,
    whatsapp: { linked: true, optedOut: false },
    plan: { status, start: at("20:00", "2027-02-10"), date: "2027-02-10", member: { state: "in", approved: true }, isOrganiser: false, startMoved: false, ...o },
    counts: { today: 0, todayCapped: 0, week: 0, sameType: 0, ...(had ? { planCap: had } : {}) },
  };
}

describe("back on (plan_restored) is delivered", () => {
  for (const status of [...OPEN, ...DECIDED]) {
    it(`on a ${status} plan, also to someone who said they can't make it, past the plan's message cap`, () => {
      expect(decide(facts("plan_restored", status), DEFAULT_CONFIG)).toMatchObject({ action: "send", channel: "push" });
      expect(decide(facts("plan_restored", status, { member: { state: "out", approved: true } }), DEFAULT_CONFIG)).toMatchObject({ action: "send" });
      expect(decide(facts("plan_restored", status, {}, { counted: 9, changes: 3 }), DEFAULT_CONFIG)).toMatchObject({ action: "send" });
    });
  }

  it("is dropped when the plan was called off again", () => {
    expect(decide(facts("plan_restored", "cancelled"), DEFAULT_CONFIG)).toMatchObject({ action: "suppress", reason: "stale" });
  });

  it("says it is back on, and that a cancelled booking stays cancelled", () => {
    const plan = { id: "p1", kind: "plan" as const, title: null, occasion: "dinner", start: at("20:00", "2027-02-10"), deadline: null, placeName: null, organiserFirstName: "Amara", inCount: 2, votedCount: 0, partySize: null, ask: "vote" as const, canAddPlaces: true };
    const ctx = { type: "plan_restored", now: at("12:00"), tz: TZ, recipientIsOrganiser: false, plan, place: null, event: null, crew: null, personFirstName: null };
    const plain = render({ ...ctx, payload: {} });
    expect(plain.title).toBe("Back on");
    expect(plain.body).toMatch(/^Amara brought the plan back\. Dinner.* is on again\.$/);
    expect(render({ ...ctx, payload: { bookingStaysCancelled: true } }).body).toMatch(/booking stays cancelled/);
  });
});

describe("an invite is delivered also once the plan is decided", () => {
  for (const status of [...OPEN, ...DECIDED]) {
    it(`on a ${status} plan`, () => {
      expect(decide(facts("plan_invite", status, { member: { state: "invited", approved: true } }), DEFAULT_CONFIG)).toMatchObject({ action: "send", channel: "push" });
    });
  }
});
