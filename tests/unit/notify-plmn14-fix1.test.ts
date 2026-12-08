import { describe, expect, it } from "vitest";
import { typeDef, type TypeDef } from "../../services/notify/src/catalogue";
import { DEFAULT_CONFIG } from "../../services/notify/src/config";
import { decide, type Facts, type PlanFacts } from "../../services/notify/src/policy";
import { zoned } from "../../services/notify/src/time";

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

describe("a second change does not use up the friend's third slot", () => {
  it("the first change after two messages goes out", () => {
    expect(reason(facts("plan_place_changed", plan("locked"), { counted: 2, changes: 0 }))).toBe("send");
  });
  it("a second change at two messages is held as limit", () => {
    expect(reason(facts("plan_place_changed", plan("locked"), { counted: 2, changes: 1 }))).toBe("limit");
  });
  it("a reminder after one change still fits the third slot", () => {
    expect(reason(facts("plan_reminder", plan("locked"), { counted: 2, changes: 1 }))).toBe("send");
  });
});

