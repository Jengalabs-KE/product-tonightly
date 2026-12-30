// The notices about a party: what they say, what they never say, and whom they still fit when they are sent.
import { describe, expect, it } from "vitest";
import { CATALOGUE, settingsTypes, typeDef } from "../src/catalogue";
import { DEFAULT_CONFIG } from "../src/config";
import { decide, type Facts, type PlanFacts } from "../src/policy";
import { render, type RenderCtx } from "../src/templates";
import { zoned } from "../src/time";

const TZ = "Africa/Nairobi";
const at = (hhmm: string, date = "2027-02-05") => zoned(date, hhmm, TZ);
const ID = "00000000-0000-4000-8000-000000000001";
const TYPES = ["party_join_request", "party_rsvp", "party_accepted", "party_declined", "party_updated", "party_message", "party_cancelled"];
const GUEST = TYPES.slice(2);

const words = (type: string, payload: Record<string, unknown> = {}, o: Partial<RenderCtx> = {}) => render({
  type, payload, now: at("14:00"), tz: TZ, recipientIsOrganiser: false, place: null, event: null, crew: null, personFirstName: "Otieno",
  plan: { id: ID, kind: "party", title: "Zawadi turns 21", occasion: "party", start: at("20:00", "2027-02-06"), deadline: null, placeName: "Saffron Yard",
    organiserFirstName: "Zawadi", inCount: 1, votedCount: 0, partySize: null, ask: "vote", canAddPlaces: false },
  ...o,
});

const facts = (type: string, guest: PlanFacts["partyGuest"], o: Partial<Facts> = {}, plan: Partial<PlanFacts> = {}): Facts => ({
  now: at("14:00"), tz: TZ, def: typeDef(type)!, createdAt: at("14:00"), expiresAt: null, crewId: null,
  user: { status: "active", deleted: false, kind: "member" },
  consent: { notifications: true, whatsapp: true, marketing: null, notificationsWording: "C-NOT-2", whatsappWording: "c-war-2" },
  prefs: { all: null, type: null }, devices: 1, whatsapp: { linked: true, optedOut: false },
  plan: { status: type === "party_cancelled" ? "cancelled" : "gathering", start: at("20:00", "2027-02-06"), date: "2027-02-06", member: null, partyGuest: guest, isOrganiser: false, startMoved: false, ...plan },
  counts: { today: 0, todayCapped: 0, week: 0, sameType: 0 }, ...o,
});
const outcome = (f: Facts) => {
  const d = decide(f, DEFAULT_CONFIG);
  return d.action === "suppress" ? d.reason : d.action;
};

describe("the words", () => {
  it("say what happened and name the party", () => {
    expect(words("party_join_request")).toEqual({ title: "Someone wants to come", body: "Otieno wants to come to Zawadi turns 21. Let them in?", url: `tonightly://party/${ID}` });
    expect(words("party_rsvp").body).toBe("Otieno answered for Zawadi turns 21. See the guest list.");
    expect(words("party_accepted").body).toBe("You're on the list for Zawadi turns 21. Open it to see where and when.");
    expect(words("party_declined").body).toBe("The host couldn't fit you in for Zawadi turns 21.");
    expect(words("party_message").body).toBe("There's a message for the guests of Zawadi turns 21. Open it to read.");
    expect(words("party_cancelled")).toMatchObject({ title: "Party called off", body: "Zawadi turns 21 tomorrow is called off." });
  });
  it.each([
    [["time", "place"], "There's a new time and place"], [["time"], "There's a new time"], [["place"], "There's a new place"],
    [["plus_ones"], "How many you can bring changed"], [["age"], "Something changed"], [undefined, "Something changed"],
  ])("a change %j says only what changed", (what, start) => {
    expect(words("party_updated", { what }).body).toBe(`${start} for Zawadi turns 21. Open it to see.`);
  });
  it("carry no address, door code, message, answer or venue, even when a producer puts one in the payload", () => {
    const secrets = { address: "House 14, Test Lane", body: "The gate code is 4411", doorCode: "4411", answers: { "Any allergies?": "Peanuts" }, answer: "going", plusOnes: 2, what: ["House 14, Test Lane"] };
    for (const type of TYPES) {
      const said = JSON.stringify(words(type, secrets));
      for (const s of ["Test Lane", "4411", "Peanuts", "going", "Saffron Yard"]) expect(said, type).not.toContain(s);
    }
  });
});

describe("whom they fit when they are sent", () => {
  const letIn = { standing: "let_in", coming: true } as const;
  const waiting = { standing: "waiting", coming: true } as const;
  const refused = { standing: "refused", coming: true } as const;
  const cant = { standing: "let_in", coming: false } as const;
  it.each([
    ["party_accepted", ["send", "stale", "stale", "stale"]],
    ["party_message", ["send", "stale", "stale", "stale"]],
    ["party_updated", ["send", "send", "stale", "stale"]],
    ["party_cancelled", ["send", "send", "stale", "stale"]],
    ["party_declined", ["stale", "stale", "send", "stale"]],
  ] as const)("%s: let in, waiting, refused, can't come", (type, want) => {
    expect([letIn, waiting, refused, cant].map((g) => outcome(facts(type, g)))).toEqual(want);
    // No answer any more, or a block with the host.
    expect(outcome(facts(type, null))).toBe("stale");
  });
  it("a guest who never got the no: the call-off fits, and nothing else changes for them", () => {
    const missed = { noNotSent: true };
    expect(outcome(facts("party_cancelled", refused, {}, missed))).toBe("send");
    // Said they can't come since, no answer any more, or a block with the host.
    expect(outcome(facts("party_cancelled", { ...refused, coming: false }, {}, missed))).toBe("stale");
    expect(outcome(facts("party_cancelled", null, {}, missed))).toBe("stale");
    for (const type of ["party_accepted", "party_updated", "party_message"]) expect(outcome(facts(type, refused, {}, missed)), type).toBe("stale");
  });
  it("a party called off meanwhile: only the call-off still goes", () => {
    for (const type of GUEST.filter((t) => t !== "party_cancelled")) {
      expect(outcome(facts(type, type === "party_declined" ? refused : letIn, {}, { status: "cancelled" })), type).toBe("stale");
    }
    expect(outcome(facts("party_cancelled", letIn, {}, { status: "gathering" }))).toBe("stale");
  });
});

describe("the same rules as a plan's notices", () => {
  const own = (type: string): [Facts["plan"], Partial<PlanFacts>] => [null, type.startsWith("party_join") || type === "party_rsvp" ? { member: { state: "in", approved: true }, isOrganiser: true } : {}];
  const guestOf = (type: string) => ({ standing: type === "party_declined" ? "refused" as const : "let_in" as const, coming: true });
  it.each(TYPES)("%s waits for quiet hours, and obeys its switch and the master switch", (type) => {
    const [, plan] = own(type);
    const night = { now: at("23:30"), createdAt: at("23:30") };
    expect(outcome(facts(type, guestOf(type), {}, plan))).toBe("send");
    expect(outcome(facts(type, guestOf(type), night, plan))).toBe("defer");
    const off = { push: false, whatsapp: true, quiet: null, mutedCrews: [] };
    expect(outcome(facts(type, guestOf(type), { prefs: { all: null, type: off } }, plan))).toBe("type_off");
    expect(outcome(facts(type, guestOf(type), { prefs: { all: off, type: null } }, plan))).toBe("type_off");
    // No WhatsApp, on any day.
    expect(outcome(facts(type, guestOf(type), { devices: 0 }, plan))).toBe("no_channel");
    expect(typeDef(type)!.whatsapp).toBe("never");
    expect(settingsTypes().map((d) => d.type)).toContain(type);
  });
  it("a call-off within three hours of the start is not held by the night's quiet hours", () => {
    const late = { now: at("23:10"), createdAt: at("23:10") };
    expect(outcome(facts("party_cancelled", guestOf("party_cancelled"), late, { start: at("23:59"), date: "2027-02-05" }))).toBe("send");
  });
  it("only a guest's types say whom they fit, and every one of them does", () => {
    expect(CATALOGUE.filter((d) => d.partyGuest).map((d) => d.type).sort()).toEqual([...GUEST].sort());
  });
});
