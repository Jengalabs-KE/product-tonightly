// pf22-fix1: the moderation list puts harm, legal and safety reports first and says when it is cut off.
// Made-up reports; the database client is a stand-in that applies the same filters, order and limit.
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Staff } from "../../src/server/session.ts";

// The pages render with React in scope here (see trending.test.tsx).
(globalThis as { React?: unknown }).React = React;

type Row = Record<string, unknown>;
const state = vi.hoisted(() => ({ reports: [] as Record<string, unknown>[], copies: [] as Record<string, unknown>[], asked: [] as string[] }));

const URGENT = ["harm", "legal", "safety"];
class Query {
  private keep: ((r: Row) => boolean)[] = [];
  private by: string[] = [];
  private max = Infinity;
  constructor(private table: string) { state.asked.push(table); }
  select() { return this; }
  eq(col: string, v: unknown) { this.keep.push((r) => r[col] === v); return this; }
  in(col: string, v: unknown[]) { this.keep.push((r) => v.includes(r[col])); return this; }
  or(expr: string) {
    expect(expr).toBe(`category.is.null,category.not.in.(${URGENT.join(",")})`);
    this.keep.push((r) => r.category === null || !URGENT.includes(r.category as string));
    return this;
  }
  order(col: string) { this.by.push(col); return this; }
  limit(n: number) { this.max = n; return this; }
  then(ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) {
    const all = (this.table === "reports" ? state.reports : this.table === "plan_guest_word_reports" ? state.copies : []).filter((r) => this.keep.every((f) => f(r)));
    // Postgres ascending order puts nulls last.
    const key = (v: unknown) => (v === null || v === undefined ? "9999" : String(v));
    all.sort((a, b) => this.by.reduce((n, c) => n || key(a[c]).localeCompare(key(b[c])), 0));
    return Promise.resolve({ data: all.slice(0, this.max), count: all.length, error: null }).then(ok, bad);
  }
}

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/supabase.ts", () => ({ staffClient: () => ({ from: (t: string) => new Query(t) }) }));
vi.mock("../../src/server/supabase.ts", () => ({ staffClient: () => ({ from: (t: string) => new Query(t) }) }));
vi.mock("@/src/server/session.ts", () => ({ requireStaff: async () => ({ userId: "u1", roles: ["moderator"], accessToken: "t" }) }));
vi.mock("next/link", () => ({ default: () => null }));
const forms = vi.hoisted(() => ({ fixed: [] as unknown[] }));
vi.mock("@/src/components/ActionForm.tsx", () => ({ ActionForm: (p: { fixed?: unknown }) => { forms.fixed.push(p.fixed); return null; } }));

const { REPORT_LIMIT, reportList } = await import("../../src/server/data.ts");
const { default: Moderation } = await import("../../app/(console)/moderation/page.tsx");

const report = (id: string, category: string | null, createdAt: string, dueBy: string | null, firstLookBy: string | null = null): Row => ({
  id, category, created_at: createdAt, due_by: dueBy, first_look_by: firstLookBy, status: "open", appeal_state: "none",
  target_table: "places", target_id: "p1", reason: id, note: null, target_field: null,
});
/** `n` ordinary reports that were all filed, and due, before anything urgent. */
const backlog = (n: number) => Array.from({ length: n }, (_, i) => report(`old-${String(i).padStart(3, "0")}`, i % 2 ? "other" : null, "2026-12-01T08:00:00Z", "2026-12-03T08:00:00Z"));
const staff = { accessToken: "t" } as Staff;

beforeEach(() => { state.reports = []; state.copies = []; state.asked = []; forms.fixed = []; });

describe("the moderation list", () => {
  it("shows a new safety report first, behind a backlog longer than the list", async () => {
    state.reports = [
      ...backlog(REPORT_LIMIT + 49),
      report("safety-new", "safety", "2026-12-22T08:00:00Z", "2026-12-23T08:00:00Z"),
      report("harm-new", "harm", "2026-12-22T09:00:00Z", "2026-12-23T09:00:00Z", "2026-12-22T10:00:00Z"),
    ];
    const { open, openTotal } = await reportList(staff);
    expect(open).toHaveLength(REPORT_LIMIT);
    expect(openTotal).toBe(REPORT_LIMIT + 51);
    expect(open.slice(0, 2).map((r) => r.id)).toEqual(["harm-new", "safety-new"]);
    const html = renderToStaticMarkup(await Moderation());
    expect(html).toContain(`showing the first ${REPORT_LIMIT} of ${REPORT_LIMIT + 51}`);
    expect(html).toContain("<th>Due</th>");
    expect(html).toContain("safety-new");
  });

  it("sends the version on screen with each decision, to the microsecond", async () => {
    state.reports = [{ ...report("r1", "safety", "2026-12-22T08:00:00Z", null), updated_at: "2026-12-22T08:00:00.123456+00:00" }];
    renderToStaticMarkup(await Moderation());
    expect(forms.fixed).toEqual([{ reportId: "r1", seen: "2026-12-22T08:00:00.123456+00:00" }]);
  });

  it("shows a guest's reported words from the report's own copy, as the letters typed", async () => {
    state.reports = [{ ...report("w1", "harm", "2026-12-22T08:00:00Z", null), target_table: "plan_guest_words", target_id: "gone-1" }];
    state.copies = [{ report_id: "w1", text: "<script>alert(1)</script> https://evil.example", written_at: "2026-12-22T07:00:00Z" }];
    const html = renderToStaticMarkup(await Moderation());
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt; https://evil.example");
    expect(html).not.toMatch(/<script|<a [^>]*evil/);
    expect(html).toContain("already off the plan");
    expect(state.asked).not.toContain("plan_guest_words");
  });

  it("says nothing about a limit when everything fits", async () => {
    state.reports = backlog(3);
    const html = renderToStaticMarkup(await Moderation());
    expect(html.replace(/<!-- -->/g, "")).toContain("Reports (3)");
    expect(html).not.toContain("showing the first");
  });
});
