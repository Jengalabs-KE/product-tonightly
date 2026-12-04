import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EVENT_NAMES, TRACKING_PLAN, type EventSpec } from "../src/plan.js";
import { SQL_BEGIN, SQL_END, trackingPlanSql } from "../src/sql.js";

const migrations = join(__dirname, "../../../supabase/migrations");

describe("tracking plan", () => {
  it("covers every event named in docs/product/18", () => {
    const doc = readFileSync(join(__dirname, "../../../docs/product/18-data-flywheel-and-warehouse.md"), "utf8");
    const table = doc.slice(doc.indexOf("## Event tracking plan"), doc.indexOf("## Model training plan"));
    const named = new Set<string>();
    for (const line of table.split("\n").filter((l) => l.startsWith("| ") && !l.startsWith("| Area") && !l.startsWith("| ---"))) {
      const cell = (line.split("|")[2] ?? "").replace(/\([^)]*\)/g, "");
      for (const raw of cell.split(",")) {
        const name = raw.trim().replace(/\s*\(.*$/, "");
        if (!name) continue;
        // "consent_given/declined" names two events.
        if (name.includes("/")) {
          const [a, b] = name.split("/");
          named.add(a!);
          named.add(a!.replace(/_[a-z]+$/, "_") + b!);
        } else named.add(name);
      }
    }
    expect(named.size).toBeGreaterThan(70);
    for (const n of named) expect(EVENT_NAMES, `missing ${n}`).toContain(n);
  });

  it("names are lower snake case, as events_raw requires", () => {
    for (const n of EVENT_NAMES) expect(n).toMatch(/^[a-z0-9_]+$/);
  });

  it("has no free-text property kind and no property named like personal data", () => {
    const personal = /^(name|first_name|last_name|full_name|phone|msisdn|email|lat|lng|lon|latitude|longitude|location|coords?|address|text|query|message|body|note|contact|handle|username|ip|device_id|push_token)$/;
    for (const n of EVENT_NAMES) {
      const s = TRACKING_PLAN[n] as EventSpec;
      for (const [k, kind] of Object.entries(s.props)) {
        expect(k, `${n}.${k}`).not.toMatch(personal);
        expect(["bool", "int", "uuid", "slug"].includes(kind as string) || Array.isArray(kind), `${n}.${k}`).toBe(true);
      }
      for (const r of s.required ?? []) expect(Object.keys(s.props)).toContain(r);
    }
  });

  it("the newest migration that sets the plan holds exactly this plan", () => {
    const files = readdirSync(migrations).filter((f) => f.endsWith(".sql")).sort()
      .filter((f) => readFileSync(join(migrations, f), "utf8").includes(SQL_BEGIN));
    expect(files.length).toBeGreaterThan(0);
    const sql = readFileSync(join(migrations, files[files.length - 1]!), "utf8");
    const start = sql.indexOf(SQL_BEGIN);
    const end = sql.indexOf(SQL_END);
    expect(start).toBeGreaterThan(-1);
    expect(sql.slice(start, end + SQL_END.length)).toBe(trackingPlanSql());
  });
});

describe("trending feed name (pbp32)", () => {
  it("is a valid feed on the three events that carry a feed", () => {
    for (const n of ["feed_viewed", "card_impression", "card_tapped"]) {
      expect((TRACKING_PLAN as Record<string, EventSpec>)[n]!.props.feed, n).toContain("trending");
    }
  });

  it("the newest plan migration accepts it as a feed name", () => {
    const files = readdirSync(migrations).filter((f) => f.endsWith(".sql")).sort()
      .filter((f) => readFileSync(join(migrations, f), "utf8").includes(SQL_BEGIN));
    expect(readFileSync(join(migrations, files[files.length - 1]!), "utf8")).toContain('"search","trending"]');
  });
});

describe("group loop pilot events (plan/12 section 10.2, B1 to B8)", () => {
  const spec = (n: string) => (TRACKING_PLAN as Record<string, EventSpec>)[n]!;
  const server = ["plan_shared", "first_friend_reply", "guest_joined", "plan_happened", "plan_expired", "message_sent"];
  const client = ["link_opened", "taps_to_in", "organiser_taps_total"];

  it("are in the plan, from the right sender", () => {
    for (const n of server) expect(spec(n)?.from, n).toBe("server");
    for (const n of client) expect(spec(n)?.from, n).toBe("client");
  });

  it("carry only numbers, yes/no and fixed words: no name, free text or ID of a person", () => {
    for (const n of [...server, ...client]) {
      for (const [k, kind] of Object.entries(spec(n)!.props)) {
        expect(kind === "bool" || kind === "int" || Array.isArray(kind), `${n}.${k}`).toBe(true);
      }
    }
  });

  it("plan_shared holds the mode, the shape and the two start measures", () => {
    const p = spec("plan_shared").props;
    expect(p.mode).toEqual(["simple", "open"]);
    expect(p.shape).toEqual(["pick_place", "pick_time", "pick_both", "rsvp"]);
    expect(p.create_to_share_ms).toBe("int");
    expect(p.create_to_share_taps).toBe("int");
  });

  it("plan_locked keeps the four old words and adds the group loop's lock reasons", () => {
    const how = spec("plan_locked").props.how as readonly string[];
    for (const w of ["all_voted", "deadline", "organiser", "extension"]) expect(how).toContain(w);
    for (const w of ["early_agree", "deadline", "default_pick", "organiser_pick", "concierge_pick", "outside",
      "repick_swap", "repick_vote"]) {
      expect(how).toContain(w);
    }
    expect(new Set(how).size).toBe(how.length);
  });

  it("web_guest_joined stays beside guest_joined", () => {
    expect(spec("web_guest_joined")).toBeDefined();
    expect(spec("guest_joined").props.kind).toEqual(["light", "named"]);
  });

  it("the migration g3_01 holds the new events", () => {
    const sql = readFileSync(join(migrations, "20261206121200_g3_01_pilot_events.sql"), "utf8");
    for (const n of [...server, ...client]) expect(sql, n).toContain(`"${n}": {`);
    for (const w of ["early_agree", "default_pick", "organiser_pick", "concierge_pick", "outside", "repick_swap",
      "repick_vote"]) {
      expect(sql, w).toContain(`"${w}"`);
    }
  });
});
