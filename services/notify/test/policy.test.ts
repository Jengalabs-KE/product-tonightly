import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { CATALOGUE, typeDef, type TypeDef } from "../src/catalogue";
import { DEFAULT_CONFIG, type NotifyConfig } from "../src/config";
import { decide, isTonight, type Facts, type Pref } from "../src/policy";
import { zoned } from "../src/time";

// Friday 5 Feb 2027 in Nairobi (the fixtures' launch-week anchor). All times are Nairobi time.
const TZ = "Africa/Nairobi";
const at = (hhmm: string, date = "2027-02-05") => zoned(date, hhmm, TZ);
const cfg = DEFAULT_CONFIG;

function def(type: string): TypeDef {
  const d = typeDef(type);
  if (!d) throw new Error(type);
  return d;
}

/** A person who can get anything: consent, one phone, nothing sent yet, a Plan for Saturday 8pm. */
function facts(type: string, o: Partial<Facts> & { now?: Date } = {}): Facts {
  const now = o.now ?? at("14:00");
  const d = def(type);
  return {
    now,
    tz: TZ,
    def: d,
    createdAt: o.createdAt ?? now,
    expiresAt: null,
    crewId: null,
    user: { status: "active", deleted: false, kind: "member" },
    consent: { notifications: true, whatsapp: true, marketing: true, notificationsWording: "C-NOT-2", whatsappWording: "c-war-2" },
    prefs: { all: null, type: null },
    devices: 1,
    whatsapp: { linked: true, optedOut: false },
    plan: d.planBound
      ? { status: d.liveStates?.[0] ?? "voting", start: at("20:00", "2027-02-06"), date: "2027-02-06", member: { state: "in", approved: true }, isOrganiser: false, startMoved: false,
          ...(d.partyGuest ? { partyGuest: { standing: d.partyGuest === "refused" ? "refused" as const : "let_in" as const, coming: true } } : {}) }
      : null,
    counts: { today: 0, todayCapped: 0, week: 0, sameType: 0 },
    ...o,
  };
}
const tonightPlan = (status = "locked", start = at("20:00")) => ({
  status, start, date: "2027-02-05", member: { state: "in", approved: true }, isOrganiser: false, startMoved: false,
});
const pref = (p: Partial<Pref>): Pref => ({ push: true, whatsapp: true, quiet: null, mutedCrews: [], ...p });
const counts = (c: Partial<Facts["counts"]>) => ({ today: 0, todayCapped: 0, week: 0, sameType: 0, ...c });

const sent = (f: Facts, c: NotifyConfig = cfg) => decide(f, c).action === "send";
const reason = (f: Facts, c: NotifyConfig = cfg) => {
  const d = decide(f, c);
  return d.action === "suppress" ? d.reason : d.action;
};

describe("the daily and weekly limits", () => {
  it("an alert goes out when nothing was sent today and fewer than 5 this week", () => {
    expect(decide(facts("new_near_you", { counts: counts({ week: 4 }) }), cfg)).toMatchObject({ action: "send", channel: "push", class: "alert" });
  });
  it("an alert is held after 1 push today, of any kind", () => {
    expect(reason(facts("new_near_you", { counts: counts({ today: 1, week: 1 }) }))).toBe("limit");
  });
  it("a message about tonight's Plan counts toward today for alerts", () => {
    // `today` counts every class; only plan/alert messages count toward the 3-a-day cap.
    expect(reason(facts("thursday_plan", { counts: counts({ today: 1, todayCapped: 0, week: 1 }) }))).toBe("limit");
  });
  it("an alert is held after 5 in the last 7 days, even with none today", () => {
    expect(reason(facts("favourite_place_event", { counts: counts({ today: 0, week: 5 }) }))).toBe("limit");
  });
  it("the per-type limit: 2 new-near-you alerts a week", () => {
    expect(sent(facts("new_near_you", { counts: counts({ sameType: 1, week: 1 }) }))).toBe(true);
    expect(reason(facts("new_near_you", { counts: counts({ sameType: 2, week: 2 }) }))).toBe("limit");
  });
  it("the per-type limit: 1 favourite-place event a day", () => {
    expect(reason(facts("favourite_place_event", { counts: counts({ sameType: 1 }) }))).toBe("limit");
  });
  it("the per-type limit: 2 Square up reminders, even on the night", () => {
    const f = facts("squareup_reminder", { plan: tonightPlan("booked", at("13:00")), counts: counts({ sameType: 2 }) });
    expect(reason(f)).toBe("limit");
  });
  it("plan messages: at most 3 a day unless the Plan is today", () => {
    expect(sent(facts("plan_nudge", { plan: { ...facts("plan_nudge").plan!, status: "voting" }, counts: counts({ todayCapped: 2 }) }))).toBe(true);
    expect(reason(facts("plan_nudge", { counts: counts({ todayCapped: 3, today: 3 }) }))).toBe("limit");
  });
  it("the 3-a-day promise (C-NOT) holds for It's on and reminders too, when the Plan is not today", () => {
    for (const t of ["plan_locked", "plan_cancelled", "plan_reminder"]) {
      expect(reason(facts(t, { counts: counts({ todayCapped: 3, today: 3 }) })), t).toBe("limit");
    }
  });
  it("on the day of the Plan, It's on and reminders go past the cap", () => {
    for (const t of ["plan_locked", "plan_reminder"]) {
      expect(sent(facts(t, { plan: tonightPlan(t === "plan_locked" ? "locked" : "booked"), counts: counts({ todayCapped: 9, today: 9, week: 20 }) })), t).toBe(true);
    }
  });
  it("invites and join requests are never 'tonight': capped, and they wait for quiet hours", () => {
    const req = facts("plan_join_request", { now: at("01:30", "2027-02-06"), plan: { ...tonightPlan("voting", at("03:00", "2027-02-06")), member: null, isOrganiser: true } });
    expect(decide(req, cfg)).toMatchObject({ action: "defer", class: "plan" });
    const inv = facts("plan_invite", { plan: tonightPlan("voting"), counts: counts({ todayCapped: 3, today: 3 }) });
    expect(reason(inv)).toBe("limit");
  });
  it("a confirmation is an ordinary plan message; only a booking that needs an answer skips the cap", () => {
    expect(reason(facts("booking_confirmed", { plan: tonightPlan("booked", at("20:00", "2027-02-08")), counts: counts({ todayCapped: 3, today: 3 }) }))).toBe("limit");
  });
  // Founder decision #13 (30 Nov 2026): a venue's reply that needs an answer has no carve-out.
  it("a venue's reply that needs an answer respects quiet hours: a 15-minute counter-offer at 23:30 is dropped, not buzzed", () => {
    const f = facts("booking_counter_offer", { now: at("23:30"), plan: tonightPlan("booking", at("20:00", "2027-02-06")), counts: counts({ today: 0, todayCapped: 0 }) });
    expect(decide(f, cfg)).toMatchObject({ action: "suppress", reason: "quiet_hours", class: "plan" });
  });
  it("a declined booking at 06:00 waits until 09:00", () => {
    const f = facts("booking_declined", { now: at("06:00", "2027-02-06"), plan: tonightPlan("booking", at("20:00", "2027-02-07")), counts: counts({ today: 0, todayCapped: 0 }) });
    expect(decide(f, cfg)).toMatchObject({ action: "defer", until: at("09:00", "2027-02-06") });
  });
  it("a venue's reply that needs an answer respects the daily cap", () => {
    const f = facts("booking_declined", { now: at("12:00"), plan: tonightPlan("booking", at("20:00", "2027-02-07")), counts: counts({ todayCapped: 3, today: 3 }) });
    expect(decide(f, cfg)).toMatchObject({ action: "suppress", reason: "limit", class: "plan" });
  });
  it("the morning-after nudge is not 'tonight', even within 12 hours of a late start", () => {
    const f = facts("review_nudge", { now: at("10:00", "2027-02-06"), plan: tonightPlan("booked", at("23:00")), counts: counts({ todayCapped: 3, today: 3 }) });
    expect(decide(f, cfg)).toMatchObject({ action: "suppress", reason: "limit", class: "plan" });
  });
  it("tonight's Plan has no limit", () => {
    const f = facts("plan_nudge", { plan: tonightPlan("voting"), counts: counts({ today: 12, todayCapped: 12, week: 40 }) });
    expect(decide(f, cfg)).toMatchObject({ action: "send", class: "tonight" });
  });
  it("plan messages do not use the alert budget: a busy week still gets plan updates", () => {
    expect(sent(facts("plan_invite", { counts: counts({ today: 1, todayCapped: 1, week: 30 }) }))).toBe(true);
  });
  it("the numbers come from config", () => {
    const loose = { ...cfg, alertPushPerDay: 2 };
    expect(sent(facts("new_near_you", { counts: counts({ today: 1, week: 1 }) }), loose)).toBe(true);
    expect(reason(facts("new_near_you", { counts: counts({ today: 2, week: 2 }) }), loose)).toBe("limit");
  });
});

describe("quiet hours, 23:00 to 09:00 in the city", () => {
  const nightOf = (hhmm: string, date = "2027-02-05") => facts("plan_invite", { now: at(hhmm, date) });
  it("22:59 goes out", () => expect(sent(nightOf("22:59"))).toBe(true));
  it("23:00 waits until 09:00 the next morning", () => {
    expect(decide(nightOf("23:00"), cfg)).toMatchObject({ action: "defer", until: at("09:00", "2027-02-06") });
  });
  it("23:30 waits until 09:00", () => {
    expect(decide(nightOf("23:30"), cfg)).toMatchObject({ action: "defer", until: at("09:00", "2027-02-06") });
  });
  it("03:00 waits until 09:00 the same morning", () => {
    expect(decide(nightOf("03:00", "2027-02-06"), cfg)).toMatchObject({ action: "defer", until: at("09:00", "2027-02-06") });
  });
  it("08:59 waits one minute; 09:00 goes out", () => {
    expect(decide(nightOf("08:59", "2027-02-06"), cfg)).toMatchObject({ action: "defer", until: at("09:00", "2027-02-06") });
    expect(sent(nightOf("09:00", "2027-02-06"))).toBe(true);
  });
  it("tonight's Plan is the exception: a nudge at 23:30 for a Plan that started at 20:00", () => {
    const f = facts("plan_reminder", { now: at("23:30"), plan: tonightPlan("booked", at("20:00")) });
    expect(decide(f, cfg)).toMatchObject({ action: "send", class: "tonight" });
  });
  it("still tonight at 01:30 (home safe, the night goes on)", () => {
    const f = facts("home_safe", { now: at("01:30", "2027-02-06"), plan: tonightPlan("booked", at("20:00")) });
    expect(sent(f)).toBe(true);
  });
  it("a Plan that started more than 12 hours ago is not tonight any more", () => {
    const start = at("12:00");
    expect(isTonight(start, at("00:30", "2027-02-06"), cfg)).toBe(false);
    const f = facts("squareup_request", { now: at("00:30", "2027-02-06"), plan: tonightPlan("happened", start) });
    expect(decide(f, cfg).action).toBe("defer");
  });
  it("tonight starts 3 hours before: a 10am brunch reminder at 08:00 goes out", () => {
    const f = facts("plan_reminder", { now: at("08:00"), plan: tonightPlan("booked", at("10:00")) });
    expect(sent(f)).toBe(true);
  });
  it("tomorrow's Plan waits: an It's on at 23:45 for a Saturday dinner", () => {
    expect(decide(facts("plan_locked", { now: at("23:45") }), cfg).action).toBe("defer");
  });
  it("an alert that would be stale by 09:00 is dropped, not delayed", () => {
    const f = facts("opening_soon", { now: at("23:30"), expiresAt: at("08:00", "2027-02-06") });
    expect(reason(f)).toBe("quiet_hours");
  });
  it("an alert that is still fresh at 09:00 waits", () => {
    const f = facts("new_near_you", { now: at("23:30") });
    expect(decide(f, cfg)).toMatchObject({ action: "defer", until: at("09:00", "2027-02-06") });
  });
  it("the person's own quiet hours are added (all notifications)", () => {
    const f = facts("plan_invite", { now: at("14:00"), prefs: { all: pref({ quiet: { from: 13 * 60, to: 15 * 60 } }), type: null } });
    expect(decide(f, cfg)).toMatchObject({ action: "defer", until: at("15:00") });
  });
  it("the person's own quiet hours for one type", () => {
    const f = facts("plan_invite", { now: at("14:00"), prefs: { all: null, type: pref({ quiet: { from: 12 * 60, to: 18 * 60 } }) } });
    expect(decide(f, cfg)).toMatchObject({ action: "defer", until: at("18:00") });
  });
  it("own quiet hours that run into the city's chain: 02:00 with 08:00-10:00 waits until 10:00", () => {
    const f = facts("plan_invite", { now: at("02:00", "2027-02-06"), prefs: { all: pref({ quiet: { from: 8 * 60, to: 10 * 60 } }), type: null } });
    expect(decide(f, cfg)).toMatchObject({ action: "defer", until: at("10:00", "2027-02-06") });
  });
  it("own quiet hours do not hold tonight's Plan", () => {
    const f = facts("plan_reminder", { now: at("19:00"), plan: tonightPlan("booked", at("20:00")), prefs: { all: pref({ quiet: { from: 18 * 60, to: 21 * 60 } }), type: null } });
    expect(sent(f)).toBe(true);
  });
  it("quiet all day means nothing goes out", () => {
    const f = facts("plan_invite", { prefs: { all: pref({ quiet: { from: 0, to: 1440 } }), type: null } });
    expect(reason(f)).toBe("quiet_hours");
  });
  it("sign-in codes ignore quiet hours", () => {
    expect(decide(facts("sign_in_code", { now: at("03:00") }), cfg)).toMatchObject({ action: "send", channel: "sms" });
  });
  it("the quiet hours come from config", () => {
    const late = { ...cfg, quiet: { from: 0, to: 7 * 60 } };
    expect(sent(nightOf("23:30"), late)).toBe(true);
    expect(decide(nightOf("06:00", "2027-02-06"), late)).toMatchObject({ action: "defer", until: at("07:00", "2027-02-06") });
  });
});

describe("consent and switches", () => {
  it("no notification consent and no WhatsApp: held, no_consent", () => {
    expect(reason(facts("plan_invite", { consent: { notifications: null, whatsapp: null, marketing: null } }))).toBe("no_consent");
    expect(reason(facts("plan_invite", { consent: { notifications: false, whatsapp: true, marketing: true } }))).toBe("no_consent");
  });
  it("no phone registered: no_channel", () => {
    expect(reason(facts("plan_invite", { devices: 0 }))).toBe("no_channel");
  });
  it("a type switched off: type_off", () => {
    expect(reason(facts("plan_invite", { prefs: { all: null, type: pref({ push: false, whatsapp: false }) } }))).toBe("type_off");
  });
  it("the master switch off: type_off, for every type but sign-in codes", () => {
    for (const d of CATALOGUE) {
      if (d.sms) continue;
      expect(reason(facts(d.type, { prefs: { all: pref({ push: false, whatsapp: false }), type: null } })), d.type).toBe("type_off");
    }
  });
  it("types that cannot be switched off ignore their own row", () => {
    expect(sent(facts("booking_confirmed", { prefs: { all: null, type: pref({ push: false }) } }))).toBe(true);
  });
  it("alerts need a notification consent whose wording covers them (C-NOT v1 says plan updates only)", () => {
    const v1 = { notifications: true, whatsapp: null, marketing: null, notificationsWording: "C-NOT-1" };
    for (const t of ["thursday_plan", "new_near_you", "favourite_place_event", "opening_soon"]) {
      expect(reason(facts(t, { consent: v1 })), t).toBe("no_consent");
    }
    expect(sent(facts("plan_locked", { consent: v1 }))).toBe(true);
    expect(sent(facts("new_near_you", { consent: v1 }), { ...cfg, alertWordings: ["c-not-1"] })).toBe(true);
  });
  it("a type switched off is off on every channel, WhatsApp included", () => {
    const f = facts("plan_nudge", { devices: 0, plan: tonightPlan("voting"), prefs: { all: null, type: pref({ push: false, whatsapp: false }) } });
    expect(reason(f)).toBe("type_off");
    const master = facts("plan_reminder", { plan: tonightPlan("booked"), prefs: { all: pref({ push: false, whatsapp: false }), type: null } });
    expect(reason(master)).toBe("type_off");
  });
  it("offers need the separate marketing consent", () => {
    expect(reason(facts("deal_alert", { consent: { notifications: true, whatsapp: true, marketing: null, notificationsWording: "C-NOT-2" } }))).toBe("no_consent");
    expect(sent(facts("deal_alert"))).toBe(true);
  });
  it("a muted Crew gets no Thursday ideas", () => {
    expect(reason(facts("thursday_plan", { crewId: "c1", prefs: { all: null, type: pref({ mutedCrews: ["c1"] }) } }))).toBe("type_off");
    expect(sent(facts("thursday_plan", { crewId: "c2", prefs: { all: null, type: pref({ mutedCrews: ["c1"] }) } }))).toBe(true);
  });
});

describe("channel: push first, WhatsApp on the day, SMS only for sign-in", () => {
  it("push when the person has a phone; WhatsApp kept as the fallback on the day", () => {
    expect(decide(facts("plan_reminder", { plan: tonightPlan("booked") }), cfg)).toMatchObject({ channel: "push", fallback: "whatsapp" });
  });
  it("a home-safe notice is push only: never WhatsApp, first or as fallback", () => {
    const plan = tonightPlan("booked");
    expect(decide(facts("night_home_safe", { plan }), cfg)).toMatchObject({ action: "send", channel: "push", fallback: null });
    expect(reason(facts("night_home_safe", { devices: 0, plan }))).toBe("no_channel");
  });
  it("a 'Home safe?' ask (T42) goes out at 01:30 on the night, push only, past the daily cap", () => {
    const f = facts("night_home_safe_ask", { now: at("01:30", "2027-02-06"), plan: tonightPlan("booked", at("20:00")), counts: counts({ today: 5, todayCapped: 5 }) });
    expect(decide(f, cfg)).toMatchObject({ action: "send", channel: "push", fallback: null });
    expect(reason(facts("night_home_safe_ask", { devices: 0, plan: tonightPlan("booked") }))).toBe("no_channel");
  });
  it("a 'Home safe?' ask in quiet hours away from the night is never held to the morning", () => {
    const f = facts("night_home_safe_ask", { now: at("02:00", "2027-02-05"), plan: { ...tonightPlan("happened", at("20:00", "2027-01-29")), date: "2027-01-29" } });
    expect(decide(f, cfg).action).not.toBe("send");
    expect(decide(f, cfg).action).not.toBe("defer");
  });
  it("a 'Home safe?' ask never reaches someone who left the plan, and the person can turn it off", () => {
    expect(sent(facts("night_home_safe_ask", { plan: { ...tonightPlan("booked"), member: { state: "out", approved: true } } }))).toBe(false);
    expect(reason(facts("night_home_safe_ask", { plan: tonightPlan("booked"), prefs: { all: null, type: pref({ push: false, whatsapp: false }) } }))).toBe("type_off");
  });
  it("no fallback when it is not the day", () => {
    expect(decide(facts("plan_reminder"), cfg)).toMatchObject({ channel: "push", fallback: null });
  });
  it("WhatsApp for a day-of reminder when the person has no phone with the app", () => {
    expect(decide(facts("plan_reminder", { devices: 0, plan: tonightPlan("booked") }), cfg)).toMatchObject({ action: "send", channel: "whatsapp" });
  });
  it("a web guest gets nudges on WhatsApp any day (they have no app)", () => {
    const f = facts("plan_nudge", { devices: 0, user: { status: "active", deleted: false, kind: "guest" } });
    expect(decide(f, cfg)).toMatchObject({ action: "send", channel: "whatsapp" });
  });
  it("a member with no phone does not get WhatsApp for a Plan that is not today", () => {
    expect(reason(facts("plan_nudge", { devices: 0 }))).toBe("no_channel");
  });
  it("WhatsApp needs a WhatsApp consent that covers all the person's Plans (C-WAR v1 is for one Plan)", () => {
    const v1 = { notifications: true, whatsapp: true, marketing: null, whatsappWording: "c-war-1" };
    expect(reason(facts("plan_reminder", { devices: 0, plan: tonightPlan("booked"), consent: v1 }))).toBe("no_channel");
    expect(decide(facts("plan_reminder", { devices: 0, plan: tonightPlan("booked"), consent: { ...v1, whatsappWording: "C-WAR-2" } }), cfg)).toMatchObject({ channel: "whatsapp" });
  });
  it("WhatsApp needs the WhatsApp consent", () => {
    expect(reason(facts("plan_reminder", { devices: 0, plan: tonightPlan("booked"), consent: { notifications: true, whatsapp: null, marketing: null } }))).toBe("no_channel");
  });
  it("WhatsApp stops after STOP", () => {
    expect(reason(facts("plan_reminder", { devices: 0, plan: tonightPlan("booked"), whatsapp: { linked: true, optedOut: true } }))).toBe("no_channel");
  });
  it("WhatsApp needs a linked number", () => {
    expect(reason(facts("plan_reminder", { devices: 0, plan: tonightPlan("booked"), whatsapp: { linked: false, optedOut: false } }))).toBe("no_channel");
  });
  it("WhatsApp switched off for the type", () => {
    const f = facts("plan_reminder", { devices: 0, plan: tonightPlan("booked"), prefs: { all: null, type: pref({ whatsapp: false }) } });
    expect(reason(f)).toBe("no_channel");
  });
  it("alerts and ideas never go by WhatsApp (with the Thursday switch off)", () => {
    for (const d of CATALOGUE.filter((x) => x.base === "alert")) {
      const f = facts(d.type, { devices: 0, plan: d.planBound ? tonightPlan(d.liveStates![0]) : null, user: { status: "active", deleted: false, kind: "guest" } });
      expect(reason(f), d.type).toBe("no_channel");
    }
  });
  it("SMS is never chosen for anything but a sign-in code, whatever the facts", () => {
    const types = CATALOGUE.map((d) => d.type);
    fc.assert(
      fc.property(
        fc.constantFrom(...types),
        fc.record({ devices: fc.integer({ min: 0, max: 3 }), n: fc.option(fc.boolean()), w: fc.option(fc.boolean()), guest: fc.boolean(), linked: fc.boolean(), hour: fc.integer({ min: 0, max: 23 }) }),
        (type, r) => {
          const f = facts(type, {
            now: at(`${String(r.hour).padStart(2, "0")}:15`),
            devices: r.devices,
            consent: { notifications: r.n, whatsapp: r.w, marketing: true, notificationsWording: "C-NOT-2" },
            user: { status: "active", deleted: false, kind: r.guest ? "guest" : "member" },
            whatsapp: { linked: r.linked, optedOut: false },
          });
          const d = decide(f, cfg);
          return !(d.action === "send" && d.channel === "sms") || type === "sign_in_code";
        },
      ),
      { numRuns: 500 },
    );
  });
});

describe("stale and closed", () => {
  it("past its expiry: stale", () => {
    expect(reason(facts("plan_reminder", { expiresAt: at("13:00") }))).toBe("stale");
  });
  it("past the type's own time: stale (a 30-minute extension notice an hour later)", () => {
    expect(reason(facts("plan_extended", { createdAt: at("13:00") }))).toBe("stale");
  });
  it("the Plan moved on: an invite to a Plan that is over or called off", () => {
    for (const status of ["happened", "expired", "cancelled"]) {
      expect(reason(facts("plan_invite", { plan: { ...facts("plan_invite").plan!, status } })), status).toBe("stale");
    }
  });
  it("the Plan's time changed since the reminder was made", () => {
    expect(reason(facts("plan_reminder", { plan: { ...tonightPlan("booked"), startMoved: true } }))).toBe("stale");
  });
  it("the person said they can't make it", () => {
    expect(reason(facts("plan_reminder", { plan: { ...tonightPlan("booked"), member: { state: "out", approved: true } } }))).toBe("stale");
  });
  it("but they still hear that it was called off", () => {
    const f = facts("plan_cancelled", { plan: { ...tonightPlan("cancelled"), member: { state: "out", approved: true } } });
    expect(sent(f)).toBe(true);
  });
  it("not let in yet, or removed", () => {
    expect(reason(facts("plan_nudge", { plan: { ...facts("plan_nudge").plan!, member: { state: "in", approved: false } } }))).toBe("stale");
    expect(reason(facts("plan_nudge", { plan: { ...facts("plan_nudge").plan!, member: null } }))).toBe("stale");
  });
  it("the organiser gets join requests", () => {
    const f = facts("plan_join_request", { plan: { ...facts("plan_join_request").plan!, member: null, isOrganiser: true } });
    expect(sent(f)).toBe(true);
  });
  it("a Plan that is gone", () => {
    expect(reason(facts("plan_locked", { plan: null }))).toBe("stale");
  });
  it("a suspended or deleted account gets nothing", () => {
    expect(reason(facts("plan_invite", { user: { status: "suspended", deleted: false, kind: "member" } }))).toBe("account_inactive");
    expect(reason(facts("plan_invite", { user: { status: "active", deleted: true, kind: "member" } }))).toBe("account_inactive");
    expect(reason(facts("plan_invite", { user: { status: "deletion_pending", deleted: false, kind: "member" } }))).toBe("account_inactive");
  });
});

describe("rules that hold whatever the facts (property tests)", () => {
  const types = CATALOGUE.map((d) => d.type);
  const arb = fc.record({
    type: fc.constantFrom(...types),
    hour: fc.integer({ min: 0, max: 23 }),
    minute: fc.integer({ min: 0, max: 59 }),
    startOffsetH: fc.integer({ min: -20, max: 40 }),
    today: fc.integer({ min: 0, max: 8 }),
    capped: fc.integer({ min: 0, max: 8 }),
    week: fc.integer({ min: 0, max: 12 }),
    same: fc.integer({ min: 0, max: 3 }),
    consent: fc.option(fc.boolean()),
    devices: fc.integer({ min: 0, max: 2 }),
  });
  type R = { type: string; hour: number; minute: number; startOffsetH: number; today: number; capped: number; week: number; same: number; consent: boolean | null; devices: number };
  const build = (r: R) => {
    const now = at(`${String(r.hour).padStart(2, "0")}:${String(r.minute).padStart(2, "0")}`);
    const d = def(r.type);
    const start = new Date(now.getTime() + r.startOffsetH * 3_600_000);
    return facts(r.type, {
      now,
      createdAt: now,
      consent: { notifications: r.consent, whatsapp: false, marketing: true, notificationsWording: "C-NOT-2" },
      devices: r.devices,
      plan: d.planBound ? { status: d.liveStates?.[0] ?? "voting", start, date: null, member: { state: "in", approved: true }, isOrganiser: false, startMoved: false } : null,
      counts: { today: Math.max(r.today, r.capped), todayCapped: r.capped, week: Math.max(r.week, r.today, r.capped), sameType: r.same },
    });
  };
  it("no push without the notification consent", () => {
    fc.assert(fc.property(arb, (r) => {
      const d = decide(build(r), cfg);
      return !(d.action === "send" && d.channel === "push") || r.consent === true;
    }), { numRuns: 1000 });
  });
  it("an alert never goes out after anything was sent today, or 5 in a week", () => {
    fc.assert(fc.property(arb, (r) => {
      const f = build(r);
      const d = decide(f, cfg);
      return !(d.action === "send" && d.class === "alert") || (f.counts.today < 1 && f.counts.week < 5);
    }), { numRuns: 1000 });
  });
  it("nothing goes out in quiet hours unless the Plan starts within 3 hours or is under way, or it is a sign-in code", () => {
    fc.assert(fc.property(arb, (r) => {
      const f = build(r);
      const d = decide(f, cfg);
      const quietNow = r.hour >= 23 || r.hour < 9;
      const around = f.plan !== null && isTonight(f.plan.start, f.now, cfg);
      // A lost table (T25, plan/12 1.7) is pushed at once, outside quiet hours.
      return !(d.action === "send" && quietNow) || around || d.class === "account" || f.def.ignoresQuiet === true;
    }), { numRuns: 1000 });
  });
  it("a nudge at 03:00 for tonight's 20:00 dinner is stale by 09:00, so it is dropped", () => {
    const f = facts("plan_nudge", { now: at("03:00"), plan: tonightPlan("voting", at("20:00")) });
    expect(decide(f, cfg)).toMatchObject({ action: "suppress", reason: "quiet_hours" });
  });
  it("It's on at 03:00 for tonight's 20:00 dinner waits until 09:00, then skips the limits", () => {
    const f = facts("plan_locked", { now: at("03:00"), plan: tonightPlan("locked", at("20:00")), counts: counts({ todayCapped: 5, today: 5 }) });
    expect(decide(f, cfg)).toMatchObject({ action: "defer", class: "tonight", until: at("09:00") });
    expect(decide({ ...f, now: at("09:00") }, cfg)).toMatchObject({ action: "send", class: "tonight" });
  });
  it("a deferral always lands outside quiet hours, after now", () => {
    fc.assert(fc.property(arb, (r) => {
      const f = build(r);
      const d = decide(f, cfg);
      if (d.action !== "defer") return true;
      const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(d.until));
      return d.until.getTime() > f.now.getTime() && h >= 9 && h < 23;
    }), { numRuns: 1000 });
  });
  it("a plan message never goes past 3 a day unless it is about today's Plan, or one the person needs (plan/12 1.7)", () => {
    const needed = ["plan_table_lost", "plan_helper_request", "plan_repick_answer", "plan_checkin"];
    fc.assert(fc.property(arb, (r) => {
      const f = build(r);
      const d = decide(f, cfg);
      return !(d.action === "send" && d.class === "plan") || f.counts.todayCapped < 3 || needed.includes(f.def.type);
    }), { numRuns: 1000 });
  });
});

// Founder decision #14 (30 Nov 2026): Thursday ideas also on WhatsApp for people who opted in.
describe("Thursday ideas on WhatsApp (marketing template, switch in app_config)", () => {
  const on = { ...cfg, thursdayWhatsApp: true };
  it("off by default: push, even for a person who opted in", () => {
    expect(decide(facts("thursday_plan"), cfg)).toMatchObject({ action: "send", channel: "push", fallback: null });
  });
  it("with the switch on, a person with the marketing and WhatsApp consents gets it on WhatsApp instead of push", () => {
    expect(decide(facts("thursday_plan"), on)).toMatchObject({ action: "send", channel: "whatsapp", class: "alert", fallback: null });
  });
  it("no marketing consent (C-MKT): push only, never WhatsApp", () => {
    const consent = { notifications: true, whatsapp: true, marketing: null, notificationsWording: "C-NOT-2", whatsappWording: "c-war-2" };
    expect(decide(facts("thursday_plan", { consent }), on)).toMatchObject({ channel: "push", fallback: null });
    expect(reason(facts("thursday_plan", { consent, devices: 0 }), on)).toBe("no_channel");
  });
  it("no notification consent that covers ideas: nothing, not even on WhatsApp", () => {
    const consent = { notifications: false, whatsapp: true, marketing: true, whatsappWording: "c-war-2" };
    expect(sent(facts("thursday_plan", { consent }), on)).toBe(false);
  });
  it("WhatsApp still needs its consent, a linked number, no STOP and the WhatsApp switch on", () => {
    expect(decide(facts("thursday_plan", { whatsapp: { linked: true, optedOut: true } }), on)).toMatchObject({ channel: "push" });
    expect(decide(facts("thursday_plan", { whatsapp: { linked: false, optedOut: false } }), on)).toMatchObject({ channel: "push" });
    expect(decide(facts("thursday_plan", { prefs: { all: null, type: pref({ whatsapp: false }) } }), on)).toMatchObject({ channel: "push" });
    const v1 = { notifications: true, whatsapp: true, marketing: true, notificationsWording: "C-NOT-2", whatsappWording: "c-war-1" };
    expect(decide(facts("thursday_plan", { consent: v1 }), on)).toMatchObject({ channel: "push" });
  });
  it("on WhatsApp it keeps the alert limits and quiet hours", () => {
    expect(reason(facts("thursday_plan", { counts: counts({ today: 1, week: 1 }) }), on)).toBe("limit");
    expect(decide(facts("thursday_plan", { now: at("23:30") }), on)).toMatchObject({ action: "defer" });
  });
  it("once WhatsApp refused it (no gateway consent, template not approved, STOP), it goes by push", () => {
    expect(decide(facts("thursday_plan", { whatsappRefused: true }), on)).toMatchObject({ action: "send", channel: "push", fallback: null });
  });
  it("other ideas stay off WhatsApp with the switch on", () => {
    for (const d of CATALOGUE.filter((x) => x.base === "alert" && x.type !== "thursday_plan")) {
      const f = facts(d.type, { devices: 0, plan: d.planBound ? tonightPlan(d.liveStates![0]) : null });
      expect(reason(f, on), d.type).toBe("no_channel");
    }
  });
});

describe("a winning event that is off (pf20-fix3)", () => {
  const HELD = ["plan_locked", "plan_place_changed", "plan_reminder", "party_reminder", "review_nudge"];
  // WhatsApp is the only channel left, on the day.
  const onWhatsApp = { devices: 0 };
  it.each(HELD)("%s is held back", (type) => {
    expect(reason(facts(type, { plan: { ...tonightPlan(), eventOff: true } }))).toBe("stale");
    expect(reason(facts(type, { ...onWhatsApp, plan: { ...tonightPlan(), eventOff: true } }))).toBe("stale");
  });
  it("the same \"It's on\" goes by push, and by WhatsApp, when the event is on", () => {
    expect(decide(facts("plan_locked", { plan: tonightPlan() }), cfg)).toMatchObject({ action: "send", channel: "push" });
    expect(decide(facts("plan_locked", { ...onWhatsApp, plan: tonightPlan() }), cfg)).toMatchObject({ action: "send", channel: "whatsapp" });
  });
  it("\"New time\" still goes: it names no event, and a plan moved off a postponed one must reach the group (pf20-fix4)", () => {
    expect(sent(facts("plan_changed", { plan: { ...tonightPlan(), eventOff: true } }))).toBe(true);
  });
  it("\"Plan called off\" still goes", () => {
    expect(sent(facts("plan_cancelled", { plan: { ...tonightPlan("cancelled"), eventOff: true } }))).toBe(true);
  });
});
