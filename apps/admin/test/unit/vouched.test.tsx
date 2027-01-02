// pxl6r: the place page says whether its web address was checked, gives the step that marks it, and says why the
// reader's rule hid a place, with the step that shows it again. Made-up rows; the database client is a stand-in.
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { React?: unknown }).React = React;

type Row = Record<string, unknown>;
const state = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, forms: [] as Record<string, unknown>[] }));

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
const STAFF = { userId: "u1", firstName: "Rehema", roles: ["curator"], accessToken: "t" };
vi.mock("@/src/server/session.ts", () => ({ requireStaff: async () => STAFF }));
vi.mock("next/link", () => ({ default: (p: { href: string; children: React.ReactNode }) => <a href={p.href}>{p.children}</a> }));
vi.mock("@/src/components/ActionForm.tsx", () => ({
  ActionForm: (p: Row & { children?: React.ReactNode }) => {
    state.forms.push(p);
    return <form data-action={String(p.action)}>{p.children}<button>{String(p.submit)}</button></form>;
  },
}));

const { default: PlacePage } = await import("../../app/(console)/places/[id]/page.tsx");
const { stillToSort } = await import("../../src/server/data.ts");
const { adminActions } = await import("../../src/contract/admin.ts");

const PLACE = "00000000-0000-4000-8000-0000000000a1";
const SITE = "https://zebra.example/";
const value = (key: string, v = SITE) => ({ id: `v-${key}`, place_id: PLACE, field: "website", value: v, is_current: true, licence_class: "open", fetched_at: "2026-12-20T08:00:00Z", sources: { key, name: "Made-up list" } });
const mark = (o: Row = {}) => ({ place_id: PLACE, url: SITE, checked_by_kind: "person", checked_by: "u1", how: "opened it, same street", checked_at: "2026-12-21T08:00:00Z", ...o });
const page = async () => renderToStaticMarkup(await PlacePage({ params: Promise.resolve({ id: PLACE }) }));
const form = (action: string) => state.forms.find((f) => f.action === action);

beforeEach(() => {
  state.forms = [];
  state.tables = {
    places: [{ id: PLACE, name: "Zebra Terrace", category: "bar", status: "open", listing_status: "live", website: SITE }],
    place_field_values: [value("overture")],
  };
});

describe("the web address on a place", () => {
  it("is marked not checked, with the step that says it is the place's own", async () => {
    const html = await page();
    expect(html).toContain("not checked");
    expect(html).toContain("It is shown nowhere.");
    expect(form("place.websiteCheck")).toMatchObject({ fixed: { placeId: PLACE, url: SITE, own: true } });
  });

  it("says who checked it and how, with the step that stops showing it", async () => {
    state.tables.place_website_checks = [mark()];
    const html = await page();
    expect(html).not.toContain("not checked");
    expect(html).toMatch(/Checked by Rehema, .*opened it, same street\. It is shown\./);
    expect(form("place.websiteCheck")).toMatchObject({ fixed: { own: false } });
  });

  it("a mark on another address counts for nothing", async () => {
    state.tables.place_website_checks = [mark({ url: "https://older.example/" })];
    expect(await page()).toContain("not checked");
  });

  it("an address the venue or staff typed is shown and needs no step", async () => {
    for (const key of ["venue", "staff"]) {
      state.forms = [];
      state.tables.place_field_values = [value(key)];
      expect(await page()).not.toContain("not checked");
      expect(form("place.websiteCheck")).toBeUndefined();
    }
  });

  it("the step takes a place, its address, yes or no and a reason, and nothing else", () => {
    const { input, roles } = adminActions["place.websiteCheck"];
    const ok = { placeId: PLACE, url: SITE, own: true, reason: "opened it" };
    expect(input.safeParse(ok).success).toBe(true);
    expect(input.safeParse({ ...ok, reason: "" }).success).toBe(false);
    expect(input.safeParse({ ...ok, extra: 1 }).success).toBe(false);
    expect(roles).not.toContain("moderator");
  });
});

describe("a place the rule hid", () => {
  const hide = (o: Row = {}) => ({ place_id: PLACE, rule: "home_name", word: "court", state: "hidden", ...o });

  it("says why, and offers to show it again", async () => {
    state.tables.places![0]!.category = "other";
    state.tables.place_rule_hides = [hide()];
    const html = await page();
    expect(html).toContain("its name says homes or an estate (“court”)");
    expect(form("placeKind.set")).toMatchObject({ fixed: { placeId: PLACE } });
  });

  it("says nothing once it is shown again", async () => {
    state.tables.place_rule_hides = [hide({ state: "shown" })];
    expect(await page()).not.toContain("no place to go out to");
    expect(form("placeKind.set")).toBeUndefined();
  });

  it("can be given a kind though it does not wait in the categories list", async () => {
    expect(await stillToSort(STAFF as never, PLACE)).toBe(false);
    state.tables.place_rule_hides = [hide()];
    expect(await stillToSort(STAFF as never, PLACE)).toBe(true);
  });
});
