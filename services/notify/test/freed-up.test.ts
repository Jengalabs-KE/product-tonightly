// pt28 (DECISIONS #50): "tell me if a table or ticket frees up". One type, its own words, and the
// alert rules: 1 a day, 5 a week, the consent-wording gate. Every name here is made up.
import { describe, expect, it } from "vitest";
import { settingsTypes, typeDef } from "../src/catalogue";
import { DEFAULT_CONFIG } from "../src/config";
import { decide, type Facts } from "../src/policy";
import { render, type RenderCtx } from "../src/templates";
import { zoned } from "../src/time";

const TZ = "Africa/Nairobi";
const now = zoned("2027-02-05", "14:00", TZ);
const def = typeDef("freed_up")!;

function facts(o: Partial<Facts> = {}): Facts {
  return {
    now,
    tz: TZ,
    def,
    createdAt: now,
    expiresAt: zoned("2027-02-05", "20:00", TZ),
    crewId: null,
    user: { status: "active", deleted: false, kind: "member" },
    consent: { notifications: true, whatsapp: true, marketing: false, notificationsWording: "c-not-2", whatsappWording: "c-war-2" },
    prefs: { all: null, type: null },
    devices: 1,
    whatsapp: { linked: true, optedOut: false },
    plan: null,
    counts: { today: 0, todayCapped: 0, week: 0, sameType: 0 },
    ...o,
  };
}
const why = (f: Facts) => {
  const d = decide(f, DEFAULT_CONFIG);
  return d.action === "suppress" ? d.reason : d.action;
};

const ctx = (payload: Record<string, unknown>, o: Partial<RenderCtx> = {}): RenderCtx => ({
  type: "freed_up",
  payload,
  now,
  tz: TZ,
  recipientIsOrganiser: false,
  plan: null,
  place: { id: "00000000-0000-4000-8000-000000000002", name: "Hornbill Taproom", areaName: "Westlands" },
  event: { id: "00000000-0000-4000-8000-000000000003", title: "Salsa night", start: zoned("2027-02-06", "21:00", TZ), placeName: "Hornbill Taproom" },
  crew: null,
  personFirstName: null,
  ...o,
});

describe("the freed_up type", () => {
  it("is one alert-class type, push only, switchable, on the settings screen under bookings", () => {
    expect(def).toMatchObject({ base: "alert", planBound: false, whatsapp: "never", switchable: true, marketing: false, group: "bookings" });
    expect(def.later).toBeUndefined();
    expect(settingsTypes().map((d) => d.type)).toContain("freed_up");
  });

  it("goes out as an alert when nothing was sent today", () => {
    expect(decide(facts(), DEFAULT_CONFIG)).toMatchObject({ action: "send", channel: "push", class: "alert" });
  });

  it("counts against the alert limits: 1 a day and 5 a week", () => {
    expect(why(facts({ counts: { today: 1, todayCapped: 1, week: 1, sameType: 0 } }))).toBe("limit");
    expect(why(facts({ counts: { today: 0, todayCapped: 0, week: 5, sameType: 0 } }))).toBe("limit");
  });

  it("waits for a notification consent whose wording names alerts", () => {
    expect(why(facts({ consent: { notifications: true, whatsapp: null, marketing: null, notificationsWording: "c-not-1" } }))).toBe("no_consent");
  });

  it("is dropped when the alert was switched off or the place taken down meanwhile, and when the table time has passed", () => {
    expect(why(facts({ targetGone: true }))).toBe("stale");
    expect(why(facts({ now: zoned("2027-02-05", "20:01", TZ) }))).toBe("stale");
  });

  it("is never sent while the person has the type switched off", () => {
    expect(why(facts({ prefs: { all: null, type: { push: false, whatsapp: false, quiet: null, mutedCrews: [] } } }))).toBe("type_off");
  });

  it("never goes to WhatsApp, even with no phone", () => {
    expect(why(facts({ devices: 0 }))).toBe("no_channel");
  });
});

describe("the freed_up words", () => {
  it("a table: only that a booking was cancelled, for how many and when; never that the table is free (U20)", () => {
    const c = render(ctx({ kind: "table", placeId: "00000000-0000-4000-8000-000000000002", when: zoned("2027-02-05", "20:00", TZ).toISOString(), partySize: 6 }));
    expect(c).toEqual({
      title: "A booking was cancelled",
      body: "A booking for 6 at Hornbill Taproom was cancelled, tonight at 8pm. Ask them if the table is free.",
      url: "tonightly://place/00000000-0000-4000-8000-000000000002",
    });
  });

  it("a table's time is told in the place's city, not the reader's", () => {
    const when = zoned("2027-02-05", "20:00", TZ).toISOString();
    const c = render(ctx({ kind: "table", when, partySize: 2, tz: "Africa/Lagos" }, { tz: "Africa/Nairobi" }));
    expect(c.body).toContain("at 6pm");
    expect(render(ctx({ kind: "table", when, partySize: 2, tz: "Not/AZone" })).body).toContain("at 8pm");
  });

    it("a ticket: the event, and that nothing is held", () => {
    const c = render(ctx({ kind: "ticket", eventId: "00000000-0000-4000-8000-000000000003" }));
    expect(c).toEqual({
      title: "Tickets are back",
      body: "Salsa night is on sale again. Tickets aren't held for you.",
      url: "tonightly://event/00000000-0000-4000-8000-000000000003",
    });
  });

  it("still reads well when the place or event is not found", () => {
    expect(render(ctx({ kind: "table" }, { place: null })).body).toBe("A booking at a place you asked about was cancelled. Ask them if the table is free.");
    expect(render(ctx({ kind: "ticket" }, { event: null })).url).toBe("tonightly://explore");
  });

  it("never carries a link or a phone number from a listing name", () => {
    const c = render(ctx({ kind: "table", partySize: 2 }, { place: { id: "00000000-0000-4000-8000-000000000002", name: "Call +254 712 345 678 www.example.com", areaName: null } }));
    expect(c.body).not.toMatch(/\d{6,}|www\./);
  });
});
