import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CollectionDef } from "../../src/collections/defs.ts";
import type { EventFacts, VenueFacts } from "../../src/collections/rules.ts";
import type { StaffRole } from "../../src/contract/admin.ts";
import { defOf } from "./harness.ts";

/**
 * The two collections screens, rendered with made-up data and no database: what a curator sees,
 * what they are refused, and who gets a 404. The flows themselves (clicking through) are in
 * e2e/collections-publish.spec.ts.
 */
const NOW = Date.now();
const day = (n: number) => new Date(NOW - n * 86_400_000).toISOString();
const CITY = "11111111-1111-4111-8111-111111111111";
const COLLECTION = "99999999-9999-4999-8999-999999999999";

const state = {
  roles: ["curator"] as StaffRole[],
  defs: [] as CollectionDef[],
  rows: [] as unknown[],
  venues: [] as VenueFacts[],
  candidates: [] as VenueFacts[],
  published: false,
  events: [] as EventFacts[],
  eventCandidates: [] as EventFacts[],
};

class NotFound extends Error {}

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new NotFound("404");
  },
  useRouter: () => ({ push: () => undefined, refresh: () => undefined }),
}));
vi.mock("next/link", () => ({ default: (p: { href: string; children?: unknown }) => <a href={p.href}>{p.children as never}</a> }));
vi.mock("@/src/server/session.ts", () => ({
  requireStaff: async () => ({ userId: "u1", firstName: "Rehema", roles: state.roles, accessToken: "t", aal: "aal1" }),
}));
vi.mock("@/src/collections/actions.ts", () => ({ runCollectionForm: async () => ({ ok: true, result: null }) }));
vi.mock("@/src/collections/data.ts", () => ({
  loadedDefs: async () => ({ defs: state.defs, unreadable: [] }),
  fileDefs: async () => ({ ok: true, defs: state.defs }),
  collectionRows: async () => state.rows,
  collectionById: async (_s: unknown, id: string) => (state.rows as { id: string }[]).find((r) => r.id === id) ?? null,
  memberIds: (items: unknown) => (Array.isArray(items) ? items.map((i: { place_id: string }) => i.place_id) : []),
  venuesByIds: async (_s: unknown, ids: string[]) => state.venues.filter((v) => ids.includes(v.id)),
  searchVenues: async () => state.candidates,
  eventMemberIds: (items: unknown) => (Array.isArray(items) ? items.flatMap((i: { event_id?: string }) => (i.event_id ? [i.event_id] : [])) : []),
  eventsByIds: async (_s: unknown, ids: string[]) => state.events.filter((e) => ids.includes(e.id)),
  searchEvents: async () => state.eventCandidates,
}));

const event = (n: number, over: Partial<EventFacts> = {}): EventFacts => ({
  id: `00000000-0000-4000-9000-${String(n).padStart(12, "0")}`,
  title: `Fixture Night ${n}`,
  venue_text: "Fixture Hall",
  starts_at: day(-2),
  ends_at: null,
  status: "scheduled",
  listing_status: "live",
  city_id: CITY,
  ...over,
});

function setupEvents(members: number, published = false) {
  const def = defOf("live-music-week");
  setup(0, published);
  state.events = Array.from({ length: members }, (_, i) => event(i + 1));
  state.rows = [{ ...(state.rows[0] as object), slug: def.slug, title: def.title, items: state.events.map((e) => ({ event_id: e.id })) }];
}

const venue = (n: number, over: Partial<VenueFacts> = {}): VenueFacts => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  name: `Fixture Venue ${n}`,
  locality: "Westlands",
  listing_status: "live",
  status: "open",
  last_verified: day(1),
  city_id: CITY,
  category: "food",
  subcategory: null,
  booking_method: "whatsapp",
  age_limit: null,
  ...over,
});

function setup(members: number, published = false) {
  const def = defOf("new-this-month");
  state.defs = [def, defOf("live-music-week")];
  state.venues = Array.from({ length: members }, (_, i) => venue(i + 1));
  state.published = published;
  state.rows = [
    {
      id: COLLECTION,
      slug: "new-this-month",
      title: def.title,
      occasion: def.occasion,
      city_id: CITY,
      published,
      published_at: published ? day(0) : null,
      updated_at: day(0),
      items: state.venues.map((v) => ({ place_id: v.id })),
    },
  ];
}

async function render(load: () => Promise<{ default: (p: never) => Promise<React.ReactElement> }>, props: unknown): Promise<string> {
  const mod = await load();
  return renderToStaticMarkup(await mod.default(props as never));
}

const list = () => render(() => import("../../app/(console)/collections/page.tsx") as never, {});
const detail = (q = "", extra: Record<string, string> = {}) =>
  render(() => import("../../app/(console)/collections/[id]/page.tsx") as never, {
    params: Promise.resolve({ id: COLLECTION }),
    searchParams: Promise.resolve(q ? { q, ...extra } : extra),
  });

beforeEach(() => {
  state.roles = ["curator"];
  state.candidates = [];
  state.events = [];
  state.eventCandidates = [];
  setup(0);
});

describe("collections list", () => {
  it("shows the rules' collections with their state, and an events collection can be started too", async () => {
    setup(3);
    const html = await list();
    expect(html).toContain('data-slug="new-this-month"');
    expect(html).toContain("Not published");
    // live-music-week holds events and has no row yet: it gets the same Start button.
    expect(html).toContain("Not started");
    expect(html).toContain(">Start<");
    expect(html).not.toContain('data-testid="demo-note"');
    expect(html.match(/data-testid="collection-row"/g)).toHaveLength(2);
    // The curator may not load the rules: that button is the founder's.
    expect(html).not.toContain('data-testid="load-rules"');
  });

  it("offers the founder the rules button, and a curator who finds no rules a plain message", async () => {
    state.roles = ["founder"];
    expect(await list()).toContain('data-testid="load-rules"');
    state.roles = ["curator"];
    state.defs = [];
    expect(await list()).toContain("No collection rules are loaded yet");
  });

  it("an unstarted places collection gets a Start button", async () => {
    state.rows = [];
    const html = await list();
    expect(html).toContain("Not started");
    expect(html).toContain(">Start<");
  });

  it.each([["ops"], ["moderator"]] as const)("%s gets a 404", async (role) => {
    state.roles = [role];
    await expect(list()).rejects.toBeInstanceOf(NotFound);
    await expect(detail()).rejects.toBeInstanceOf(NotFound);
  });
});

describe("an events collection", () => {
  it("counts events, keeps Publish off below the minimum and offers upcoming events with every by-hand rule", async () => {
    setupEvents(2);
    state.eventCandidates = [event(10, { title: "Fixture Jazz" }), event(11, { title: "Old Show", starts_at: day(5) })];
    const html = await detail();
    expect(html).toContain("2 of 6–15 events");
    expect(html).toContain("2 of at least 6 events");
    expect(html).toMatch(/<button type="submit" class="primary" disabled="">Publish<\/button>/);
    expect(html).toMatch(/data-event="[^"]*0010" data-eligible="1"/);
    expect(html).toContain("Not yet: it is over.");
    const def = defOf("live-music-week");
    expect(html.match(/name="confirmed" value="[a-z]+:\d+"/g)).toHaveLength(def.must.length + def.never.length);
  });

  it("at the minimum Publish is on; an event that has passed switches it off and is named", async () => {
    setupEvents(6);
    expect(await detail()).toMatch(/<button type="submit" class="primary">Publish<\/button>/);
    state.events[1] = event(2, { starts_at: day(3) });
    const html = await detail();
    expect(html).toMatch(/<button type="submit" class="primary" disabled="">Publish<\/button>/);
    expect(html).toContain("Fixture Night 2: it is over");
  });

  it("warns before and says after a removal that takes it offline", async () => {
    setupEvents(6, true);
    expect(await detail()).toContain("Removing an event takes this collection offline: it needs 6 events.");
    setupEvents(5);
    expect(await detail("", { offline: "1" })).toContain("This collection is now offline: it needs 6 events.");
  });

  it("says when demo collections are live", async () => {
    setup(0);
    state.rows = [{ ...(state.rows[0] as object), id: "demo", slug: "demo-after-work", title: "After-work drinks near the office (demo)", published: true }];
    const html = await list();
    expect(html).toContain('data-testid="demo-note"');
    expect(html).toContain("After-work drinks near the office (demo)");
  });
});

describe("collection screen", () => {
  it("below the minimum: says how many of how many and keeps Publish switched off", async () => {
    setup(4);
    const html = await detail();
    expect(html).toContain("4 of 5–12 venues");
    expect(html).toContain("4 of at least 5 venues");
    expect(html).toMatch(/data-testid="publish"[^>]*>.*<button type="submit" class="primary" disabled="">Publish<\/button>/s);
    expect(html).toContain("Draft: not shown to anyone yet");
  });

  it("at the minimum: Publish is on; a stale member switches it off and is named", async () => {
    setup(5);
    expect(await detail()).toMatch(/<button type="submit" class="primary">Publish<\/button>/);
    state.venues[2] = venue(3, { last_verified: day(40) });
    const html = await detail();
    expect(html).toMatch(/<button type="submit" class="primary" disabled="">Publish<\/button>/);
    expect(html).toContain("Fixture Venue 3: its last check was 40 days ago");
  });

  it("a published collection offers Unpublish with a reason, not Publish", async () => {
    setup(5, true);
    const html = await detail();
    expect(html).toContain("Live since");
    expect(html).toContain(">Unpublish<");
    expect(html).not.toContain(">Publish<");
    expect(html).toContain('name="reason"');
  });

  it("warns before a removal that would take a live collection offline, and only then", async () => {
    const warning = "Removing a venue takes this collection offline: it needs 5 venues.";
    setup(5, true);
    expect(await detail()).toContain(warning);
    setup(6, true);
    expect(await detail()).not.toContain(warning);
    setup(5);
    expect(await detail()).not.toContain(warning);
  });

  it("says after such a removal that the collection is now offline", async () => {
    const said = "This collection is now offline: it needs 5 venues.";
    setup(4);
    expect(await detail("", { offline: "1" })).toContain(said);
    expect(await detail()).not.toContain(said);
    setup(5, true);
    expect(await detail("", { offline: "1" })).not.toContain(said);
  });

  it("tells the curator why a venue cannot join, and gives a checked one a form with every by-hand rule", async () => {
    setup(1);
    state.candidates = [venue(10, { name: "Unchecked Cafe", last_verified: null }), venue(11, { name: "Stale Cafe", last_verified: day(60) }), venue(12, { name: "Fresh Cafe" })];
    const html = await detail("cafe");
    expect(html).toMatch(/data-place="[^"]*0010" data-eligible="0"/);
    expect(html).toContain("Not yet: no person has checked it yet.");
    expect(html).toContain("Not yet: its last check was 60 days ago, and this collection needs a check within 14 days.");
    expect(html).toMatch(/data-place="[^"]*0012" data-eligible="1"/);
    const boxes = html.match(/name="confirmed" value="[a-z]+:\d+"/g) ?? [];
    expect(boxes).toHaveLength(defOf("new-this-month").must.length + 2); // three musts and two never rules a person confirms
    expect(html).toContain("Never: opening soon without a confirmed date");
  });

  it("a full collection takes no more venues", async () => {
    setup(12);
    const html = await detail();
    expect(html).toContain("The collection is full (12 venues)");
    expect(html).not.toContain('data-testid="candidates"');
  });

  it("a collection whose rules are not loaded cannot be worked on", async () => {
    state.defs = [];
    expect(await detail()).toContain("The rules for this collection are not loaded");
  });

  it("shows the rules with which never rules the console checks and which the curator confirms", async () => {
    setup(0);
    state.defs = [defOf("big-table")];
    state.rows = [{ ...(state.rows[0] as object), slug: "big-table", title: "Tables for 8 or more" }];
    const html = await detail();
    expect(html).toContain("walk-in only");
    expect(html).toContain("the console checks it");
    expect(html).toContain("books by WhatsApp, by phone or through a partner");
    expect(html).not.toContain("booking_method");
  });
});
