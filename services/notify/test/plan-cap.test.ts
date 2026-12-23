import { describe, expect, it } from "vitest";
import { capTypes, CATALOGUE, typeDef, type TypeDef } from "../src/catalogue";
import { DEFAULT_CONFIG } from "../src/config";
import { decide, type Facts, type PlanFacts } from "../src/policy";
import { zoned } from "../src/time";

// The per-plan message cap (plan/12 1.7). Friday 5 Feb 2027 in Nairobi; all times are Nairobi time.
const TZ = "Africa/Nairobi";
const at = (hhmm: string, date = "2027-02-05") => zoned(date, hhmm, TZ);
const cfg = DEFAULT_CONFIG;

function def(type: string): TypeDef {
  const d = typeDef(type);
  if (!d) throw new Error(type);
  return d;
}

const plan = (status: string, o: Partial<PlanFacts> = {}): PlanFacts => ({
  status,
  start: at("20:00", "2027-02-10"),
  date: "2027-02-10",
  member: { state: "in", approved: true },
  isOrganiser: false,
  startMoved: false,
  ...o,
});
const organiserPlan = (status: string, o: Partial<PlanFacts> = {}) => plan(status, { isOrganiser: true, ...o });

/** A person who can get anything, a plan five days ahead, and `had` capped messages already sent for it. */
function facts(type: string, p: PlanFacts, had: { counted: number; changes?: number } | null, o: Partial<Facts> = {}): Facts {
  const now = o.now ?? at("12:00");
  return {
    now,
    tz: TZ,
    def: def(type),
    createdAt: now,
    expiresAt: null,
    crewId: null,
    user: { status: "active", deleted: false, kind: "member" },
    consent: { notifications: true, whatsapp: true, marketing: true, notificationsWording: "C-NOT-2", whatsappWording: "c-war-2" },
    prefs: { all: null, type: null },
    devices: 1,
    whatsapp: { linked: true, optedOut: false },
    plan: p,
    counts: { today: 0, todayCapped: 0, week: 0, sameType: 0, ...(had ? { planCap: { counted: had.counted, changes: had.changes ?? 0 } } : {}) },
    ...o,
  };
}

const reason = (f: Facts) => {
  const d = decide(f, cfg);
  return d.action === "suppress" ? d.reason : d.action;
};

describe("group-loop messages are decided, not stale", () => {
  it("a lock prompt for an open plan is sent", () => {
    for (const status of ["draft", "gathering", "voting"]) {
      expect(decide(facts("plan_lock_prompt", organiserPlan(status), null), cfg), status).toMatchObject({ action: "send", channel: "push" });
    }
  });
  it("a lock prompt for a plan that is already decided is stale", () => {
    expect(reason(facts("plan_lock_prompt", organiserPlan("locked"), null))).toBe("stale");
  });
  it("a place change for a decided plan is sent", () => {
    for (const status of ["locked", "booking", "booked"]) {
      expect(decide(facts("plan_place_changed", plan(status), null), cfg), status).toMatchObject({ action: "send", channel: "push" });
    }
  });
  it("K4 goes out on a decided plan", () => {
    for (const status of ["locked", "booking", "booked"]) {
      expect(reason(facts("plan_rsvp_prompt", organiserPlan(status), null)), status).toBe("send");
    }
  });
  it("the first reply goes to the organiser on an open or decided plan", () => {
    for (const status of ["draft", "gathering", "voting", "locked", "booking", "booked"]) {
      expect(reason(facts("plan_first_reply", organiserPlan(status), null)), status).toBe("send");
    }
  });
  it("a place change fits an open plan (a move) as well as a decided one", () => {
    for (const status of ["gathering", "voting"]) expect(reason(facts("plan_place_changed", plan(status), null)), status).toBe("send");
  });
});

describe("a friend's cap: 2, or 3 with a change", () => {
  it("gets It's on, then one reminder", () => {
    expect(reason(facts("plan_locked", plan("locked"), { counted: 0 }))).toBe("send");
    expect(reason(facts("plan_reminder", plan("locked"), { counted: 1 }))).toBe("send");
  });
  it("a second reminder is held as limit", () => {
    expect(reason(facts("plan_reminder", plan("locked"), { counted: 2 }))).toBe("limit");
  });
  it("a third goes out when the place changed", () => {
    expect(reason(facts("plan_place_changed", plan("locked"), { counted: 2 }))).toBe("send");
  });
  it("a third goes out when a quick re-pick starts", () => {
    expect(reason(facts("plan_quick_repick", plan("locked"), { counted: 2 }))).toBe("send");
  });
  it("after a change the reminder is the third; one more is held as limit", () => {
    expect(reason(facts("plan_reminder", plan("locked"), { counted: 2, changes: 1 }))).toBe("send");
    expect(reason(facts("plan_reminder", plan("locked"), { counted: 3, changes: 1 }))).toBe("limit");
    expect(reason(facts("plan_place_changed", plan("locked"), { counted: 3, changes: 1 }))).toBe("limit");
  });
  it("without a change the third reminder or It's on is held", () => {
    expect(reason(facts("plan_locked", plan("locked"), { counted: 2 }))).toBe("limit");
  });
  it("the held message says why, and is kept in Activity as a limit", () => {
    expect(decide(facts("plan_reminder", plan("locked"), { counted: 2 }), cfg)).toMatchObject({ action: "suppress", reason: "limit", class: "plan" });
  });
  it("the co-organiser counts as a friend", () => {
    // Not the organiser, so the friend's cap applies to them.
    expect(reason(facts("plan_reminder", plan("locked", { isOrganiser: false }), { counted: 2 }))).toBe("limit");
  });
  it("the cap holds on the day of the plan too, where the daily limit does not", () => {
    const tonight = plan("booked", { start: at("20:00"), date: "2027-02-05" });
    expect(reason(facts("plan_reminder", tonight, { counted: 2 }, { now: at("17:00") }))).toBe("limit");
    expect(reason(facts("plan_reminder", tonight, { counted: 1 }, { now: at("17:00") }))).toBe("send");
  });
});

describe("the organiser's cap: 5 before the table time", () => {
  it("the fifth goes out, the sixth is held as limit", () => {
    expect(reason(facts("plan_place_changed", organiserPlan("locked"), { counted: 4 }))).toBe("send");
    expect(reason(facts("plan_place_changed", organiserPlan("locked"), { counted: 5 }))).toBe("limit");
    expect(reason(facts("plan_rsvp_prompt", organiserPlan("locked"), { counted: 5 }))).toBe("limit");
    expect(reason(facts("plan_lock_prompt", organiserPlan("voting"), { counted: 5 }))).toBe("limit");
  });
  it("a change does not give the organiser a sixth", () => {
    expect(reason(facts("plan_place_changed", organiserPlan("locked"), { counted: 5, changes: 1 }))).toBe("limit");
  });
  it("after the table time the cap no longer holds", () => {
    const p = organiserPlan("booked", { start: at("20:00"), date: "2027-02-05" });
    expect(reason(facts("plan_rsvp_prompt", p, { counted: 5 }, { now: at("21:00") }))).toBe("send");
    expect(reason(facts("plan_place_changed", p, { counted: 5 }, { now: at("19:00") }))).toBe("limit");
  });
  it("the reminder is in the organiser's capped set too, so the sixth is held", () => {
    expect(reason(facts("plan_reminder", organiserPlan("locked"), { counted: 4 }))).toBe("send");
    expect(reason(facts("plan_reminder", organiserPlan("locked"), { counted: 5 }))).toBe("limit");
  });
  it("the first friend's reply counts for the organiser", () => {
    expect(reason(facts("plan_first_reply", organiserPlan("gathering"), { counted: 4 }))).toBe("send");
    expect(reason(facts("plan_first_reply", organiserPlan("gathering"), { counted: 5 }))).toBe("limit");
  });
});

describe("the cap is per person and per plan", () => {
  it("only this person's messages for this plan are counted, by what the facts hold", () => {
    // Another plan's or person's messages are not in `counts.planCap` (countPlanCap reads one person and one plan).
    expect(reason(facts("plan_reminder", plan("locked"), { counted: 1 }))).toBe("send");
    expect(reason(facts("plan_reminder", plan("locked"), null))).toBe("send");
  });
});

describe("outside the cap", () => {
  const outside = ["plan_table_lost", "plan_helper_request", "plan_checkin", "plan_repick_answer", "review_nudge", "party_reminder", "plan_invite", "booking_counter_offer"];
  it("is marked outside in the catalogue", () => {
    for (const t of outside) expect(def(t).planCap, t).toBe("outside");
  });
  it("table lost, the helper request and We're here are never held, however many were sent", () => {
    const heavy = { counted: 9, changes: 3 };
    expect(reason(facts("plan_table_lost", organiserPlan("locked"), heavy))).toBe("send");
    expect(reason(facts("plan_table_lost", plan("locked"), heavy))).toBe("send");
    expect(reason(facts("plan_helper_request", plan("locked"), heavy))).toBe("send");
    expect(reason(facts("plan_checkin", plan("booked", { start: at("20:00"), date: "2027-02-05" }), heavy, { now: at("19:55") }))).toBe("send");
    expect(reason(facts("plan_repick_answer", plan("locked"), heavy))).toBe("send");
  });
  it("the 3-a-day plan limit never holds table lost, the helper request, the re-pick answer or We're here", () => {
    const today = { todayCapped: 3, today: 3 };
    const counts = (c: Partial<Facts["counts"]>) => ({ today: 0, todayCapped: 0, week: 0, sameType: 0, ...c });
    // On a plan that is not today (class "plan") the daily limit would apply, so it is what is tested.
    for (const t of ["plan_table_lost", "plan_helper_request", "plan_repick_answer", "plan_checkin"]) {
      for (const p of [plan("locked"), organiserPlan("locked")]) {
        expect(reason(facts(t, p, { counted: 0 }, { counts: counts(today) })), t).toBe("send");
      }
    }
    const here = plan("booked", { start: at("20:00"), date: "2027-02-05" });
    expect(reason(facts("plan_checkin", here, { counted: 0 }, { now: at("19:55"), counts: counts(today) }))).toBe("send");
    // Other messages are still held by it: a place change, and a venue's counter-offer.
    expect(decide(facts("plan_place_changed", plan("locked"), { counted: 0 }, { counts: counts(today) }), cfg)).toMatchObject({ action: "suppress", reason: "limit", why: "already 3 plan messages today" });
    expect(reason(facts("booking_counter_offer", plan("locked"), { counted: 0 }, { counts: counts(today) }))).toBe("limit");
  });
  it("table lost is not held by quiet hours; a place change is", () => {
    const night = at("02:00", "2027-02-06");
    expect(decide(facts("plan_table_lost", organiserPlan("locked"), { counted: 0 }, { now: night }), cfg)).toMatchObject({ action: "send" });
    expect(decide(facts("plan_place_changed", plan("locked"), { counted: 0 }, { now: night }), cfg)).toMatchObject({ action: "defer" });
  });
});

describe("what the catalogue counts", () => {
  it("a friend's capped set is It's on, the reminder, a place change, a quick re-pick, a note or change and a resize offer (co-organiser)", () => {
    expect(capTypes("friend")).toEqual({
      counted: ["plan_locked", "plan_reminder", "plan_place_changed", "plan_quick_repick", "plan_changed", "plan_resize_offer"],
      change: ["plan_place_changed", "plan_quick_repick", "plan_changed"],
    });
  });
  it("the organiser's capped set is the prompts, the first reply, the reminder, the booking result and a change", () => {
    expect(capTypes("organiser").counted.sort()).toEqual(
      ["booking_confirmed", "booking_declined", "plan_first_reply", "plan_lock_prompt", "plan_place_changed", "plan_reminder", "plan_rsvp_prompt", "plan_self_check", "plan_changed",
        "plan_resize_offer", "plan_running_late"].sort(),
    );
  });
  it("nothing capped is also marked outside", () => {
    for (const d of CATALOGUE.filter((x) => typeof x.planCap === "object")) {
      expect((d.planCap as { counts: unknown[] }).counts.length, d.type).toBeGreaterThan(0);
    }
  });
});

describe("in-app types: shown in Activity, never pushed, no cap slot", () => {
  const inApp = CATALOGUE.filter((d) => d.inApp);
  const open = ["draft", "gathering", "voting"];
  const status = (d: TypeDef) => (d.liveStates?.includes("locked") ? "locked" : d.liveStates?.[0] ?? open[0]!);

  it("the catalogue has the table's in-app types and none of them carries a cap flag", () => {
    expect(inApp.map((d) => d.type).sort()).toEqual(
      ["plan_keep_or_cancel", "plan_limit_check", "plan_new_places", "plan_reopened", "plan_repick_ask", "plan_walkin_offer", "plan_option_turned_down", "plan_note_updated", "plan_added_name_joined"].sort(),
    );
    for (const d of inApp) expect(d.planCap, d.type).toBeUndefined();
  });
  it("is never sent, whoever the person is and however many messages they have had", () => {
    for (const d of inApp) {
      for (const organiser of [true, false]) {
        const p = plan(status(d), { isOrganiser: organiser });
        const out = decide(facts(d.type, p, { counted: 0 }), cfg);
        expect(out.action, `${d.type} organiser=${organiser}`).toBe("suppress");
        expect(out, d.type).toMatchObject({ reason: "no_channel" });
      }
    }
  });
  it("is never sent to WhatsApp either, even with no push device and a linked number", () => {
    for (const d of inApp) {
      expect(decide(facts(d.type, plan(status(d)), null, { devices: 0 }), cfg).action, d.type).toBe("suppress");
      expect(d.whatsapp, d.type).toBe("never");
    }
  });
  it("does not use up a cap slot: it is not in anyone's capped set", () => {
    const counted = [...capTypes("friend").counted, ...capTypes("organiser").counted];
    for (const d of inApp) expect(counted, d.type).not.toContain(d.type);
  });
  it("a person who turned the type off does not get it at all", () => {
    const f = facts("plan_reopened", plan("voting"), null, { prefs: { all: { push: false, whatsapp: false, quiet: null, mutedCrews: [] }, type: null } });
    expect(reason(f)).toBe("type_off");
  });
  it("a plan that moved on makes it stale, and it is not kept", () => {
    expect(reason(facts("plan_reopened", plan("locked"), null))).toBe("stale");
  });
});
