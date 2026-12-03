import { describe, expect, it } from "vitest";
import { CATALOGUE, isKnownType, settingsTypes, typeDef } from "../src/catalogue";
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
  it("the group loop's types are all known, each capped or outside the cap", () => {
    const loop = [
      "plan_lock_prompt", "plan_place_changed", "plan_rsvp_prompt", "plan_walk_in", "plan_helper_request",
      "plan_repick_answer", "plan_quick_repick", "plan_table_lost", "plan_weekly_prompt", "plan_were_here",
    ];
    for (const t of loop) {
      expect(typeDef(t), t).toBeDefined();
      expect(typeDef(t)!.planCap, t).toBeDefined();
    }
    expect(isKnownType("plan_lock_prompt")).toBe(true);
    expect(isKnownType("plan_place_changed")).toBe(true);
  });
  it("types nothing produces yet are marked later; the two written today are not", () => {
    for (const t of ["plan_helper_request", "plan_repick_answer", "plan_quick_repick", "plan_table_lost", "plan_weekly_prompt", "plan_were_here"]) {
      expect(typeDef(t)!.later, t).toBe(true);
    }
    for (const t of ["plan_lock_prompt", "plan_place_changed"]) expect(typeDef(t)!.later, t).toBeUndefined();
  });
  it("the lock prompt fits open plans; a place change fits decided ones", () => {
    expect(typeDef("plan_lock_prompt")!.liveStates).toEqual(["draft", "gathering", "voting"]);
    expect(typeDef("plan_place_changed")!.liveStates).toEqual(["locked", "booking", "booked"]);
  });
  it("the cap numbers are 2, or 3 with a change, for a friend and 5 for the organiser", () => {
    expect(DEFAULT_CONFIG.planCap).toEqual({ friend: 2, friendWithChange: 3, organiser: 5 });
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
