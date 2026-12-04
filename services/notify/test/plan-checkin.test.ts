import { describe, expect, it } from "vitest";
import { capTypes, isKnownType, typeDef } from "../src/catalogue";
import { DEFAULT_CONFIG } from "../src/config";
import type { Tx } from "../src/db";
import { CHECKIN_USEFUL_MIN, CHECKIN_WINDOW_MIN, produceCheckins, produceReminders } from "../src/producers";
import { hasTemplate } from "../src/templates";
import { zoned } from "../src/time";

/**
 * K20 (plan/12 1.6): at the table time each person who is in gets one "We're here" reminder, outside
 * the cap, once even if the producer runs twice, and a person who is out gets none.
 *
 * These tests run the producer against a small stand-in for the database: it answers the producer's
 * three queries from a made-up world, applies the conditions the query text states (the time range,
 * `m.state = 'in'`, `m.join_approved`) and keeps the unique (person, dedupe key) rule the real table
 * has. The same cases run against the real tables in `test/db/plan-checkin.test.ts`, which needs the
 * database ("not run, needs the database" where there is none). Every name here is made up.
 */

const TZ = "Africa/Nairobi";
const at = (hhmm: string, date = "2027-02-06") => zoned(date, hhmm, TZ); // Saturday 6 Feb 2027, Nairobi
const M = 60_000;
const cfg = DEFAULT_CONFIG;

interface Member {
  userId: string;
  state: "in" | "maybe" | "out" | "invited";
  approved?: boolean;
}
interface World {
  plans: { id: string; start: Date }[];
  members: Record<string, Member[]>;
}
interface Queued {
  userId: string;
  type: string;
  payload: Record<string, unknown>;
  dedupeKey: string | null;
}

function fakeTx(world: World) {
  const queued: Queued[] = [];
  const seen = new Set<string>();
  const run = (strings: TemplateStringsArray, ...values: unknown[]): Promise<unknown[]> => {
    const sql = strings.join("?");
    if (sql.includes("insert into public.notifications")) {
      const [userId, type, payload, key] = values as [string, string, Record<string, unknown>, string | null];
      const unique = `${userId}|${key}`;
      if (key !== null && seen.has(unique)) return Promise.resolve([]); // on conflict (user_id, dedupe_key) do nothing
      seen.add(unique);
      queued.push({ userId, type, payload, dedupeKey: key });
      return Promise.resolve([{ id: `n${queued.length}` }]);
    }
    if (sql.includes("from public.plan_members")) {
      const [planId, only] = values as [string, string | null];
      let rows = world.members[planId] ?? [];
      if (sql.includes("m.join_approved")) rows = rows.filter((r) => r.approved !== false);
      if (sql.includes("m.state = 'in'")) rows = rows.filter((r) => r.state === "in");
      if (only) rows = rows.filter((r) => r.userId === only);
      return Promise.resolve(rows.map((r) => ({ userId: r.userId })));
    }
    if (sql.includes("party_rsvps")) return Promise.resolve([]); // the day-before / leave-now query: nothing in this world
    if (sql.includes("from public.plans p")) {
      const [from, to] = values as [Date, Date];
      return Promise.resolve(world.plans.filter((p) => p.start >= from && p.start <= to));
    }
    throw new Error(`the stand-in did not expect: ${sql}`);
  };
  const tx = Object.assign(run, { json: (x: unknown) => x }) as unknown as Tx;
  return { tx, queued };
}

const START = at("20:00");
function world(): World {
  return {
    plans: [{ id: "plan-1", start: START }],
    members: {
      "plan-1": [
        { userId: "amani", state: "in" },
        { userId: "otieno", state: "in" },
        { userId: "wanjiru", state: "maybe" },
        { userId: "kevin", state: "out" },
        { userId: "grace", state: "invited" },
        { userId: "juma", state: "in", approved: false },
      ],
    },
  };
}
const env = (now: Date) => ({ now, cfg });

describe("K20: 'We're here' at the table time", () => {
  it("each person who is in gets one, at the table time; out, maybe, invited and not-yet-let-in get none", async () => {
    const { tx, queued } = fakeTx(world());
    expect(await produceCheckins(tx, env(START))).toBe(2);
    expect(queued.map((q) => q.userId).sort()).toEqual(["amani", "otieno"]);
    for (const q of queued) {
      expect(q.type).toBe("plan_checkin");
      expect(q.payload).toMatchObject({ planId: "plan-1", start: START.toISOString() });
      expect(q.payload.expiresAt).toBe(new Date(START.getTime() + CHECKIN_USEFUL_MIN * M).toISOString());
      expect(q.dedupeKey).toBe(`plan_checkin:plan-1:${START.toISOString()}`);
    }
  });

  it("once, even if the producer runs twice (the run is every 5 minutes, the window is longer)", async () => {
    const { tx, queued } = fakeTx(world());
    await produceCheckins(tx, env(new Date(START.getTime() + 2 * M)));
    expect(await produceCheckins(tx, env(new Date(START.getTime() + 7 * M)))).toBe(0);
    expect(await produceCheckins(tx, env(new Date(START.getTime() + 7 * M)))).toBe(0);
    expect(queued).toHaveLength(2);
  });

  it("not before the table time, and not once the window is over", async () => {
    const { tx, queued } = fakeTx(world());
    expect(await produceCheckins(tx, env(new Date(START.getTime() - M)))).toBe(0);
    expect(await produceCheckins(tx, env(new Date(START.getTime() + (CHECKIN_WINDOW_MIN + 1) * M)))).toBe(0);
    expect(queued).toHaveLength(0);
    expect(await produceCheckins(tx, env(new Date(START.getTime() + CHECKIN_WINDOW_MIN * M)))).toBe(2);
  });

  it("a Plan that moves to a later time is asked again at the new time, and only then", async () => {
    const w = world();
    const { tx, queued } = fakeTx(w);
    await produceCheckins(tx, env(START));
    w.plans[0] = { id: "plan-1", start: at("21:30") };
    expect(await produceCheckins(tx, env(new Date(at("21:30").getTime() + M)))).toBe(2);
    expect(queued.map((q) => q.dedupeKey)).toEqual([
      `plan_checkin:plan-1:${START.toISOString()}`,
      `plan_checkin:plan-1:${START.toISOString()}`,
      `plan_checkin:plan-1:${at("21:30").toISOString()}`,
      `plan_checkin:plan-1:${at("21:30").toISOString()}`,
    ]);
  });

  it("runs inside produceReminders, so the existing 5-minute job queues it", async () => {
    const { tx, queued } = fakeTx(world());
    expect(await produceReminders(tx, env(START))).toBe(2);
    expect(queued.map((q) => q.type)).toEqual(["plan_checkin", "plan_checkin"]);
  });

  it("only the one person asked for (the dry run's own filter)", async () => {
    const { tx, queued } = fakeTx(world());
    await produceCheckins(tx, { now: START, cfg, onlyUserId: "otieno" });
    expect(queued.map((q) => q.userId)).toEqual(["otieno"]);
  });
});

describe("the type: outside the cap, known, with words", () => {
  it("is known to notify, written now (not 'later'), and has a template", () => {
    expect(isKnownType("plan_checkin")).toBe(true);
    expect(typeDef("plan_checkin")!.later).toBeUndefined();
    expect(hasTemplate("plan_checkin")).toBe(true);
  });

  it("is outside the per-plan cap: it counts for no one and is never held by it", () => {
    expect(typeDef("plan_checkin")!.planCap).toBe("outside");
    for (const role of ["friend", "organiser"] as const) expect(capTypes(role).counted).not.toContain("plan_checkin");
  });

  it("the other types this part writes are known, with words, and not 'later'", () => {
    for (const t of ["plan_locked", "plan_lock_prompt", "plan_first_reply", "plan_new_places", "plan_reminder", "plan_nudge", "plan_place_changed"]) {
      expect(isKnownType(t), t).toBe(true);
      expect(hasTemplate(t), t).toBe(true);
      expect(typeDef(t)!.later, t).toBeUndefined();
    }
  });

  it("'new places' stays in the app only, and the first reply counts for the organiser", () => {
    expect(typeDef("plan_new_places")).toMatchObject({ inApp: true });
    expect(typeDef("plan_new_places")!.planCap).toBeUndefined();
    expect(typeDef("plan_first_reply")!.planCap).toEqual({ counts: ["organiser"] });
  });
});
