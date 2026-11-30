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
