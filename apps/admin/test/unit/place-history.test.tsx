// pwfix-history (walk finding M3): the History table on a place says who hid or removed it, and why.
// Made-up rows; the database client is a stand-in.
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { React?: unknown }).React = React;

type Row = Record<string, unknown>;
const state = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]> }));

class Query {
  private keep: ((r: Row) => boolean)[] = [];
  constructor(private table: string) {}
  select() { return this; }
  eq(col: string, v: unknown) { this.keep.push((r) => r[col] === v); return this; }
  in() { return this; } or() { return this; } order() { return this; } limit() { return this; }
  private rows() { return (state.tables[this.table] ?? []).filter((r) => this.keep.every((f) => f(r))); }
  maybeSingle() { return Promise.resolve({ data: this.rows()[0] ?? null, error: null }); }
  then(ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) { return Promise.resolve({ data: this.rows(), error: null }).then(ok, bad); }
}

vi.mock("server-only", () => ({}));
const client = () => ({ from: (t: string) => new Query(t), rpc: () => Promise.resolve({ data: [], error: null }) });
vi.mock("@/src/server/supabase.ts", () => ({ staffClient: client }));
vi.mock("../../src/server/supabase.ts", () => ({ staffClient: client }));
vi.mock("@/src/server/session.ts", () => ({ requireStaff: async () => ({ userId: "u1", firstName: "Rehema", roles: ["curator"], accessToken: "t" }) }));
vi.mock("next/link", () => ({ default: (p: { href: string; children: React.ReactNode }) => <a href={p.href}>{p.children}</a> }));
vi.mock("@/src/components/ActionForm.tsx", () => ({ ActionForm: () => null }));

const { default: PlacePage } = await import("../../app/(console)/places/[id]/page.tsx");

const PLACE = "00000000-0000-4000-8000-0000000000a1";
const line = (seq: number, what: string, via: string, reason: string | null, actor: string | null = "u1") => ({
  seq, place_id: PLACE, at: `2026-12-2${seq}T08:00:00Z`, actor, what, via, reason,
});
const page = async () => renderToStaticMarkup(await PlacePage({ params: Promise.resolve({ id: PLACE }) }));

beforeEach(() => {
  state.tables = {
    places: [{ id: PLACE, name: "Zebra Terrace", category: "bar", status: "open", listing_status: "removed" }],
    admin_place_trail: [],
  };
});

describe("the history of a place", () => {
  it("shows each hide and removal with the person and the reason, newest first", async () => {
    state.tables.admin_place_trail = [line(2, "removed", "status", "Not a real venue"), line(1, "hidden", "takedown", "Owner asked")];
    const html = await page();
    expect(html).not.toContain("No changes yet.");
    expect(html).toMatch(/Removed: Not a real venue<\/td><td>Rehema/);
    expect(html).toMatch(/Hidden \(takedown request\): Owner asked<\/td><td>Rehema/);
    expect(html.indexOf("Not a real venue")).toBeLessThan(html.indexOf("Owner asked"));
  });

  it("says so when no reason was given, names an automatic merge, and sorts in with other changes", async () => {
    state.tables.admin_place_trail = [line(1, "hidden", "merge", null, null), line(3, "live", "status", "Open again")];
    state.tables.places_history = [{ history_id: 1, row_id: PLACE, op: "update", valid_to: "2026-12-22T08:00:00Z", changed_by: "u1" }];
    const html = await page();
    expect(html).toMatch(/Hidden \(merged into another place\): no reason given<\/td><td>system/);
    const at = ["Open again", ">Updated<", "merged into another"].map((s) => html.indexOf(s));
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(at[0]).toBeGreaterThan(0);
  });

  it("still says there is nothing when there is nothing", async () => {
    expect(await page()).toContain("No changes yet.");
  });
});
