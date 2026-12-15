import { describe, expect, it } from "vitest";
import { remindLimitFor } from "@tonightly/contracts";
import { typeDef } from "../src/catalogue";
import { DEFAULT_CONFIG, configFrom, type NotifyConfig } from "../src/config";
import { REMINDER_TYPES, decide, type Facts } from "../src/policy";
import { zoned } from "../src/time";

// pb2b: on a free plan Tilly reminds the organiser and the first people added, up to the limit.
const TZ = "Africa/Nairobi";
const at = (hhmm: string, date = "2027-02-05") => zoned(date, hhmm, TZ);
const on: NotifyConfig = { ...DEFAULT_CONFIG, remindLimitOn: true };

function facts(type: string, rank: number | null, status?: string): Facts {
  const d = typeDef(type)!;
  return {
    now: at("14:00"),
    tz: TZ,
    def: d,
    createdAt: at("14:00"),
    expiresAt: null,
    crewId: null,
    user: { status: "active", deleted: false, kind: "member" },
    consent: { notifications: true, whatsapp: true, marketing: true, notificationsWording: "C-NOT-2", whatsappWording: "c-war-2" },
    prefs: { all: null, type: null },
    devices: 1,
    whatsapp: { linked: true, optedOut: false },
    plan: {
      status: status ?? d.liveStates?.[0] ?? "voting", start: at("20:00"), date: "2027-02-05",
      member: { state: "in", approved: true }, isOrganiser: rank === 1, startMoved: false,
      remind: { rank, limit: remindLimitFor("free") },
    },
    counts: { today: 0, todayCapped: 0, week: 0, sameType: 0 },
  };
}

const sentTo = (type: string, people: number, cfg: NotifyConfig, status?: string) =>
  Array.from({ length: people }, (_, i) => i + 1).filter((rank) => decide(facts(type, rank, status), cfg).action === "send");

describe("the plan reminder limit (pb2b)", () => {
  it("16 people in a free plan: 15 reminders, none to the 16th", () => {
    const got = sentTo("plan_reminder", 16, on, "booked");
    expect(got).toHaveLength(15);
    expect(got).not.toContain(16);
    const d = decide(facts("plan_reminder", 16, "booked"), on);
    expect(d).toMatchObject({ action: "suppress", reason: "limit" });
  });

  it("nudges to vote follow the same set", () => {
    expect(sentTo("plan_nudge", 20, on, "voting")).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
  });

  it("is off by default: production keeps reminding everyone until Nilay says yes", () => {
    expect(DEFAULT_CONFIG.remindLimitOn).toBe(false);
    expect(configFrom({}, {}).remindLimitOn).toBe(false);
    expect(configFrom({ remind_limit_on: "true" }, {}).remindLimitOn).toBe(false);
    expect(configFrom({ remind_limit_on: true }, {}).remindLimitOn).toBe(true);
    expect(sentTo("plan_reminder", 16, DEFAULT_CONFIG, "booked")).toHaveLength(16);
  });

  it("never holds back plan updates that are not Tilly's reminders (votes, invites, It's on, still coming)", () => {
    for (const t of ["plan_locked", "plan_invite", "plan_still_coming", "plan_cancelled", "plan_place_changed"]) {
      expect(REMINDER_TYPES.has(t)).toBe(false);
      expect(decide(facts(t, 40), on).action, t).not.toBe("suppress");
    }
  });

  it("a person not counted (a party guest by RSVP) is not held back", () => {
    expect(decide(facts("plan_reminder", null, "booked"), on).action).toBe("send");
  });
});
