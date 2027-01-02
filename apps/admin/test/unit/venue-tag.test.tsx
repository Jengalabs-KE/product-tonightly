// pxdrill: an event whose venue was taken down stays listed, with the venue's name ("Keep it on events"). Staff see
// the tag, and which place it was. Made-up rows; the database client is a stand-in.
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Staff } from "../../src/server/session.ts";

(globalThis as { React?: unknown }).React = React;

type Row = Record<string, unknown>;
const state = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]> }));

/** Applies equality and "in" filters, also on the joined tag; every other filter is left out. */
class Query {
  private keep: ((r: Row) => boolean)[] = [];
  private cols = "";
  constructor(private table: string) {}
  select(cols = "") { this.cols = cols; return this; }
  private at(r: Row, col: string) { return col.split(".").reduce<unknown>((v, k) => (v as Row | null)?.[k], r); }
  eq(col: string, v: unknown) { this.keep.push((r) => this.at(r, col) === v); return this; }
  in(col: string, v: unknown[]) { this.keep.push((r) => v.includes(this.at(r, col))); return this; }
  is() { return this; } gte() { return this; } lt() { return this; } ilike() { return this; } or() { return this; } order() { return this; } limit() { return this; }
  private rows() {
    return (state.tables[this.table] ?? []).filter((r) => this.keep.every((f) => f(r)) && (!this.cols.includes("event_venue_tags!inner") || r.event_venue_tags))
      .map((r) => (this.cols.includes("event_venue_tags") ? r : { ...r, event_venue_tags: undefined }));
  }
  maybeSingle() { return Promise.resolve({ data: this.rows()[0] ?? null, error: null }); }
  then(ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) { return Promise.resolve({ data: this.rows(), error: null }).then(ok, bad); }
}

vi.mock("server-only", () => ({}));
const client = () => ({ from: (t: string) => new Query(t), rpc: () => Promise.resolve({ data: [], error: null }) });
vi.mock("@/src/server/supabase.ts", () => ({ staffClient: client }));
vi.mock("../../src/server/supabase.ts", () => ({ staffClient: client }));
vi.mock("@/src/server/session.ts", () => ({ requireStaff: async () => ({ userId: "u1", roles: ["curator"], accessToken: "t" }) }));
vi.mock("next/link", () => ({ default: (p: { href: string; children: React.ReactNode }) => <a href={p.href}>{p.children}</a> }));
vi.mock("@/src/components/ActionForm.tsx", () => ({ ActionForm: () => null }));

const { default: EventPage } = await import("../../app/(console)/events/[id]/page.tsx");
const { default: EventsPage } = await import("../../app/(console)/events/page.tsx");
const { takedownDetail } = await import("../../src/server/data.ts");

const PLACE = "00000000-0000-4000-8000-0000000000a1";
const TAGGED = "00000000-0000-4000-8000-0000000000e1";
const PLAIN = "00000000-0000-4000-8000-0000000000e2";
const event = (id: string, title: string, over: Row = {}): Row => ({
  id, title, listing_status: "live", status: "scheduled", label: "confirmed", starts_at: "2027-03-05T16:00:00Z", place_id: null, venue_text: "Somewhere else", ...over,
});

beforeEach(() => {
  state.tables = {
    places: [{ id: PLACE, name: "Zebra Terrace", listing_status: "removed" }],
    event_venue_tags: [{ event_id: TAGGED, place_id: PLACE, created_at: "2026-12-23T08:00:00Z" }],
    events: [event(TAGGED, "Jazz evening", { venue_text: "Zebra Terrace", event_venue_tags: { place_id: PLACE } }), event(PLAIN, "Book club")],
    takedown_requests: [{ id: "t1", targets: [{ table: "places", id: PLACE }], state: "hidden" }],
  };
});

describe("the tag on an event at a venue that was taken down", () => {
  it("is on the event page, with the reason and a link to the place", async () => {
    const html = renderToStaticMarkup(await EventPage({ params: Promise.resolve({ id: TAGGED }) }));
    expect(html).toContain("venue taken down");
    expect(html).toContain('data-testid="venue-tag"');
    expect(html).toContain(`href="/places/${PLACE}"`);
  });

  it("is not on any other event", async () => {
    const html = renderToStaticMarkup(await EventPage({ params: Promise.resolve({ id: PLAIN }) }));
    expect(html).toContain("Book club");
    expect(html).not.toContain("venue taken down");
  });

  it("says what last checked means, and what moves it (pxread1)", async () => {
    const html = renderToStaticMarkup(await EventPage({ params: Promise.resolve({ id: PLAIN }) }));
    expect(html).toContain("Last checked is the time when the facts shown here were read.");
    expect(html).toContain("Approving a find, merging one from the queue or saving a correction on this page does not set it to now.");
  });

  it("says which typed facts keep the older time, and which time sold out is shown with (pxread1)", async () => {
    const html = renderToStaticMarkup(await EventPage({ params: Promise.resolve({ id: PLAIN }) }));
    expect(html).toContain("A price, start or end that staff typed keeps that older time until a page says the same.");
    expect(html).toContain("A changed label or status does not hold it back.");
    expect(html).toContain("A changed title holds it back only when it is really different: words just added or just left out do not.");
    expect(html).toContain("Sold out: shown with the same Last checked time.");
  });

  it("is on the list, and the list can show only those", async () => {
    const count = (h: string) => h.split('<span class="badge warn">venue taken down</span>').length - 1;
    const all = renderToStaticMarkup(await EventsPage({ searchParams: Promise.resolve({}) }));
    expect(all).toContain("Book club");
    expect(count(all)).toBe(1);
    const only = renderToStaticMarkup(await EventsPage({ searchParams: Promise.resolve({ venue: "1" }) }));
    expect(only).toContain("Jazz evening");
    expect(only).not.toContain("Book club");
  });

  it("keeps the event on the takedown request once the venue is hidden", async () => {
    const d = await takedownDetail({ accessToken: "t" } as Staff, "t1");
    expect(d?.atVenue.map((e) => e.id)).toEqual([TAGGED]);
  });

  it("lists an event once when it is linked to the venue and tagged", async () => {
    state.tables.events![0]!.place_id = PLACE;
    const d = await takedownDetail({ accessToken: "t" } as Staff, "t1");
    expect(d?.atVenue.map((e) => e.id)).toEqual([TAGGED]);
  });

  it("says the name stays", async () => {
    const html = renderToStaticMarkup(await EventPage({ params: Promise.resolve({ id: TAGGED }) }));
    expect(html).toContain("stays listed with the venue&#x27;s name");
  });
});
