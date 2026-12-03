import { describe, expect, it } from "vitest";
import { typeDef, type TypeDef } from "../src/catalogue";
import { DEFAULT_CONFIG } from "../src/config";
import { decide, type Facts, type Pref } from "../src/policy";
import { optOutReason, pickSavedPlaceAlerts, savedPlaceKey, thursdayKey, thursdayWindow, type OptOutInput, type SavedPlaceCandidate } from "../src/producers/index";
import { addDays, zoned } from "../src/time";

// AL producers' rules on a fake clock. Thursday 4 Feb 2027 in Nairobi; all times are Nairobi time.
const TZ = "Africa/Nairobi";
const at = (hhmm: string, date = "2027-02-04") => zoned(date, hhmm, TZ);
const cfg = DEFAULT_CONFIG;

describe("Thursday nudge: the schedule", () => {
  it("runs only on Thursday afternoon (12:00 to 18:00)", () => {
    for (let d = -3; d <= 3; d++) {
      const date = addDays("2027-02-04", d);
      const w = thursdayWindow(at("16:00", date), TZ);
      if (d === 0) expect(w).not.toBeNull();
      else expect(w).toBeNull();
    }
    expect(thursdayWindow(at("11:59"), TZ)).toBeNull();
    expect(thursdayWindow(at("12:00"), TZ)).not.toBeNull();
    expect(thursdayWindow(at("17:59"), TZ)).not.toBeNull();
    expect(thursdayWindow(at("18:00"), TZ)).toBeNull();
    expect(thursdayWindow(at("02:00"), TZ)).toBeNull();
  });

  it("is about Friday to Sunday of the same week, and goes stale on Friday night", () => {
    const w = thursdayWindow(at("16:00"), TZ)!;
    expect([w.friday, w.saturday, w.sunday]).toEqual(["2027-02-05", "2027-02-06", "2027-02-07"]);
    expect(w.weekendStart.toISOString()).toBe(at("00:00", "2027-02-05").toISOString());
    expect(w.weekendEnd.toISOString()).toBe(at("00:00", "2027-02-08").toISOString());
    expect(w.ideasAt.toISOString()).toBe(at("12:00", "2027-02-06").toISOString());
    expect(w.expiresAt.toISOString()).toBe(at("21:00", "2027-02-05").toISOString());
  });

  it("uses the city's clock: 23:00 UTC on Wednesday is already Thursday 02:00 in Nairobi, still not afternoon", () => {
    expect(thursdayWindow(new Date("2027-02-03T23:00:00Z"), TZ)).toBeNull();
    // 13:00 UTC Thursday = 16:00 Nairobi.
    expect(thursdayWindow(new Date("2027-02-04T13:00:00Z"), TZ)).not.toBeNull();
    // The same instant is 08:00 Thursday in New York: not afternoon there.
    expect(thursdayWindow(new Date("2027-02-04T13:00:00Z"), "America/New_York")).toBeNull();
  });

  it("caps once a week: every run in the same week has the same key, the next week a new one", () => {
    const keys = ["12:00", "14:30", "16:00", "17:59"].map((t) => thursdayKey(thursdayWindow(at(t), TZ)!.week));
    expect(new Set(keys).size).toBe(1);
    expect(keys[0]).toBe("thursday_plan:2027-W05");
    const next = thursdayKey(thursdayWindow(at("16:00", "2027-02-11"), TZ)!.week);
    expect(next).toBe("thursday_plan:2027-W06");
  });
});

describe("saved-place alerts: one per person per place per day", () => {
  const ev = (userId: string, placeId: string, itemId: string, startsAt: Date): SavedPlaceCandidate => ({
    userId, placeId, kind: "event", via: "saves", itemId, startsAt, expiresAt: startsAt,
  });
  const offer = (userId: string, placeId: string, itemId: string): SavedPlaceCandidate => ({
    userId, placeId, kind: "offer", via: "saves", itemId, startsAt: null, expiresAt: at("23:59"),
  });

  it("a saved place wins over the same place often visited", () => {
    const v = { ...ev("u1", "p1", "e1", at("20:00")), via: "visits" };
    const sv = ev("u1", "p1", "e2", at("20:00"));
    expect(pickSavedPlaceAlerts([v, sv], "2027-02-04")[0]).toMatchObject({ itemId: "e2", via: "saves" });
    expect(pickSavedPlaceAlerts([sv, v], "2027-02-04")[0]).toMatchObject({ itemId: "e2", via: "saves" });
  });

  it("three new events and an offer at one place: one alert, the soonest event", () => {
    const picks = pickSavedPlaceAlerts(
      [
        offer("u1", "p1", "d1"),
        ev("u1", "p1", "e2", at("21:00", "2027-02-09")),
        ev("u1", "p1", "e1", at("21:00", "2027-02-06")),
        ev("u1", "p1", "e3", at("21:00", "2027-02-08")),
      ],
      "2027-02-04",
    );
    expect(picks).toHaveLength(1);
    expect(picks[0]).toMatchObject({ itemId: "e1", kind: "event", dedupeKey: "saved_place:p1:2027-02-04" });
  });

  it("an offer alone is picked", () => {
    const picks = pickSavedPlaceAlerts([offer("u1", "p1", "d1"), offer("u1", "p1", "d0")], "2027-02-04");
    expect(picks.map((p) => p.itemId)).toEqual(["d0"]);
  });

  it("two places, or two people, are separate", () => {
    const picks = pickSavedPlaceAlerts(
      [ev("u1", "p1", "e1", at("21:00")), ev("u1", "p2", "e2", at("21:00")), ev("u2", "p1", "e1", at("21:00"))],
      "2027-02-04",
    );
    expect(picks.map((p) => `${p.userId}:${p.placeId}`)).toEqual(["u1:p1", "u1:p2", "u2:p1"]);
  });

  it("a place that already had its alert today gets nothing more; tomorrow it may", () => {
    const c = [ev("u1", "p1", "e9", at("21:00", "2027-02-06"))];
    const taken = new Set([`u1|${savedPlaceKey("p1", "2027-02-04")}`]);
    expect(pickSavedPlaceAlerts(c, "2027-02-04", taken)).toEqual([]);
    expect(pickSavedPlaceAlerts(c, "2027-02-05", taken)).toHaveLength(1);
    // Someone else's alert for the same place does not count against this person.
    expect(pickSavedPlaceAlerts([ev("u2", "p1", "e9", at("21:00"))], "2027-02-04", taken)).toHaveLength(1);
  });

  it("whatever the input order, never two for the same person, place and day", () => {
    const users = ["u1", "u2", "u3"];
    const places = ["p1", "p2"];
    const all: SavedPlaceCandidate[] = [];
    let i = 0;
    for (const u of users) for (const p of places) for (let k = 0; k < 4; k++) {
      all.push(k % 2 ? offer(u, p, `d${i++}`) : ev(u, p, `e${i++}`, at("20:00", addDays("2027-02-05", k))));
    }
    for (let round = 0; round < 20; round++) {
      const shuffled = [...all].sort(() => Math.random() - 0.5);
      const picks = pickSavedPlaceAlerts(shuffled, "2027-02-04");
      expect(picks).toHaveLength(users.length * places.length);
      expect(new Set(picks.map((p) => `${p.userId}|${p.dedupeKey}`)).size).toBe(picks.length);
      expect(picks.every((p) => p.kind === "event")).toBe(true);
    }
  });
});

describe("opt-out: people who said no get no row at all", () => {
  const base: OptOutInput = {
    notificationsGranted: true,
    notificationsWording: "C-NOT-2",
    alertWordings: cfg.alertWordings,
    all: null,
    own: null,
  };
  it("may: consent on a wording that covers alerts, nothing switched off", () => {
    expect(optOutReason(base)).toBeNull();
  });
  it("withdrawn or missing notification consent", () => {
    expect(optOutReason({ ...base, notificationsGranted: false })).toBe("no notification consent");
    expect(optOutReason({ ...base, notificationsGranted: null })).toBe("no notification consent");
  });
  it("a consent wording that covers plan updates only (C-NOT v1)", () => {
    expect(optOutReason({ ...base, notificationsWording: "C-NOT-1" })).toBe("consent does not cover alerts");
  });
  it("master switch off, or the type's own switch off", () => {
    expect(optOutReason({ ...base, all: { push: false, whatsapp: false } })).toBe("switched off");
    expect(optOutReason({ ...base, own: { push: false, whatsapp: false } })).toBe("switched off");
    // Push off but WhatsApp on: only counts when the type can go by WhatsApp today.
    expect(optOutReason({ ...base, own: { push: false, whatsapp: true } })).toBe("switched off");
    expect(optOutReason({ ...base, own: { push: false, whatsapp: true }, whatsappPossible: true })).toBeNull();
  });
  it("a muted Crew", () => {
    expect(optOutReason({ ...base, crewId: "c1", own: { push: true, whatsapp: false, mutedCrews: ["c1"] } })).toBe("crew muted");
    expect(optOutReason({ ...base, crewId: "c2", all: { push: true, whatsapp: false, mutedCrews: ["c1"] } })).toBeNull();
  });
  it("offers need the marketing consent too", () => {
    expect(optOutReason({ ...base, marketingNeeded: true, marketingGranted: null })).toBe("no marketing consent");
    expect(optOutReason({ ...base, marketingNeeded: true, marketingGranted: false })).toBe("no marketing consent");
    expect(optOutReason({ ...base, marketingNeeded: true, marketingGranted: true })).toBeNull();
  });
});

describe("what the drain does with these alerts: opt-out and quiet hours", () => {
  function def(type: string): TypeDef {
    const d = typeDef(type);
    if (!d) throw new Error(type);
    return d;
  }
  const facts = (type: string, now: Date, o: { all?: Pref | null; own?: Pref | null; marketing?: boolean | null; expiresAt?: Date } = {}): Facts => ({
    now,
    tz: TZ,
    def: def(type),
    createdAt: now,
    expiresAt: o.expiresAt ?? null,
    crewId: null,
    user: { status: "active", deleted: false, kind: "member" },
    consent: { notifications: true, whatsapp: null, marketing: o.marketing ?? null, notificationsWording: "C-NOT-2" },
    prefs: { all: o.all ?? null, type: o.own ?? null },
    devices: 1,
    whatsapp: { linked: false, optedOut: false },
    plan: null,
    counts: { today: 0, todayCapped: 0, week: 0, sameType: 0 } as Facts["counts"],
  });
  const off: Pref = { push: false, whatsapp: false, quiet: null, mutedCrews: [] };

  for (const type of ["thursday_plan", "favourite_place_event", "deal_alert"]) {
    it(`${type}: switched off is suppressed, never sent`, () => {
      const d = decide(facts(type, at("16:00"), { own: off, marketing: true }), cfg);
      expect(d.action).toBe("suppress");
    });
    it(`${type}: inside quiet hours (23:00 to 09:00) it waits, and is dropped if it would be stale`, () => {
      const night = decide(facts(type, at("23:30"), { marketing: true }), cfg);
      expect(night.action).toBe("defer");
      if (night.action === "defer") expect(night.until.toISOString()).toBe(at("09:00", "2027-02-05").toISOString());
      const stale = decide(facts(type, at("23:30"), { marketing: true, expiresAt: at("08:00", "2027-02-05") }), cfg);
      expect(stale).toMatchObject({ action: "suppress", reason: "quiet_hours" });
    });
    it(`${type}: the person's own quiet hours over Thursday afternoon hold it too`, () => {
      const own: Pref = { push: true, whatsapp: false, quiet: { from: 14 * 60, to: 19 * 60 }, mutedCrews: [] };
      const d = decide(facts(type, at("16:00"), { all: own, marketing: true }), cfg);
      expect(d.action).toBe("defer");
    });
  }

  it("the alert limits still apply: an alert already sent today stops a second one", () => {
    const f = facts("favourite_place_event", at("11:00"));
    f.counts = { ...f.counts, today: 1 };
    expect(decide(f, cfg)).toMatchObject({ action: "suppress", reason: "limit" });
  });
});
