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
  ilike(...a: unknown[]) { return this.add("ilike", ...a); }
  filter(...a: unknown[]) { return this.add("filter", ...a); }
  gte() { return this; }
  lt() { return this; }
  then(ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) {
    const byId = h.calls.find((c) => c[0] === this.table && c[1] === "in" && c[2] === "id");
    const all = h.tables[this.table] ?? [];
    const data = byId ? all.filter((r) => (byId[3] as unknown[]).includes(r.id)) : all;
    return Promise.resolve({ data, error: null, count: data.length }).then(ok, bad);
  }
}
vi.mock("server-only", () => ({}));
vi.mock("../../src/server/supabase.ts", () => ({ staffClient: () => ({ from: (t: string) => new Query(t) }) }));
vi.mock("@/src/server/session.ts", () => ({ requireStaff: async () => ({ userId: "me", firstName: "Wairimu", roles: ["ops"], accessToken: "t" }) }));

const { default: Activity } = await import("../../app/(console)/activity/page.tsx");
const { eventList, listingSearch, placeSearch, reportList, searchTerm } = await import("../../src/server/data.ts");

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
    // pxwalk15 round 1, minor 8: the list below is empty then.
    expect(html).toContain("as it shows in the full list");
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

describe("pxwalk15 round 1, minor 3: a booking row in the log", () => {
  it("names the venue and its area, and says states and causes in words", async () => {
    h.tables.audit_log = [row({ action: "admin.booking.resolve", target_table: "bookings", target_id: "bk1", detail: { from: "human_review", to: "no_reply", cause: "timer" } })];
    h.tables.bookings = [{ id: "bk1", place_id: "pl1" }];
    h.tables.places = [{ id: "pl1", name: "Made-up Terrace", area_id: "ar1" }];
    const html = await page();
    for (const said of ["venue: Made-up Terrace", "area: Westlands", "from: needs a person", "to: no answer", "by: time ran out"]) expect(html).toContain(said);
    expect(html).not.toMatch(/human_review|no_reply|service_role/);
  });
});

describe("pxwalk15 round 1, major 3: a search for a whole name", () => {
  const staff = { userId: "me", firstName: "Wairimu", roles: ["ops" as const], accessToken: "t", aal: "aal1" };
  const sent = () => h.calls.filter((c) => c[1] === "ilike").map((c) => [c[0], c[3]]);

  it("sends the same words from all three searches", async () => {
    const q = "Made-up (Test), 5% _off\\";
    const pattern = "%Made-up%_Test__%5\\%%\\_off\\\\%";
    await placeSearch(staff as never, q);
    await eventList(staff as never, { q });
    await listingSearch(staff as never, q);
    expect(sent()).toEqual([["places", pattern], ["events", pattern], ["places", pattern], ["events", pattern], ["activities", pattern]]);
  });

  it("never turns a lone sign into one that matches everything", () => {
    expect(searchTerm("%%")).toBe("\\%\\%");
    expect(searchTerm("__")).toBe("\\_\\_");
    expect(searchTerm("((")).toBe("((");
    expect(searchTerm(",,")).toBe(",,");
    expect(searchTerm("**")).toBe("\\_\\_");
    expect(searchTerm('""')).toBe('""');
    expect(searchTerm("\\\\")).toBe("\\\\\\\\");
  });
});

describe("N28: the reason of the first decision", () => {
  const staff = { userId: "me", firstName: "Wairimu", roles: ["moderator" as const], accessToken: "t", aal: "aal1" };
  const appeal = (o: Row = {}): Row => ({ id: "r1", target_table: "takes", target_id: "t1", decision: "hide", appeal_state: "requested", ...o });
  const note = (id: string, reason: string, o: Row = {}): Row => ({ id, target_table: "takes", target_id: "t1", action: "hide", reason, ...o });
  const read = async (notes: Row[], report: Row) => {
    h.tables.reports = [report];
    h.tables.moderation_actions = notes;
    return reportList(staff as never);
  };

  it("is the note the report links to, whatever other decision is newer", async () => {
    const d = await read([note("a2", "The second report's reason"), note("a1", "Names a waiter")], appeal({ moderation_action_id: "a1" }));
    expect(d.reasons).toEqual({ r1: "Names a waiter" });
    expect(d.unsure).toEqual([]);
    expect(h.calls.filter((c) => c[0] === "moderation_actions")).toEqual([["moderation_actions", "in", "id", ["a1"]]]);
  });

  it("with no link, is the note of that same decision on the same thing, when only one fits", async () => {
    const d = await read([
      note("a3", "Not this", { action: "appeal_upheld" }),
      note("a2", "Nor this", { target_table: "users" }),
      note("a1", "Names a waiter"),
    ], appeal());
    expect(d.reasons).toEqual({ r1: "Names a waiter" });
    expect(d.unsure).toEqual([]);
  });

  it("with no link and two decisions that fit, gives no reason and says it is not certain", async () => {
    const d = await read([note("a2", "A newer one"), note("a1", "An older one")], appeal());
    expect(d.reasons).toEqual({});
    expect(d.unsure).toEqual(["r1"]);
  });
});
