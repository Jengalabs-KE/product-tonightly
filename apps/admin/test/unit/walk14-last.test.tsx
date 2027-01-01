/**
 * The seven small findings of the last check of pxwalk15: the takedown ticks, two wordings and the code
 * words. Made-up rows; the data layer is a stand-in. The search findings are held in test/db/search.test.ts.
 */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { React?: unknown }).React = React;

type Row = Record<string, unknown>;
const h = vi.hoisted(() => ({
  data: {} as Record<string, unknown>,
  /** When set, the component is called by hand: each state starts as listed here and what is set is kept. */
  hand: null as null | { starts: unknown[]; at: number; set: unknown[][] },
}));

vi.mock("react", async (original) => {
  const real = await original<typeof React>();
  return {
    ...real,
    useState: (init: unknown) => {
      if (!h.hand) return real.useState(init);
      const i = h.hand.at++;
      const kept = (h.hand.set[i] = [] as unknown[]);
      return [i in h.hand.starts ? h.hand.starts[i] : init, (v: unknown) => kept.push(v)];
    },
    useTransition: () => (h.hand ? [false, () => {}] : real.useTransition()),
  };
});
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, refresh() {} }), notFound: () => { throw new Error("NOT_FOUND"); } }));
vi.mock("next/link", () => ({ default: (p: { href: string; children?: React.ReactNode }) => <a href={p.href}>{p.children}</a> }));
vi.mock("@/src/server/actions.ts", () => ({ runAdminAction: vi.fn() }));
vi.mock("@/src/server/session.ts", () => ({ requireStaff: async () => ({ userId: "me", firstName: "Wairimu", roles: ["founder"], accessToken: "t" }) }));
vi.mock("@/src/components/ActionForm.tsx", () => ({ ActionForm: (p: { children?: React.ReactNode }) => <form>{p.children}</form> }));
vi.mock("@/src/server/data.ts", () => ({
  eventDetail: async () => h.data.event,
  sourcesOverview: async () => h.data.sources,
  staffNames: async () => ({}),
}));

const { TargetPicker } = await import("../../app/(console)/takedowns/[id]/TargetPicker.tsx");
const EventPage = (await import("../../app/(console)/events/[id]/page.tsx")).default;
const Sources = (await import("../../app/(console)/sources/page.tsx")).default;
const ConsoleError = (await import("../../app/(console)/error.tsx")).default;
const { QueueBench } = await import("../../src/components/QueueBench.tsx");
const { POST_STATUS } = await import("../../src/lib/words.ts");

const ID = "11111111-1111-4111-8111-111111111111";
const TWO = "22222222-2222-4222-8222-222222222222";
const record = (id: string) => ({ table: "places" as const, id, label: `Made-up Grill ${id.slice(0, 1)}` });

/** What a person reads: the page without its tags and their attributes. */
const read = (html: string) => html.replace(/<[^>]*>/g, "\n").replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
/** Words joined by an underscore or a colon, as the database keeps them. Links and times are left aside. */
const codes = (html: string) => read(html).replace(/https?:\/\/\S+/g, "").match(/[A-Za-z]+[_:][A-Za-z]+[\w:]*/g) ?? [];

beforeEach(() => {
  h.data = {};
  h.hand = null;
});

describe("the listings a takedown covers", () => {
  function find(node: React.ReactNode, type: string): React.ReactElement<Row>[] {
    if (Array.isArray(node)) return node.flatMap((n) => find(n, type));
    if (!React.isValidElement<Row>(node)) return [];
    return [...(node.type === type ? [node] : []), ...find(node.props.children as React.ReactNode, type)];
  }

  it("drops the last save's words when a tick changes", () => {
    h.hand = { starts: [[record(ID)], { ok: true, text: "Listings saved." }], at: 0, set: [] };
    const tree = TargetPicker({ requestId: ID, links: [], current: [record(ID)], found: [record(TWO)], closed: false });
    const boxes = find(tree, "input");
    expect(boxes).toHaveLength(2);
    (boxes[1]!.props.onChange as () => void)();
    expect(h.hand.set[1]).toEqual([null]);
  });

  it("shows both records of one listing ticked after a save of one of them, before a reload", () => {
    h.hand = { starts: [[record(ID)]], at: 0, set: [] };
    const tree = TargetPicker({ requestId: ID, links: [], current: [record(ID), record(TWO)], found: [], merges: [[ID, TWO]], closed: false });
    expect(find(tree, "input").map((b) => b.props.checked)).toEqual([true, true]);
  });
});

describe("two wordings", () => {
  it("calls a Take that staff hid hidden, and claims no check", () => {
    expect(POST_STATUS.hidden_pending).toBe("hidden");
  });

  it("does not say nothing was changed when the answer to a save may be lost", () => {
    const html = read(renderToStaticMarkup(<ConsoleError error={new Error("fetch failed")} reset={() => {}} />));
    expect(html).toContain("The page could not load. Reload it to see what was saved.");
    expect(html).not.toContain("Nothing was changed");
  });
});

describe("code words on three pages", () => {
  it("names an event's facts in words", async () => {
    h.data.event = {
      event: {
        id: ID, title: "Made-up night", listing_status: "live", status: "scheduled", label: "found", category: "live_music",
        starts_at: "2027-03-05T16:00:00Z", ends_at: null, venue_text: "Made-up yard", organiser_name: "Made-up crew",
        ticket_url: "https://tickets.example/x", age_limit: 18, dress_code: null, performers: ["Made-up band", "Made-up DJ"],
        description: "A made-up night.", series_id: TWO, last_checked: "2027-03-01T10:00:00Z", price_from_minor: 100_000, currency: "KES",
      },
      place: null, sightings: [], history: [], tag: false, series: [{ id: TWO, title: "Made-up Fridays" }],
    };
    const html = renderToStaticMarkup(await EventPage({ params: Promise.resolve({ id: ID }) }));
    expect(codes(html)).toEqual([]);
    for (const words of ["ticket link", "organiser", "age limit", "dress code", "last checked", "live music", "Made-up Fridays", "Made-up band, Made-up DJ"]) expect(read(html)).toContain(words);
    expect(read(html)).not.toContain(TWO.slice(0, 8));
  });

  it("names a queue item's score parts, facts and source in words", () => {
    const item = {
      id: ID, kind: "venue_change", state: "open", decision: null, decided_at: null,
      fields: { type: "closure_temporary", opens_on: "2027-04-01", effective_date: "2027-03-01" },
      evidence: { text: "shut until April", fields: { effective_date: "until April" }, notes: [] },
      reason_codes: [], urgent: false, due_by: "2027-03-02T09:00:00Z", starts_at: null, confidence: 0.8,
      confidence_parts: { source_reliability: 0.7, field_completeness: 0.9, cross_source_agreement: 0, link_check: 1, venue_known: 1 },
      match_id: null, match_score: null, match: null, assigned_to: null, fetched_at: null, stats: null,
      source: { name: "Made-up page", type: "social_account", url: null, risk_tier: 3, reliability: 0.7, human_only: true, stopped: false },
    };
    const html = renderToStaticMarkup(<QueueBench item={item} nextId={null} prevId={null} position={1} total={1} myId="me" />);
    expect(codes(html)).toEqual([]);
    for (const words of ["venue change", "social account", "risk: high", "a person checks everything from it", "Closed for now",
      "takes effect", "the source's reliability 0.7", "agreement between sources 0"]) expect(read(html)).toContain(words);
  });

  it("names the sources, their kinds, licences and markets in words", async () => {
    const source = (over: Row) => ({
      id: ID, key: "google_maps_web", name: "Made-up maps", type: "site", licence_class: "public_page", url_or_handle: "tilly_finder",
      risk_tier: 2, reliability: 0.5, paused: true, human_only: false, opted_out: false, stats: null, market_switches: {}, ...over,
    });
    h.data.sources = {
      sources: [
        source({}),
        source({ id: TWO, key: "own.made_up", name: "Made-up own list", type: "own", licence_class: "own_collected", url_or_handle: "services/own/list.toml", market_switches: { "country:KE": true, "city:nairobi": true } }),
      ],
      switches: [], cities: [{ slug: "nairobi", name: "Nairobi", country: "KE" }],
      optouts: [{ id: "o1", pattern: "example.com", scope: "url", since: "2027-03-01T10:00:00Z" }],
      own: {
        sources: [{ source_id: TWO, platform: "google_maps", kinds: ["places", "reviews"], credit_label: "Made-up credit", onboarded: true }],
        decisions: [{ id: "d1", source_id: TWO, action: "market", decided_at: "2027-03-01T10:00:00Z", reason: "Made-up reason" }],
        blocks: [{ id: "b1", scope: "item", platform: "google_maps", item_kind: "place", place_id: ID, created_at: "2027-03-01T10:00:00Z" }],
      },
    };
    const html = renderToStaticMarkup(await Sources());
    expect(codes(html)).toEqual([]);
    const words = read(html);
    for (const w of ["website", "public page", "collected by the founder", "Everywhere", "Kenya", "Nairobi", "Google Maps", "places, reviews", "one item", "one link"]) expect(words).toContain(w);
    expect(words).not.toContain("tilly_finder");
    expect(words).not.toContain("google_maps");
  });
});
