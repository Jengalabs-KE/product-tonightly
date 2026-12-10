/**
 * The editorial lane's admin actions (ps29): only curators and the founder may run them, the inputs
 * are checked before anything is sent, each becomes one fixed SQL call, and each SQL function checks
 * the role again and writes an audit row. Ids are made up.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { adminActions, canRun, STAFF_ROLES } from "../../src/contract/admin.ts";
import { canUseEditorial, editorialActions, type EditorialActionName } from "../../src/editorial/contract.ts";
import { canOpen } from "../../src/lib/roles.ts";
import { buildCall } from "../../src/server/api/local.ts";

const ID = "00000000-0000-4000-8000-0000000e0001";
const AREA = "00000000-0000-4000-8000-0000000e00a1";
const NAMES = Object.keys(editorialActions) as EditorialActionName[];
const sql = readFileSync(join(import.meta.dirname, "../../../../supabase/migrations/20261212130000_ps29_editorial.sql"), "utf8");

describe("editorial actions in the admin contract", () => {
  it("are the five actions, all part of adminActions", () => {
    expect(NAMES.sort()).toEqual(["editorial.add", "editorial.edit", "editorial.publish", "editorial.remove", "editorial.unpublish"]);
    for (const n of NAMES) expect(adminActions[n]).toBe(editorialActions[n]);
  });

  it("only curator and founder can run them", () => {
    for (const n of NAMES) {
      for (const role of STAFF_ROLES) expect(canRun(n, [role]), `${n} as ${role}`).toBe(role === "curator" || role === "founder");
      expect(canRun(n, [])).toBe(false);
    }
    expect(canUseEditorial(["curator"])).toBe(true);
    expect(canUseEditorial(["founder"])).toBe(true);
    expect(canUseEditorial(["ops", "moderator"])).toBe(false);
    expect(canOpen("editorial", ["curator"])).toBe(true);
    expect(canOpen("editorial", ["ops"])).toBe(false);
    expect(canOpen("editorial", ["moderator"])).toBe(false);
  });

  it("checks the inputs before anything is sent", () => {
    const add = adminActions["editorial.add"].input;
    const ok = { areaId: AREA, month: "2026-12-01", placeId: ID, reason: "  New rooftop menu,   best at sunset. " };
    const parsed = add.safeParse(ok);
    expect(parsed.success && parsed.data.reason).toBe("New rooftop menu, best at sunset.");
    expect(add.safeParse({ ...ok, reason: "" }).success).toBe(false);
    expect(add.safeParse({ ...ok, reason: "   short  " }).success).toBe(false);
    expect(add.safeParse({ ...ok, reason: "x".repeat(201) }).success).toBe(false);
    expect(add.safeParse({ ...ok, month: "2026-12-15" }).success).toBe(false);
    expect(add.safeParse({ ...ok, month: "2026-13-01" }).success).toBe(false);
    expect(add.safeParse({ ...ok, placeId: "1; drop table" }).success).toBe(false);
    expect(adminActions["editorial.remove"].input.safeParse({ pickId: ID, why: "no" }).success).toBe(false);
    expect(adminActions["editorial.remove"].input.safeParse({ pickId: ID, why: "Closed for good" }).success).toBe(true);
    expect(adminActions["editorial.publish"].input.safeParse({ areaId: AREA, month: "2027-01-01" }).success).toBe(true);
    expect(adminActions["editorial.unpublish"].input.safeParse({ areaId: AREA, month: "2027-01-01" }).success).toBe(false);
  });

  it("builds one fixed call per action, actor first, values as parameters", () => {
    expect(buildCall("editorial.add", { areaId: AREA, month: "2026-12-01", placeId: ID, reason: "A good reason here" })).toEqual({
      text: "select private.admin_editorial_add($1::uuid, $2, $3::date, $4, $5) as result",
      values: [AREA, "2026-12-01", ID, "A good reason here"],
    });
    expect(buildCall("editorial.remove", { pickId: ID, why: "Closed" }).text).toBe("select private.admin_editorial_remove($1::uuid, $2, $3) as result");
    expect(buildCall("editorial.publish", { areaId: AREA, month: "2026-12-01" }).text).toBe(
      "select private.admin_editorial_publish($1::uuid, $2, $3::date) as result",
    );
  });

  it("each SQL function checks curator or founder and writes an audit row", () => {
    for (const n of NAMES) {
      const fn = editorialActions[n].sql.fn;
      const start = sql.indexOf(`create or replace function private.${fn}(`);
      expect(start, fn).toBeGreaterThan(0);
      const body = sql.slice(start, sql.indexOf("end $$;", start));
      expect(body, fn).toContain("private.admin_begin(p_actor, array['curator', 'founder'])");
      expect(body, fn).toMatch(new RegExp(`private\\.admin_log\\('${n.replace(".", "\\.")}'`));
      // The function takes the actor plus one argument per contract input, in order.
      const params = /\(([^)]*)\)/.exec(sql.slice(start))![1]!.split(",").length;
      expect(params, fn).toBe(editorialActions[n].sql.args.length + 1);
    }
    expect(sql).toMatch(/grant execute on function[\s\S]*private\.admin_editorial_add\(uuid, uuid, date, uuid, text\)[\s\S]*to service_role;/);
    expect(sql).toMatch(/revoke all on function[\s\S]*private\.admin_editorial_add\(uuid, uuid, date, uuid, text\)[\s\S]*from public, anon, authenticated;/);
  });

  it("has no paid slot: nothing in the lane reads money, partners or promotions", () => {
    const src = [sql, readFileSync(join(import.meta.dirname, "../../src/editorial/rules.ts"), "utf8")].join("\n").toLowerCase();
    for (const word of ["sponsor", "promoted", "boost", "bid", "paid_"]) expect(src, word).not.toContain(word);
  });
});
