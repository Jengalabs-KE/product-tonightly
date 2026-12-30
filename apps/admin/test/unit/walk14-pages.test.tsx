/**
 * pwalk14: what the console's pages now say and offer (N1, N2, N4 to N11, N17, N19 to N23, N28, N30, N31,
 * N33, N34, N36, N37). Made-up rows; the data layer is a stand-in.
 */
import * as React from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { React?: unknown }).React = React;

type Row = Record<string, unknown>;
const h = vi.hoisted(() => ({
  data: {} as Record<string, unknown>,
  roles: ["founder"] as string[],
  sent: null as null | Record<string, unknown>,
  forms: [] as Record<string, unknown>[],
}));

vi.mock("react", async (original) => {
  const real = await original<typeof React>();
  return {
    ...real,
    // The sign-in form after a code was asked for: its one state is what the send answered.
    useActionState: (fn: unknown, init: unknown) => (h.sent && (init as Row).step === "email" ? [h.sent, () => {}, false] : real.useActionState(fn as never, init as never)),
  };
});
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push() {}, refresh() {} }),
  usePathname: () => "/queue",
  useSearchParams: () => new URLSearchParams(),
  notFound: () => { throw new Error("NOT_FOUND"); },
  redirect: () => { throw new Error("REDIRECT"); },
}));
vi.mock("next/link", () => ({ default: (p: Row & { children?: React.ReactNode }) => <a href={String(p.href)} aria-current={p["aria-current"] as "page"}>{p.children}</a> }));
vi.mock("@/src/server/actions.ts", () => ({ runAdminAction: vi.fn(), signOut: vi.fn(), signInStep: vi.fn() }));
vi.mock("@/src/server/session.ts", () => ({
  requireStaff: async () => ({ userId: "me", firstName: "Wairimu", roles: h.roles, accessToken: "t" }),
  currentSession: async () => ({ kind: "needs_mfa" }),
}));
vi.mock("@/app/sign-in/two-factor/TwoFactorForm.tsx", () => ({ TwoFactorForm: () => null }));
vi.mock("@/src/components/ActionForm.tsx", () => ({
  ActionForm: (p: Row & { children?: React.ReactNode }) => {
    h.forms.push(p);
    return (
      <form data-action={String(p.action)}>
        {p.children}
        <button>{String(p.submit)}</button>
      </form>
    );
  },
}));
vi.mock("@/src/server/data.ts", () => {
  const read = (key: string, none: unknown = null) => async () => h.data[key] ?? none;
  return {
    placeSearch: read("placeSearch", []),
    placeDetail: read("placeDetail"),
    eventDetail: read("eventDetail"),
    seriesList: read("seriesList", []),
    staffNames: read("staffNames", {}),
    queueList: read("queueList", []),
    queueItem: read("queueItem"),
    spotChecksOpen: async () => [],
    placeKindQueue: async () => h.data.kinds ?? { items: [], total: 0 },
    placeKindCounts: async () => [],
    placeName: async () => "Made-up Cafe",
  };
});
vi.mock("@/app/(console)/queue/DiscoveryPanel.tsx", () => ({ DiscoveryPanel: () => null }));
vi.mock("@/src/editorial/data.ts", () => ({
  areaList: async () => [{ id: "33333333-3333-4333-8333-333333333333", name: "Made-up Area", city_id: "c" }],
  cityTimeZone: async () => "Africa/Nairobi",
  picksFor: async () => h.data.picks ?? [],
  placesByIds: async () => h.data.places ?? [],
  searchPlaces: async () => [],
}));
vi.mock("@/src/editorial/EditorialForm.tsx", () => ({ EditorialForm: (p: { children?: React.ReactNode }) => <form>{p.children}</form> }));
vi.mock("@/src/collections/data.ts", () => ({
  collectionById: async () => h.data.collection,
  loadedDefs: async () => ({ defs: h.data.defs }),
  memberIds: (items: unknown[]) => (items ?? []).map((i) => (i as Row).id),
  venuesByIds: async () => h.data.members ?? [],
  searchVenues: async () => [],
}));
vi.mock("@/src/collections/CollectionForm.tsx", () => ({ CollectionForm: (p: { children?: React.ReactNode }) => <form>{p.children}</form> }));
vi.mock("@/src/collections/EventsCollection.tsx", () => ({ EventsCollection: () => null }));

const Places = (await import("../../app/(console)/places/page.tsx")).default;
const Place = (await import("../../app/(console)/places/[id]/page.tsx")).default;
const EventPage = (await import("../../app/(console)/events/[id]/page.tsx")).default;
const Series = (await import("../../app/(console)/events/series/page.tsx")).default;
const Queue = (await import("../../app/(console)/queue/page.tsx")).default;
const QueueItem = (await import("../../app/(console)/queue/[id]/page.tsx")).default;
const Categories = (await import("../../app/(console)/categories/page.tsx")).default;
const Editorial = (await import("../../app/(console)/editorial/page.tsx")).default;
const Collection = (await import("../../app/(console)/collections/[id]/page.tsx")).default;
const TwoFactor = (await import("../../app/sign-in/two-factor/page.tsx")).default;
const { SignInForm } = await import("../../app/sign-in/SignInForm.tsx");
const { Nav } = await import("../../src/components/Nav.tsx");
const { pageClicked } = await import("../../src/components/Loading.tsx");
const { screensFor } = await import("../../src/lib/roles.ts");
const { needsYes } = await vi.importActual<typeof import("../../src/components/ActionForm.tsx")>("../../src/components/ActionForm.tsx");
const { unticked } = await vi.importActual<typeof import("../../src/collections/CollectionForm.tsx")>("../../src/collections/CollectionForm.tsx");

const ID = "11111111-1111-4111-8111-111111111111";
const TWO = "22222222-2222-4222-8222-222222222222";
const html = (node: React.ReactNode) => renderToStaticMarkup(<>{node}</>).replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
const at = (id: string, query: Record<string, string> = {}) => ({ params: Promise.resolve({ id }), searchParams: Promise.resolve(query) });
const patterns = (page: string) => [...page.matchAll(/pattern="([^"]*)"/g)].map((m) => m[1]!);

const PLACE = { id: ID, name: "Made-up Cafe", category: "hospitality", status: "open", listing_status: "live", hours: { "0": ["09:00-17:00"] } };
const placeDetail = { place: PLACE, values: [], history: [], trail: [], merges: [], external: [], area: null };
const EVENT = { id: ID, title: "Made-up night", listing_status: "live", status: "scheduled", label: "found", category: "nightlife", starts_at: "2027-03-05T16:00:00Z", price_from_minor: 0, currency: "KES", series_id: TWO };
const eventDetail = { event: EVENT, place: null, sightings: [], history: [], tag: false, series: [{ id: TWO, title: "Made-up Fridays" }] };

beforeEach(() => {
  h.data = {};
  h.roles = ["founder"];
  h.sent = null;
  h.forms = [];
});

describe("signing in", () => {
  it("offers to send the code again or to use another email", () => {
    h.sent = { step: "code", email: "zuri@example.test", ok: true, message: "An email is on its way." };
    const page = html(<SignInForm />);
    expect(page).toContain("Send again");
    expect(page).toContain("Use another email");
  });

  it("says when a new code can be asked for", () => {
    h.sent = { step: "code", email: "zuri@example.test", ok: true, message: "An email is on its way." };
    expect(html(<SignInForm />)).toContain("You can ask for a new code a minute after the last one.");
  });

  it("offers a way out of the second step", async () => {
    expect(html(await TwoFactor())).toContain("Sign out, or use another account");
  });
});

describe("the queue", () => {
  const places = async (query: Record<string, string>) => html(await Queue({ searchParams: Promise.resolve(query) }));

  it("does not call a filter that matches nothing an empty queue", async () => {
    const page = await places({ kind: "deal" });
    expect(page).toContain("Nothing matches this filter.");
    expect(page).not.toContain("The queue is clear.");
    expect(await places({})).toContain("Nothing waiting. The queue is clear.");
  });

  const item = {
    item: { id: ID, kind: "event", state: "assigned", decision: null, decided_at: null, fields: { title: "Made-up night" }, evidence: {}, reason_codes: [], urgent: false, due_by: "2027-03-01T09:00:00Z", starts_at: null, confidence: 0.8, confidence_parts: null, match_id: null, match_score: null, assigned_to: TWO, taken_at: "2027-03-01T07:00:00Z", fetched_at: null, source_name: "Made-up page", source_type: "site" },
    match: null, stats: null, nextId: null, prevId: null, position: 1, total: 1,
  };

  it("says at the top who has an item", async () => {
    h.data.queueItem = item;
    h.data.staffNames = { [TWO]: "Achieng" };
    expect(html(await QueueItem(at(ID)))).toContain("Taken by Achieng, ");
    h.data.staffNames = {};
    expect(html(await QueueItem(at(ID)))).toContain("Taken by someone else, ");
  });
});

describe("places", () => {
  const search = async (query: { q?: string; listing?: string }) => html(await Places({ searchParams: Promise.resolve(query) }));

  it("says so when a listing filter alone matches nothing", async () => {
    expect(await search({ listing: "hidden" })).toContain("No place matches.");
  });

  it("says that only the first 50 are shown", async () => {
    h.data.placeSearch = Array.from({ length: 50 }, (_, i) => ({ id: String(i), name: `Made-up ${i}`, category: "food" }));
    expect(await search({ q: "Made" })).toContain("These are the first 50 by name.");
    h.data.placeSearch = [{ id: "1", name: "Made-up 1", category: "food" }];
    expect(await search({ q: "Made" })).not.toContain("first 50");
  });

  it("offers a list of categories, hours as lines and a search for the duplicate", async () => {
    h.data.placeDetail = placeDetail;
    h.data.placeSearch = [PLACE, { id: TWO, name: "Made-up Cafe copy", listing_status: "live" }, { id: "3", name: "Made-up Cafe gone", listing_status: "removed" }];
    const page = html(await Place(at(ID, { dup: "Made-up" })));
    expect(page).toContain('<option value="hospitality">Stays</option>');
    expect(page).toContain("Mon 09:00-17:00");
    expect(page).not.toContain("JSON)");
    expect(page).toContain("Made-up Cafe copy");
    expect(page).not.toContain("Made-up Cafe gone");
    expect(h.forms.filter((f) => f.action === "merge.create").map((f) => (f.fixed as Row).mergedId)).toEqual([TWO, undefined]);
  });

  it("says that only the first 10 duplicates are shown", async () => {
    h.data.placeDetail = placeDetail;
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `d${i}`, name: `Made-up copy ${i}`, listing_status: "live" }));
    h.data.placeSearch = many(11);
    expect(html(await Place(at(ID, { dup: "Made-up" })))).toContain("These are the first 10. Type more of the name.");
    // A full search of which few can be shown (the others are removed) is cut too.
    h.data.placeSearch = [...many(2), ...Array.from({ length: 48 }, (_, i) => ({ id: `r${i}`, name: "Made-up", listing_status: "removed" }))];
    expect(html(await Place(at(ID, { dup: "Made-up" })))).toContain("These are the first 2. Type more of the name.");
    h.data.placeSearch = many(10);
    expect(html(await Place(at(ID, { dup: "Made-up" })))).not.toContain("These are the first 10.");
  });

  it("shows a place's kind, its special days and its lists in words", async () => {
    const special = [{ date: "2027-01-01", ranges: [] }];
    const value = (field: string, v: unknown) => ({ id: field, field, value: v, licence_class: "venue", is_current: true, sources: { name: "Made-up source" } });
    h.data.placeDetail = {
      ...placeDetail,
      place: { ...PLACE, subcategory: "cocktail_bar", hours: { ...PLACE.hours, special }, tags: ["live_music", "garden"] },
      values: [value("subcategory", "cocktail_bar"), value("hours", { ...PLACE.hours, special }), value("special_days", special), value("tags", ["live_music", "garden"])],
    };
    const page = html(await Place(at(ID)));
    const table = page.slice(page.indexOf("Fields and where they came from"), page.indexOf("Outside IDs"));
    for (const words of ["cocktail bar", "Sun closed\n2027-01-01 closed", "special days", "live music, garden"]) expect(table).toContain(words);
    for (const code of ["cocktail_bar", "live_music", "special_days", "{", "["]) expect(table).not.toContain(code);
  });

  it("checks the ID boxes with patterns the browser accepts", async () => {
    h.data.placeDetail = placeDetail;
    h.data.eventDetail = eventDetail;
    const found = [...patterns(html(await Place(at(ID)))), ...patterns(html(await EventPage(at(ID))))];
    expect(found.length).toBeGreaterThanOrEqual(3);
    for (const p of found) {
      expect(() => new RegExp(p, "v")).not.toThrow();
      expect(new RegExp(`^(?:${p})$`, "v").test(ID)).toBe(true);
    }
  });
});

describe("an event", () => {
  it("is free when it costs nothing, names its series and says a change is for this date", async () => {
    h.data.eventDetail = eventDetail;
    const page = html(await EventPage(at(ID)));
    expect(page).toContain("Free");
    expect(page).not.toContain("KSh 0");
    expect(page).toContain("Made-up Fridays</a>. Changes on this page are for this date only.");
  });

  it("asks before it is called off", async () => {
    h.data.eventDetail = eventDetail;
    html(await EventPage(at(ID)));
    const ask = h.forms.find((f) => f.submit === "Set status")!.confirmWhen as Parameters<typeof needsYes>[0];
    expect(needsYes(ask, { changes: { status: "cancelled" } })).toContain("Call off “Made-up night”?");
    expect(needsYes(ask, { changes: { status: "sold_out" } })).toBeNull();
    expect(needsYes(ask, {})).toBeNull();
  });

  it("lets every part of a series be corrected", async () => {
    h.data.seriesList = [{ id: TWO, title: "Made-up Fridays", organiser_name: "Made-up crew", usual_month: 3 }];
    const page = html(await Series());
    for (const name of ["fields.title", "fields.organiser_name", "fields.usual_month", "fields.recurrence_rule"]) {
      expect(page.match(new RegExp(`name="${name}"`, "g"))).toHaveLength(2); // the row's and the new one
    }
  });
});

describe("sorting, picks and collections", () => {
  it("says that a choice was saved", async () => {
    expect(html(await Categories({ searchParams: Promise.resolve({ saved: ID }) }))).toContain("Saved: Made-up Cafe is sorted.");
  });

  it("names the category a place has now in words", async () => {
    h.data.kinds = { total: 1, items: [{ place_id: ID, name: "Made-up Cafe", category: "hospitality", subcategory: null, source_words: [], suggested: null, confidence: null, why: null, queued_at: "2027-03-01T10:00:00Z", area_name: null }] };
    const page = html(await Categories({}));
    expect(page).toContain("now: Stays");
    expect(page).not.toContain("hospitality");
  });

  it("says at the top of a live month which pick is in trouble", async () => {
    h.data.picks = [{ id: "p1", place_id: ID, position: 1, reason: "Made-up reason for the month", published: true }];
    h.data.places = [{ id: ID, name: "Made-up Cafe", status: "closed_permanently", listing_status: "live", area_id: "33333333-3333-4333-8333-333333333333", last_verified: new Date().toISOString() }];
    const page = html(await Editorial({ searchParams: Promise.resolve({ area: "33333333-3333-4333-8333-333333333333" }) }));
    const top = page.slice(page.indexOf('data-testid="publish-panel"'), page.indexOf('data-testid="picks"'));
    expect(top).toContain("One pick needs a look: Made-up Cafe: ");
  });

  const def = {
    slug: "made-up", kind: "places", title: "Made-up tables", promise: "A made-up promise line.", min_items: 1, max_items: 5, recheck_days: 30,
    must: ["booking_method is whatsapp, call or partner", "trading_status = open"], never: [{ text: "18+ venues (decision #6)", check: null }], prefer: ["WhatsApp booking opt-in = yes"], spread: null, publish_by: null,
  };

  it("previews what the app shows, and says the rules in words", async () => {
    h.data.collection = { id: ID, slug: "made-up", title: "Made-up tables", city_id: "c", items: [{ id: TWO }], published: false };
    h.data.defs = [def];
    h.data.members = [{ id: TWO, name: "Made-up Cafe", locality: "Made-up Hill", last_verified: new Date().toISOString(), status: "open", listing_status: "live", city_id: "c" }];
    const page = html(await Collection(at(ID)));
    const preview = page.slice(page.indexOf('data-testid="preview"'));
    expect(preview).toContain("Made-up Cafe");
    expect(preview).not.toContain("A made-up promise line.");
    expect(preview).not.toContain("checked ");
    for (const code of ["booking_method", "trading_status", "decision #6", "opt-in = yes"]) expect(page).not.toContain(code);
    expect(page).toContain("books by WhatsApp, by phone or through a partner");
  });

  it("names the ticks still missing, in the words beside the boxes", () => {
    const box = (label: string, checked: boolean) => ({ type: "checkbox", name: "confirmed", checked, closest: () => ({ textContent: ` ${label}` }) });
    expect(unticked({ elements: [box("Must: has a garden", true), box("Never: walk-in only", false)] })).toBe(
      "Not added yet: confirm each rule you checked by hand. Still to tick: Never: walk-in only.",
    );
    expect(unticked({ elements: [box("Must: has a garden", true)] })).toBeNull();
  });
});

describe("every page", () => {
  it("has no screen codes in the menu", () => {
    const menu = html(<Nav screens={screensFor(["founder"])} badges={{}} />);
    expect(menu.replace(/<[^>]*>/g, " ")).not.toMatch(/\bX\d+\b/);
  });

  it("shows that it is loading for a click that leaves the page, and for no other", () => {
    const here = new URL("http://console.test/queue?kind=event");
    const click = (attrs: Record<string, string>, over: Record<string, unknown> = {}) => {
      const a = { getAttribute: (k: string) => attrs[k] ?? null, hasAttribute: (k: string) => k in attrs };
      return pageClicked({ button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false, target: { closest: () => a } as unknown as EventTarget, ...over }, here);
    };
    expect(click({ href: "/places" })).toBe("/places");
    expect(click({ href: "/queue?kind=event" })).toBeNull();
    expect(click({ href: "#main" })).toBeNull();
    expect(click({ href: "https://example.com/x" })).toBeNull();
    expect(click({ href: "/places", target: "_blank" })).toBeNull();
    expect(click({ href: "/places" }, { ctrlKey: true })).toBeNull();
  });

  it("lets a key named inside a filled button be read", () => {
    const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8");
    expect(css).toMatch(/button\.primary kbd[^{]*\{[^}]*background: transparent;[^}]*color: inherit;/);
  });

  it("starts with a link past the menu", () => {
    const layout = readFileSync(new URL("../../app/(console)/layout.tsx", import.meta.url), "utf8");
    expect(layout).toContain('<a className="skip" href="#main">Skip to the page</a>');
    expect(layout).toContain('id="main"');
  });
});
