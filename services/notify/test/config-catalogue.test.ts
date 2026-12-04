import { describe, expect, it } from "vitest";
import { CATALOGUE, settingsTypes, typeDef } from "../src/catalogue";
import { configFrom, DEFAULT_CONFIG } from "../src/config";

describe("config from app_config", () => {
  it("the defaults are the spec: 1 alert a day, 5 a week, 3 pushes a day, 23:00-09:00", () => {
    expect(DEFAULT_CONFIG).toMatchObject({ alertPushPerDay: 1, alertPushPerWeek: 5, pushPerDay: 3, quiet: { from: 1380, to: 540 } });
  });
  it("reads the migration's values", () => {
    const c = configFrom(
      { alert_push_per_day: 1, alert_push_per_week: 5, push_per_day: 3, quiet: { from: "23:00", to: "09:00" }, tonight: { before_h: 3, after_h: 12 }, max_attempts: 4 },
      { day_before_at: "18:00", leave_now_min: 45 },
    );
    expect(c).toEqual(DEFAULT_CONFIG);
  });
  it("a typo can never switch a limit off", () => {
    const c = configFrom({ alert_push_per_day: "lots", alert_push_per_week: -1, push_per_day: 1e9, quiet: { from: "11pm", to: 9 } }, { leave_now_min: "soon" });
    expect(c.alertPushPerDay).toBe(1);
    expect(c.alertPushPerWeek).toBe(5);
    expect(c.pushPerDay).toBe(3);
    expect(c.quiet).toEqual(DEFAULT_CONFIG.quiet);
    expect(c.schedule.leaveNowMin).toBe(45);
  });
  it("missing rows keep the defaults", () => {
    expect(configFrom(null, undefined)).toEqual(DEFAULT_CONFIG);
  });
  it("Thursday ideas on WhatsApp are off unless notify.thursday_whatsapp is exactly true", () => {
    expect(DEFAULT_CONFIG.thursdayWhatsApp).toBe(false);
    expect(configFrom(null, null).thursdayWhatsApp).toBe(false);
    expect(configFrom(null, null, "true").thursdayWhatsApp).toBe(false);
    expect(configFrom(null, null, 1).thursdayWhatsApp).toBe(false);
    expect(configFrom(null, null, true).thursdayWhatsApp).toBe(true);
  });
});

describe("the catalogue", () => {
  it("names are unique and fit notification_prefs.type", () => {
    const names = CATALOGUE.map((d) => d.type);
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) expect(n).toMatch(/^[a-z_]+$/);
    expect(typeDef("all")).toBeUndefined();
  });
  it("B09's queued types are all known", () => {
    for (const t of ["plan_invite", "plan_join_request", "plan_join_approved", "plan_nudge", "plan_extended", "plan_locked", "plan_reopened", "plan_cancelled"]) {
      expect(typeDef(t), t).toBeDefined();
    }
  });
  it("the night route's queued type is known: a friend got home safe", () => {
    const d = typeDef("night_home_safe");
    expect(d).toBeDefined();
    expect(d).toMatchObject({ planBound: true, base: "plan", group: "safety", whatsapp: "day_of", switchable: true });
    expect(d!.later).toBeFalsy();
    expect(d!.liveStates).toEqual(["locked", "booking", "booked", "happened"]);
    expect(d!.staleAfterMin).toBeLessThanOrEqual(120);
    expect(settingsTypes().map((x) => x.type)).toContain("night_home_safe");
    // The reminder to the person who went home is a different message, and stays as it was.
    expect(typeDef("home_safe")).toMatchObject({ label: "Home safe check", switchable: false, later: true, staleAfterMin: 90 });
  });
  it("only sign-in codes may use SMS", () => {
    expect(CATALOGUE.filter((d) => d.sms).map((d) => d.type)).toEqual(["sign_in_code"]);
  });
  it("alerts never use WhatsApp except Thursday ideas for people who opt in (decision #14), and offers need marketing consent", () => {
    for (const d of CATALOGUE.filter((x) => x.base === "alert")) expect(d.whatsapp, d.type).toBe(d.type === "thursday_plan" ? "ideas_opt_in" : "never");
    expect(typeDef("deal_alert")!.marketing).toBe(true);
  });
  it("plan-bound types say which Plan stages they fit", () => {
    for (const d of CATALOGUE.filter((x) => x.planBound)) expect(d.liveStates?.length, d.type).toBeGreaterThan(0);
  });
  it("the settings screen lists only switchable types produced today", () => {
    const s = settingsTypes().map((d) => d.type);
    expect(s).toContain("thursday_plan");
    expect(s).not.toContain("booking_confirmed");
    expect(s).not.toContain("sign_in_code");
    expect(s).not.toContain("deal_alert");
  });
});
