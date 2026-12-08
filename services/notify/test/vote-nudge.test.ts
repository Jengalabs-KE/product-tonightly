/**
 * T34 vote reminders (`plan_nudge`): the words name the time the vote closes and never anyone
 * else, and the policy still applies the person's switch, quiet hours and the daily limit.
 * Made-up names and places only.
 */
import { describe, expect, it } from "vitest";
import { capTypes, typeDef } from "../src/catalogue";
import { DEFAULT_CONFIG } from "../src/config";
import { decide, type Facts, type Pref } from "../src/policy";
import { render, type RenderCtx, type RenderPlan } from "../src/templates";
import { zoned } from "../src/time";

const TZ = "Africa/Nairobi";
const at = (hhmm: string, date = "2027-02-05") => zoned(date, hhmm, TZ);
const cfg = DEFAULT_CONFIG;

const plan = (o: Partial<RenderPlan> = {}): RenderPlan => ({
  id: "00000000-0000-4000-8000-000000000001",
  kind: "plan",
  title: "Friday dinner",
  occasion: "dinner",
  start: at("20:00", "2027-02-06"),
  deadline: at("18:00"),
  placeName: null,
  organiserFirstName: "Amani",
  inCount: 5,
  votedCount: 3,
  partySize: null,
  ...o,
});
const ctx = (payload: Record<string, unknown>, o: Partial<RenderCtx> = {}): RenderCtx => ({
  type: "plan_nudge",
  payload,
  now: at("14:00"),
  tz: TZ,
  recipientIsOrganiser: false,
  plan: plan(),
  place: null,
  event: null,
  crew: null,
  personFirstName: null,
  ...o,
});

describe("the reminder's words", () => {
  it("the half-way reminder: counts and the closing time", () => {
    const c = render(ctx({ missing: ["vote"], reminder: "half", closesAt: at("18:00").toISOString() }));
    expect(c).toMatchObject({ title: "Your vote's missing", body: "3 of 5 voted. Polls close at 6pm." });
    expect(c.url).toMatch(/\/vote$/);
  });

  it("1 hour before: says so, with the closing time", () => {
    const c = render(ctx({ missing: ["vote"], reminder: "hour_before", closesAt: at("18:00").toISOString() }));
    expect(c).toMatchObject({ title: "1 hour left to vote", body: "3 of 5 voted. Polls close at 6pm." });
  });

  it("the organiser's nudge: the group is waiting, with the closing time, and no names", () => {
    const c = render(ctx({ missing: ["vote"], reminder: "manual", closesAt: at("18:30").toISOString() }));
    expect(c).toMatchObject({ title: "Your vote's needed", body: "The group is waiting on your vote for dinner. Polls close at 6:30pm." });
    expect(`${c.title} ${c.body}`).not.toContain("Amani");
  });

  it("the time the vote really closes wins over the stored deadline (an extension)", () => {
    const c = render(ctx({ missing: ["vote"], reminder: "hour_before", closesAt: at("18:30").toISOString() }));
    expect(c.body).toBe("3 of 5 voted. Polls close at 6:30pm.");
  });

  it("a missing or broken closing time falls back to the Plan's deadline, or to no time", () => {
    expect(render(ctx({ missing: ["vote"], closesAt: "not a time" })).body).toBe("3 of 5 voted. Polls close at 6pm.");
    expect(render(ctx({ missing: ["vote"] }, { plan: plan({ deadline: null }) })).body).toBe("3 of 5 voted.");
  });
});

describe("the per-plan limit for reminders (a friend 2, the organiser 5), kept apart from the capped set", () => {
  const had = (planNudges: number, counted = 0) => ({ today: 0, todayCapped: 0, week: 0, sameType: 0, planNudges, planCap: { counted, changes: 0 } });

  it("reminders are not in the capped set, so they never use up the slots of 'It's on' or a place change", () => {
    expect(capTypes("friend").counted).not.toContain("plan_nudge");
    expect(capTypes("organiser").counted).not.toContain("plan_nudge");
  });

  it("a friend gets 2 reminders about one plan, then none: also after an extension or re-open (the count is for the whole plan)", () => {
    expect(decide(facts({ counts: had(0) }), cfg)).toMatchObject({ action: "send" });
    expect(decide(facts({ counts: had(1) }), cfg)).toMatchObject({ action: "send" });
    expect(reason(facts({ counts: had(cfg.planCap.friend) }))).toBe("limit");
    expect(reason(facts({ counts: had(7) }))).toBe("limit");
  });

  it("the organiser's own limit is the organiser's number", () => {
    const org = { ...facts().plan!, isOrganiser: true };
    expect(reason(facts({ plan: org, counts: had(cfg.planCap.friend) }))).toBe("send");
    expect(reason(facts({ plan: org, counts: had(cfg.planCap.organiser) }))).toBe("limit");
  });

  it("'It's on' and a place change still go after two reminders", () => {
    for (const type of ["plan_locked", "plan_place_changed"]) {
      const f = facts({
        def: typeDef(type)!,
        plan: { ...facts().plan!, status: "locked" },
        // Two reminders sent, none of the capped messages: the capped set is empty.
        counts: had(2, 0),
      });
      expect(decide(f, cfg)).toMatchObject({ action: "send" });
    }
  });

  it("and the cap still holds a third capped message", () => {
    const f = facts({ def: typeDef("plan_locked")!, plan: { ...facts().plan!, status: "locked" }, counts: had(0, cfg.planCap.friend) });
    expect(reason(f)).toBe("limit");
  });
});

/** A member who can get anything, about a Plan on Saturday at 8pm that is still voting. */
function facts(o: Partial<Facts> = {}): Facts {
  return {
    now: at("14:00"),
    tz: TZ,
    def: typeDef("plan_nudge")!,
    createdAt: o.now ?? at("14:00"),
    expiresAt: null,
    crewId: null,
    user: { status: "active", deleted: false, kind: "member" },
    consent: { notifications: true, whatsapp: true, marketing: false, notificationsWording: "C-NOT-2", whatsappWording: "c-war-2" },
    prefs: { all: null, type: null },
    devices: 1,
    whatsapp: { linked: true, optedOut: false },
    plan: { status: "voting", start: at("20:00", "2027-02-06"), date: "2027-02-06", member: { state: "in", approved: true }, isOrganiser: false, startMoved: false },
    counts: { today: 0, todayCapped: 0, week: 0, sameType: 0 },
    ...o,
  };
}
const pref = (p: Partial<Pref>): Pref => ({ push: true, whatsapp: true, quiet: null, mutedCrews: [], ...p });
const reason = (f: Facts) => {
  const d = decide(f, cfg);
  return d.action === "suppress" ? d.reason : d.action;
};

describe("the policy still applies", () => {
  it("goes out by push on an ordinary afternoon", () => {
    expect(decide(facts(), cfg)).toMatchObject({ action: "send", channel: "push" });
  });

  it("the person's switch for this type turns it off, WhatsApp included", () => {
    expect(reason(facts({ prefs: { all: null, type: pref({ push: false, whatsapp: false }) } }))).toBe("type_off");
    expect(reason(facts({ prefs: { all: pref({ push: false, whatsapp: false }), type: null } }))).toBe("type_off");
  });

  it("quiet hours: at 23:30 for tomorrow's Plan it does not buzz (too stale by 09:00, so it is dropped)", () => {
    const d = decide(facts({ now: at("23:30"), createdAt: at("23:30") }), cfg);
    expect(d.action).not.toBe("send");
  });

  it("the daily limit: held after 3 capped plan messages today, when the Plan is not today", () => {
    expect(reason(facts({ counts: { today: 3, todayCapped: 3, week: 3, sameType: 0 } }))).toBe("limit");
  });

  it("held by quiet hours past the closing time: dropped, not sent late (payload.expiresAt = closesAt)", () => {
    const own = { all: pref({ quiet: { from: 9 * 60, to: 10 * 60 + 45 } }), type: null };
    const now = at("09:30");
    // Without the closing time the reminder would wait for 10:45 and go out after the vote closed at 10:30.
    expect(decide(facts({ now, createdAt: now, prefs: own }), cfg)).toMatchObject({ action: "defer" });
    const d = decide(facts({ now, createdAt: now, prefs: own, expiresAt: at("10:30") }), cfg);
    expect(d).toMatchObject({ action: "suppress", reason: "quiet_hours" });
    // And one held to a time before the vote closes still goes out then.
    expect(decide(facts({ now, createdAt: now, prefs: own, expiresAt: at("11:30") }), cfg)).toMatchObject({ action: "defer" });
  });

  it("a closed Plan's reminder goes stale", () => {
    expect(reason(facts({ plan: { ...facts().plan!, status: "locked" } }))).toBe("stale");
  });

  it("a person who is out gets nothing", () => {
    expect(decide(facts({ plan: { ...facts().plan!, member: { state: "out", approved: true } } }), cfg).action).toBe("suppress");
  });
});
