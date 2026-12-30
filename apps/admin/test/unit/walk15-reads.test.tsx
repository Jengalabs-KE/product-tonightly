/**
 * pwalk15 N21 to N25 and N28: what the activity log and the appeals list ask the database for, and what they
 * show of it. Made-up rows; the database client is a stand-in that records each query.
 */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { React?: unknown }).React = React;

type Row = Record<string, unknown>;
const h = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, calls: [] as unknown[][] }));

class Query {
  constructor(private table: string) {}
  private add(op: string, ...a: unknown[]) {
    h.calls.push([this.table, op, ...a]);
    return this;
  }
  select() { return this; }
  order() { return this; }
  limit() { return this; }
  range() { return this; }
  not() { return this; }
  or() { return this; }
  eq(...a: unknown[]) { return this.add("eq", ...a); }
  in(...a: unknown[]) { return this.add("in", ...a); }
  like(...a: unknown[]) { return this.add("like", ...a); }
  then(ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) {
    const data = h.tables[this.table] ?? [];
    return Promise.resolve({ data, error: null, count: data.length }).then(ok, bad);
  }
}
vi.mock("server-only", () => ({}));
vi.mock("../../src/server/supabase.ts", () => ({ staffClient: () => ({ from: (t: string) => new Query(t) }) }));
vi.mock("@/src/server/session.ts", () => ({ requireStaff: async () => ({ userId: "me", firstName: "Wairimu", roles: ["ops"], accessToken: "t" }) }));

const { default: Activity } = await import("../../app/(console)/activity/page.tsx");
const { reportList } = await import("../../src/server/data.ts");

const OTHER = "00000000-0000-4000-8000-0000000000b2";
const NEW = "00000000-0000-4000-8000-0000000000c3";
const page = async (sp: { action?: string; actor?: string; target?: string } = {}) =>
  renderToStaticMarkup(await Activity({ searchParams: Promise.resolve(sp) })).replace(/<!-- -->/g, "");
const asked = (op: string) => h.calls.filter((c) => c[0] === "audit_log" && c[1] === op).map((c) => c.slice(2));
const row = (o: Row): Row => ({ seq: 1, actor: OTHER, actor_role: "service_role", detail: {}, created_at: "2026-12-22T08:00:00Z", ...o });

beforeEach(() => {
  h.calls = [];
  h.tables = {
    admin_staff_names: [{ user_id: OTHER, first_name: "Rehema" }, { user_id: NEW, first_name: "Jabari" }],
    areas: [{ id: "ar1", name: "Westlands" }],
    audit_log: [],
  };
});

describe("the activity log", () => {
  it("N21: a first name finds that person, and a name nobody has says so", async () => {
    await page({ actor: "rehema" });
    expect(asked("in")).toEqual([["actor", [OTHER]]]);
    h.calls = [];
    h.tables.audit_log = [row({ action: "admin.queue.take" })];
    const html = await page({ actor: "Nobody" });
    expect(html).toContain("No member of staff is called “Nobody”.");
    expect(html).not.toContain("admin.queue.take");
  });

  it("N22: no match says so", async () => {
    expect(await page({ action: "zzz" })).toContain("No rows match.");
  });

  it("N23: part of an action and the start of an ID are enough", async () => {
    await page({ action: "hand_check", target: "d3096be2" });
    expect(asked("like")).toEqual([["action", "%hand_check%"], ["target_id", "d3096be2%"]]);
  });

  it("N24: advisory and booking rows say which area and what was decided; a role change names the person", async () => {
    h.tables.audit_log = [
      row({ seq: 3, action: "admin.advisory.raise", detail: { area_id: "ar1", level: "hide", first_day: "2027-01-10", message: "Roads shut today" } }),
      row({ seq: 2, action: "admin.booking.resolve", detail: { from: "human_review", to: "declined", note: "Full tonight" } }),
      row({ seq: 1, action: "admin.staff.grant", target_table: "staff_roles", target_id: NEW, detail: { role: "ops" } }),
    ];
    const html = await page();
    for (const said of ["area: Westlands", "level: hide", "message: Roads shut today", "note: Full tonight", "<div>Jabari</div>"]) expect(html).toContain(said);
  });

  it("N25: a full page says it is only the newest", async () => {
    h.tables.audit_log = Array.from({ length: 200 }, (_, i) => row({ seq: i, action: "admin.queue.take" }));
    expect(await page()).toContain("Showing the newest 200 rows.");
    h.tables.audit_log = h.tables.audit_log.slice(0, 199);
    expect(await page()).not.toContain("Showing the newest");
  });
});

describe("N28: the reason of the first decision", () => {
  it("is the note of that same decision on the same thing, the newest first", async () => {
    h.tables.reports = [{ id: "r1", target_table: "takes", target_id: "t1", decision: "hide", appeal_state: "requested" }];
    h.tables.moderation_actions = [
      { target_table: "takes", target_id: "t1", action: "appeal_upheld", reason: "Not this" },
      { target_table: "users", target_id: "t1", action: "hide", reason: "Nor this" },
      { target_table: "takes", target_id: "t1", action: "hide", reason: "Names a waiter" },
      { target_table: "takes", target_id: "t1", action: "hide", reason: "An older one" },
    ];
    const staff = { userId: "me", firstName: "Wairimu", roles: ["moderator" as const], accessToken: "t", aal: "aal1" };
    expect((await reportList(staff as never)).reasons).toEqual({ r1: "Names a waiter" });
  });
});
