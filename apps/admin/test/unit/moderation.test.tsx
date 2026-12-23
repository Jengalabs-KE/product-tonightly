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
  private from = 0;
  private down = false;
  constructor(private table: string) { state.asked.push(table); }
  select() { return this; }
  eq(col: string, v: unknown) { this.keep.push((r) => r[col] === v); return this; }
  in(col: string, v: unknown[]) {
    // "reports.status" is a filter on the joined report.
    this.keep.push((r) => v.includes(col.split(".").reduce<unknown>((x, k) => (x as Row | undefined)?.[k], r)));
    return this;
  }
  or(expr: string) {
    expect(expr).toBe(`category.is.null,category.not.in.(${URGENT.join(",")})`);
    this.keep.push((r) => r.category === null || !URGENT.includes(r.category as string));
    return this;
  }
  order(col: string, o?: { ascending: boolean }) { this.by.push(col); this.down ||= o?.ascending === false; return this; }
  not(col: string, _is: string, v: unknown) { this.keep.push((r) => r[col] !== v); return this; }
  range(from: number, to: number) { this.from = from; this.max = to - from + 1; return this; }
  limit(n: number) { this.max = n; return this; }
  then(ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) {
    const all = (this.table === "reports" ? state.reports : this.table === "plan_guest_word_reports" ? state.copies : []).filter((r) => this.keep.every((f) => f(r)));
    // Postgres ascending order puts nulls last.
    const key = (v: unknown) => (v === null || v === undefined ? "9999" : String(v));
    all.sort((a, b) => this.by.reduce((n, c) => n || key(a[c]).localeCompare(key(b[c])), 0));
    if (this.down) all.reverse();
    return Promise.resolve({ data: all.slice(this.from, this.from + this.max), count: all.length, error: null }).then(ok, bad);
  }
}

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/supabase.ts", () => ({ staffClient: () => ({ from: (t: string) => new Query(t) }) }));
vi.mock("../../src/server/supabase.ts", () => ({ staffClient: () => ({ from: (t: string) => new Query(t) }) }));
vi.mock("@/src/server/session.ts", () => ({ requireStaff: async () => ({ userId: "u1", roles: ["moderator"], accessToken: "t" }) }));
vi.mock("next/link", () => ({ default: () => null }));
const forms = vi.hoisted(() => ({ fixed: [] as unknown[] }));
vi.mock("@/src/components/ActionForm.tsx", () => ({ ActionForm: (p: { action: string; fixed?: unknown; children?: React.ReactNode }) => { forms.fixed.push(p.fixed); return <form data-action={p.action}>{p.children}</form>; } }));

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
    const html = renderToStaticMarkup(await Moderation({}));
    expect(html).toContain(`showing the first ${REPORT_LIMIT} of ${REPORT_LIMIT + 51}`);
    expect(html).toContain("<th>Due</th>");
    expect(html).toContain("safety-new");
  });

  it("sends the version on screen with each decision, to the microsecond", async () => {
    state.reports = [{ ...report("r1", "safety", "2026-12-22T08:00:00Z", null), updated_at: "2026-12-22T08:00:00.123456+00:00" }];
    renderToStaticMarkup(await Moderation({}));
    expect(forms.fixed).toEqual([{ reportId: "r1", seen: "2026-12-22T08:00:00.123456+00:00" }]);
  });

  it("shows a guest's reported words from the report's own copy, as the letters typed", async () => {
    state.reports = [{ ...report("w1", "harm", "2026-12-22T08:00:00Z", null), target_table: "plan_guest_words", target_id: "gone-1" }];
    state.copies = [{ report_id: "w1", text: "<script>alert(1)</script> https://evil.example", written_at: "2026-12-22T07:00:00Z" }];
    const html = renderToStaticMarkup(await Moderation({}));
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt; https://evil.example");
    expect(html).not.toMatch(/<script|<a [^>]*evil/);
    expect(html).toContain("already off the plan");
    expect(state.asked).not.toContain("plan_guest_words");
  });

  it("closing one for a phone number says the words go; any other can be closed that way too", async () => {
    const one = async (reason: string) => {
      state.reports = [{ ...report("w1", "harm", "2026-12-22T08:00:00Z", null), reason, target_table: "plan_guest_words", target_id: "gone-1" }];
      state.copies = [{ report_id: "w1", text: "Call 0700 000 001", written_at: "2026-12-22T07:00:00Z" }];
      return renderToStaticMarkup(await Moderation({}));
    };
    const phone = await one("personal_data");
    expect(phone).toContain("Closing this report takes the words out of our copy for good.");
    expect(await one("hate")).not.toContain("Closing this report takes the words out");
    for (const html of [phone, await one("hate")]) {
      expect(html).toContain('<option value="remove">Close and take the words out: phone number or private details</option>');
      expect(html).toContain("Do not write the number or the details in the reason");
    }
  });

  it("lists closed reports that still hold a guest's words, newest first, a page at a time, each with a way to take them out", async () => {
    const copy = (n: number, status: string, text: string | null): Row => ({
      report_id: `c${n}`, text, written_at: "2026-12-22T07:00:00Z", created_at: `2026-12-22T08:00:${String(n).padStart(2, "0")}Z`,
      reports: { reason: "hate", decision: "warn", status, decided_at: "2026-12-23T08:00:00Z" },
    });
    state.copies = [...Array.from({ length: 30 }, (_, i) => copy(i, "actioned", `kept words ${i}.`)), copy(40, "open", "still open"), copy(41, "actioned", null)];
    const first = renderToStaticMarkup(await Moderation({})).replace(/<!-- -->/g, "");
    expect(first).toContain("Closed reports that still hold a guest&#x27;s words (30)");
    expect(first.match(/data-action="report.removeWords"/g)).toHaveLength(25);
    expect(first).toContain("kept words 29.");
    expect(first).not.toContain("kept words 4.");
    expect(first).not.toContain("still open");
    expect(forms.fixed).toContainEqual({ reportId: "c29" });
    const second = renderToStaticMarkup(await Moderation({ searchParams: Promise.resolve({ closed: "2" }) }));
    expect(second.match(/data-action="report.removeWords"/g)).toHaveLength(5);
    expect(second).toContain("kept words 4.");
    for (const closed of ["x", "-1", "0", "1.5"]) expect(renderToStaticMarkup(await Moderation({ searchParams: Promise.resolve({ closed }) }))).toContain("kept words 29.");
  });

  it("an open or appealed report whose words are gone says so", async () => {
    state.reports = [{ ...report("w1", "harm", "2026-12-22T08:00:00Z", null), target_table: "plan_guest_words", target_id: "gone-1" }];
    state.copies = [{ report_id: "w1", text: null, text_removed_at: "2026-12-23T07:00:00Z", written_at: "2026-12-22T07:00:00Z" }];
    expect(renderToStaticMarkup(await Moderation({}))).toContain("Words taken out");
  });

  it("says nothing about a limit when everything fits", async () => {
    state.reports = backlog(3);
    const html = renderToStaticMarkup(await Moderation({}));
    expect(html.replace(/<!-- -->/g, "")).toContain("Reports (3)");
    expect(html).not.toContain("showing the first");
  });
});
