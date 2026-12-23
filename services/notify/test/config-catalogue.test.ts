import { describe, expect, it } from "vitest";
import { CATALOGUE, capTypes, isKnownType, settingsTypes, typeDef } from "../src/catalogue";
import { configFrom, DEFAULT_CONFIG } from "../src/config";
import { PLAN_NOTIFICATION_TYPES, type PlanNotificationType } from "../../../packages/contracts/src/notify";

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

const OPEN = ["draft", "gathering", "voting"];
const DECIDED = ["locked", "booking", "booked"];
type TableRow = { cap: "outside" | "none" | { counts: string[]; change?: boolean }; inApp: boolean; states: string[] | null };
/** The fixed type table of plan/G3-PARTS.md (plg3n1): cap flag, in-app flag and live states for each id. */
const TABLE: Record<PlanNotificationType, TableRow> = {
  plan_locked: { cap: { counts: ["friend"] }, inApp: false, states: DECIDED },
  plan_lock_prompt: { cap: { counts: ["organiser"] }, inApp: false, states: OPEN },
  plan_place_changed: { cap: { counts: ["friend", "organiser"], change: true }, inApp: false, states: [...OPEN, ...DECIDED] },
  plan_first_reply: { cap: { counts: ["organiser"] }, inApp: false, states: [...OPEN, ...DECIDED] },
  plan_new_places: { cap: "none", inApp: true, states: OPEN },
  plan_reminder: { cap: { counts: ["friend", "organiser"] }, inApp: false, states: DECIDED },
  plan_checkin: { cap: "outside", inApp: false, states: DECIDED },
  plan_rsvp_prompt: { cap: { counts: ["organiser"] }, inApp: false, states: DECIDED },
  plan_walkin_offer: { cap: "none", inApp: true, states: ["locked", "booking"] },
  plan_keep_or_cancel: { cap: "none", inApp: true, states: [...OPEN, ...DECIDED] },
  plan_cancelled: { cap: "none", inApp: false, states: ["cancelled"] },
  plan_reopened: { cap: "none", inApp: true, states: ["voting"] },
  plan_restored: { cap: "outside", inApp: false, states: [...OPEN, ...DECIDED] },
  plan_table_lost: { cap: "outside", inApp: false, states: ["locked"] },
  plan_limit_check: { cap: "none", inApp: true, states: OPEN },
  plan_helper_request: { cap: "outside", inApp: false, states: [...OPEN, "locked"] },
  plan_repick_ask: { cap: "none", inApp: true, states: DECIDED },
  plan_repick_answer: { cap: "outside", inApp: false, states: DECIDED },
  plan_quick_repick: { cap: { counts: ["friend"], change: true }, inApp: false, states: DECIDED },
  crew_weekly_prompt: { cap: "none", inApp: false, states: null },
  plan_changed: { cap: { counts: ["friend", "organiser"], change: true }, inApp: false, states: [...OPEN, ...DECIDED] },
  plan_note_updated: { cap: "none", inApp: true, states: [...OPEN, ...DECIDED] },
  // T35 (DECISIONS #49): no "Still coming?" push of its own (it rides on plan_reminder); both of these are capped.
  plan_resize_offer: { cap: { counts: ["friend", "organiser"] }, inApp: false, states: DECIDED },
  plan_running_late: { cap: { counts: ["organiser"] }, inApp: false, states: DECIDED },
  plan_option_turned_down: { cap: "none", inApp: true, states: OPEN },
  plan_self_check: { cap: { counts: ["organiser"] }, inApp: false, states: ["booking"] },
  plan_booking_handoff: { cap: "outside", inApp: false, states: [...OPEN, ...DECIDED] },
  plan_added_name_joined: { cap: "none", inApp: true, states: [...OPEN, ...DECIDED] },
  plan_new_organiser: { cap: "outside", inApp: false, states: [...OPEN, ...DECIDED] },
};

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
  it("the shared list is walked: every id has a catalogue row, and the cap flag, in-app flag and live states are the table's", () => {
    for (const id of PLAN_NOTIFICATION_TYPES) {
      const want = TABLE[id];
      const d = typeDef(id);
      expect(d, `${id} has a catalogue row`).toBeDefined();
      expect(isKnownType(id), id).toBe(true);
      expect(!!d!.inApp, `${id} in-app`).toBe(want.inApp);
      if (want.cap === "outside") expect(d!.planCap, `${id} cap`).toBe("outside");
      else if (want.cap === "none") expect(d!.planCap, `${id} cap`).toBeUndefined();
      else {
        expect(typeof d!.planCap, `${id} cap`).toBe("object");
        const c = d!.planCap as { counts: string[]; change?: boolean };
        expect([...c.counts].sort(), `${id} counts`).toEqual([...want.cap.counts].sort());
        expect(!!c.change, `${id} change`).toBe(!!want.cap.change);
      }
      expect(d!.planBound, `${id} planBound`).toBe(want.states !== null);
      if (want.states) expect([...(d!.liveStates ?? [])].sort(), `${id} live states`).toEqual([...want.states].sort());
      // The API's WhatsApp worker has a template only for these two (the template test is in apps/api).
      if (id !== "plan_locked" && id !== "plan_reminder") expect(d!.whatsapp, `${id} whatsapp`).toBe("never");
    }
  });
  it("the table and the shared list name the same ids", () => {
    expect(Object.keys(TABLE).sort()).toEqual([...PLAN_NOTIFICATION_TYPES].sort());
    expect(new Set(PLAN_NOTIFICATION_TYPES).size).toBe(PLAN_NOTIFICATION_TYPES.length);
  });
  it("no old id is left in the catalogue", () => {
    for (const old of ["plan_walk_in", "plan_weekly_prompt", "plan_were_here"]) expect(isKnownType(old), old).toBe(false);
  });
  it("in-app rows never carry a cap flag (they use no slot), and only the table's rows are in-app", () => {
    for (const d of CATALOGUE.filter((x) => x.inApp)) {
      expect(d.planCap, d.type).toBeUndefined();
      expect(d.whatsapp, d.type).toBe("never");
    }
    expect(CATALOGUE.filter((x) => x.inApp).map((x) => x.type).sort()).toEqual(
      PLAN_NOTIFICATION_TYPES.filter((t) => TABLE[t].inApp).sort(),
    );
  });
  it("types nothing produces yet are marked later; the ones written today are not", () => {
    for (const t of ["plan_helper_request", "plan_quick_repick", "plan_table_lost", "crew_weekly_prompt", "plan_checkin", "plan_first_reply"]) {
      expect(typeDef(t)!.later, t).toBe(true);
    }
    // plan_repick_ask and plan_repick_answer are written by the API since plg3s2b.
    for (const t of ["plan_lock_prompt", "plan_place_changed", "plan_walkin_offer", "plan_repick_ask", "plan_repick_answer"]) {
      expect(typeDef(t)!.later, t).toBeUndefined();
    }
  });
  it("the lock prompt fits open plans; a place change fits open and decided ones", () => {
    expect(typeDef("plan_lock_prompt")!.liveStates).toEqual(["draft", "gathering", "voting"]);
    expect(typeDef("plan_place_changed")!.liveStates).toEqual(["draft", "gathering", "voting", "locked", "booking", "booked"]);
  });
  it("the cap numbers are 2, or 3 with a change, for a friend and 5 for the organiser", () => {
    expect(DEFAULT_CONFIG.planCap).toEqual({ friend: 2, friendWithChange: 3, organiser: 5 });
  });
  it("the night route's queued type is known: a friend got home safe", () => {
    const d = typeDef("night_home_safe");
    expect(d).toBeDefined();
    expect(d).toMatchObject({ planBound: true, base: "plan", group: "safety", whatsapp: "never", switchable: true });
    expect(d!.later).toBeFalsy();
    expect(d!.liveStates).toEqual(["locked", "booking", "booked", "happened"]);
    expect(d!.staleAfterMin).toBeLessThanOrEqual(120);
    expect(settingsTypes().map((x) => x.type)).toContain("night_home_safe");
    // The reminder to the person who went home is a different message, and stays as it was.
    expect(typeDef("home_safe")).toMatchObject({ label: "Home safe check", switchable: false, later: true, staleAfterMin: 90 });
  });
  it("the night route's 'Home safe?' ask (T42) is known: push only, outside the per-plan cap, short-lived, quiet hours kept", () => {
    const d = typeDef("night_home_safe_ask");
    expect(d).toMatchObject({ planBound: true, base: "plan", group: "safety", whatsapp: "never", switchable: true, planCap: "outside", canBeTonight: true });
    expect(d!.later).toBeFalsy();
    expect(d!.ignoresQuiet).toBeFalsy();
    expect(d!.inApp).toBeFalsy();
    expect(d!.liveStates).toEqual(["locked", "booking", "booked", "happened"]);
    expect(d!.staleAfterMin).toBe(30);
    expect(settingsTypes().map((x) => x.type)).toContain("night_home_safe_ask");
    expect(capTypes("friend").counted).not.toContain("night_home_safe_ask");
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
