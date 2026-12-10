import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { adminActions, canRun } from "../../src/contract/admin.ts";
import { daysIncluded } from "../../src/advisory/contract.ts";
import { splitAdvisories, type AdvisoryRow } from "../../src/advisory/rules.ts";
import { canOpen } from "../../src/lib/roles.ts";
import { buildCall } from "../../src/server/api/local.ts";

const AREA = "00000000-0000-4000-8000-0000000a0001";
const MSG = "Made-up march in the area for this test";

describe("area advisory actions (ps30)", () => {
  it("only ops and the founder can raise or lift", () => {
    for (const name of ["advisory.raise", "advisory.lift"] as const) {
      expect(canRun(name, ["ops"])).toBe(true);
      expect(canRun(name, ["founder"])).toBe(true);
      expect(canRun(name, ["curator"])).toBe(false);
      expect(canRun(name, ["moderator"])).toBe(false);
    }
    expect(canOpen("advisories", ["ops"])).toBe(true);
    expect(canOpen("advisories", ["curator"])).toBe(false);
  });

  it("checks the days, the level and the message before anything is sent", () => {
    const raise = adminActions["advisory.raise"].input;
    const ok = { areaId: AREA, firstDay: "2026-12-10", lastDay: "2026-12-11", level: "hide", message: MSG };
    expect(raise.safeParse(ok).success).toBe(true);
    expect(raise.safeParse({ ...ok, lastDay: "2026-12-09" }).success).toBe(false);
    expect(raise.safeParse({ ...ok, lastDay: "2026-12-23" }).success).toBe(true); // 14 days
    expect(raise.safeParse({ ...ok, lastDay: "2026-12-24" }).success).toBe(false); // 15 days
    expect(raise.safeParse({ ...ok, level: "close" }).success).toBe(false);
    expect(raise.safeParse({ ...ok, message: "Too short" }).success).toBe(false);
    expect(raise.safeParse({ ...ok, message: "x".repeat(201) }).success).toBe(false);
    expect(raise.safeParse({ ...ok, areaId: "1; drop table" }).success).toBe(false);
    expect(adminActions["advisory.lift"].input.safeParse({ advisoryId: AREA, reason: "" }).success).toBe(false);
    expect(daysIncluded("2026-12-10", "2026-12-10")).toBe(1);
  });

  it("calls the two database functions with the staff member first and typed days", () => {
    const call = buildCall("advisory.raise", { areaId: AREA, firstDay: "2026-12-10", lastDay: "2026-12-11", level: "warn", message: MSG });
    expect(call.text).toBe("select private.admin_advisory_raise($1::uuid, $2, $3::date, $4::date, $5, $6) as result");
    expect(call.values).toEqual([AREA, "2026-12-10", "2026-12-11", "warn", MSG]);
    expect(buildCall("advisory.lift", { advisoryId: AREA, reason: "Roads open" }).text).toBe(
      "select private.admin_advisory_lift($1::uuid, $2, $3) as result",
    );
  });

  it("splits rows into on today, coming and lifted", () => {
    const row = (id: string, first: string, last: string, lifted: string | null = null): AdvisoryRow => ({
      id, area_id: AREA, area: "Test Area", first_day: first, last_day: last, level: "warn", message: MSG,
      raised_by: null, raised_at: "2026-12-01T09:00:00Z", lifted_at: lifted,
    });
    const s = splitAdvisories(
      [row("a", "2026-12-08", "2026-12-09"), row("b", "2026-12-10", "2026-12-10"), row("c", "2026-12-01", "2026-12-07"), row("d", "2026-12-08", "2026-12-08", "2026-12-08T10:00:00Z")],
      "2026-12-08",
    );
    expect(s.active.map((r) => r.id)).toEqual(["a"]);
    expect(s.coming.map((r) => r.id)).toEqual(["b"]);
    expect(s.lifted.map((r) => r.id)).toEqual(["d"]);
  });

  it("the screen opens for its roles only and lifts and raises through the contract", () => {
    const page = readFileSync(join(import.meta.dirname, "../../app/(console)/advisories/page.tsx"), "utf8");
    expect(page).toContain('requireStaff("advisories")');
    expect(page).toContain('action="advisory.raise"');
    expect(page).toContain('action="advisory.lift"');
  });
});
