// The new Explore on the fixture reply (the setting on). The clock is fixed; nothing is read but the fixture.
import { EXPLORE_KINDS } from "@tonightly/ui-web";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The made-up screens show only where the server says it is local, a test or staging (madeUpAllowed).
process.env.TONIGHTLY_ENV = "test";

// The map itself is MapLibre in the browser; here its pins are checked as data.
const mapPins = vi.hoisted(() => ({ last: [] as Array<{ id: string; href: string }> }));
vi.mock("@/src/consumer/components/ExploreMapLoader", () => ({
  ExploreMapLoader: ({ pins }: { pins: Array<{ id: string; href: string }> }) => {
    mapPins.last = pins;
    return null;
  },
}));
// The controls move to a new address on a tap; no tap happens in these render tests.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));
// The page must read through loadExplore: the real one, watched.
vi.mock("./load", async (original) => {
  const real = await original<typeof import("./load")>();
  return { ...real, loadExplore: vi.fn(real.loadExplore) };
});

const { default: ExplorePage, generateMetadata } = await import("./page");
const { loadExplore } = await import("./load");
const { FIXTURE_CARDS, FIXTURE_DAYS_AHEAD, fixtureReply } = await import("./fixture");
const { ExploreCard } = await import("./ExploreCard");
const { ExploreView } = await import("./ExploreView");
const { ExploreLoading } = await import("./ExploreLoading");
const {
  DEFAULT_WHEN, MAX_DAYS_AHEAD, NOT_PERSONAL_CODES, cleanKinds, dateHref, href, isPersonalReason, kindsHref, parse, pinsFor,
  reasonsToDraw, toCard, toRequest, toSource, whenHref,
} = await import("./model");
type ExploreState = import("./model").ExploreState;
type ReplyCard = import("./types").ReplyCard;
type RequestWindow = import("./types").RequestWindow;

/** A Nairobi wall-clock time in December 2026 as an instant. 5 Dec 2026 is a Saturday. */
const at = (day: number, hh: number, mm = 0) => new Date(Date.UTC(2026, 11, day, hh - 3, mm));
const saturdayNoon = at(5, 12);

const ids = (html: string, attr: string) => [...html.matchAll(new RegExp(`${attr}="([^"]+)"`, "g"))].map((m) => m[1]!);
const count = (html: string, text: string) => html.split(text).length - 1;
/** The fixture's cards for a window, as ids: those with a source, in order. */
const inWindow = (w: RequestWindow, categories?: string[]) =>
  FIXTURE_CARDS.filter((c) => c.in.includes(w) && c.sources.length && (!categories || categories.includes(c.category))).map((c) => c.id);

async function page(sp: Record<string, string>, now: Date = saturdayNoon) {
  vi.setSystemTime(now);
  vi.mocked(loadExplore).mockClear();
  const html = renderToStaticMarkup(await ExplorePage({ searchParams: Promise.resolve(sp) }));
  return { html, request: vi.mocked(loadExplore).mock.calls[0]?.[0] };
}

/** A card of the fixture as the page draws it, at the fixed clock. */
function fixtureCard(id: string, now: Date = saturdayNoon) {
  const window = FIXTURE_CARDS.find((c) => c.id === id)?.in[0] ?? "weekend";
  const reply = fixtureReply({ city: "nairobi", window, ...(window === "day" ? { date: "2026-12-06" } : {}), where: "city", source: "web" }, now);
  const card = toCard(reply.cards.find((c) => c.id === id)!, now);
  if (!card) throw new Error(`no card ${id}`);
  return card;
}
const drawCard = (id: string, open = false) => renderToStaticMarkup(<ul><ExploreCard card={fixtureCard(id)} defaultWhyOpen={open} /></ul>);
/** The card's markup split into the card itself and its why sheet. */
function parts(html: string) {
  const i = html.indexOf('<div class="sheet-wrap"');
  return i < 0 ? { card: html, sheet: "" } : { card: html.slice(0, i), sheet: html.slice(i) };
}

/** A paragraph opened inside a paragraph that is still open (not an svg path). */
const NESTED_P = /<p(?:\s[^>]*)?>(?:(?!<\/p>).)*<p[\s>]/;

const s = (patch: Partial<ExploreState> = {}): ExploreState => ({ when: DEFAULT_WHEN, date: null, kinds: [], view: "list", ...patch });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  process.env.TONIGHTLY_EXPLORE = "fixtures";
});
afterEach(() => {
  vi.useRealTimers();
  delete process.env.TONIGHTLY_EXPLORE;
});

describe("the address and the state", () => {
  it("opens on Now, as a list, with every kind", () => {
    expect(parse({}, saturdayNoon)).toEqual({ when: "now", date: null, kinds: [], view: "list" });
    expect(href(s())).toBe("/explore");
  });

  it("reads the address, drops unknown times and kinds and repeats", () => {
    expect(parse({ when: "tonight", kinds: "wildlife,bogus,outdoors,wildlife", view: "map", date: "2026-12-08" }, saturdayNoon))
      .toEqual({ when: "tonight", date: null, kinds: ["outdoors", "wildlife"], view: "map" });
    expect(parse({ when: "next-year", view: "globe" }, saturdayNoon)).toEqual(s());
    expect(parse({ when: ["weekend", "now"], kinds: ["wellness"] }, saturdayNoon)).toMatchObject({ when: "weekend", kinds: ["wellness"] });
  });

  it("the address and the state go both ways", () => {
    for (const st of [
      s(),
      s({ when: "tonight", kinds: ["outdoors", "wildlife"], view: "map" }),
      s({ when: "day", date: "2026-12-08", kinds: ["family-kids"] }),
      s({ when: "tomorrow" }),
      s({ when: "weekend", view: "map" }),
      s({ when: "today", kinds: EXPLORE_KINDS.map((k) => k.id) }),
    ]) {
      expect(parse(Object.fromEntries(new URL(href(st), "http://x").searchParams), saturdayNoon)).toEqual(st);
    }
    expect(href(s({ when: "tonight", kinds: ["outdoors", "wildlife"], view: "map" }))).toBe("/explore?when=tonight&kinds=outdoors,wildlife&view=map");
    expect(href(s({ when: "day", date: "2026-12-08" }))).toBe("/explore?when=day&date=2026-12-08");
  });

  it("a picked day is from today to 14 days ahead; anything else opens on tomorrow", () => {
    const day = (date?: string) => parse({ when: "day", ...(date ? { date } : {}) }, saturdayNoon).date;
    expect(day("2026-12-05")).toBe("2026-12-05");
    expect(day("2026-12-19")).toBe("2026-12-19");
    expect(day("2026-12-20")).toBe("2026-12-06");
    expect(day("2026-12-04")).toBe("2026-12-06");
    expect(day("2026-02-31")).toBe("2026-12-06");
    expect(day("tomorrow")).toBe("2026-12-06");
    expect(day()).toBe("2026-12-06");
    expect(MAX_DAYS_AHEAD).toBe(14);
    // At 02:00 on Sunday the city day is still Saturday, so tomorrow is Sunday.
    expect(parse({ when: "day" }, at(6, 2)).date).toBe("2026-12-06");
  });

  it("kinds: several at once, one address per set, and All kinds clears them", () => {
    expect(cleanKinds(["wildlife", "outdoors"])).toEqual(["outdoors", "wildlife"]);
    const one = s({ when: "weekend", kinds: ["outdoors"] });
    // The kit sends the new list: one more kind, one fewer, or none for "All kinds".
    expect(kindsHref(one, ["outdoors", "wildlife"])).toBe("/explore?when=weekend&kinds=outdoors,wildlife");
    expect(kindsHref(one, ["wildlife", "outdoors", "wellness"])).toBe("/explore?when=weekend&kinds=outdoors,wildlife,wellness");
    expect(kindsHref(one, [])).toBe("/explore?when=weekend");
    expect(kindsHref(s({ view: "map" }), ["games-fun"])).toBe("/explore?kinds=games-fun&view=map");
  });

  it("the time switch keeps the kinds and the view, and only Pick a day keeps a date", () => {
    const st = s({ when: "day", date: "2026-12-08", kinds: ["outdoors"], view: "map" });
    expect(whenHref(st, "tonight")).toBe("/explore?when=tonight&kinds=outdoors&view=map");
    expect(whenHref(st, "now")).toBe("/explore?kinds=outdoors&view=map");
    expect(whenHref(s({ when: "tonight" }), "day")).toBe("/explore?when=day");
    expect(dateHref(s({ when: "tonight", kinds: ["outdoors"] }), "2026-12-09")).toBe("/explore?when=day&date=2026-12-09&kinds=outdoors");
  });
});

describe("the one Explore request", () => {
  it("sends the city, the window, the chips as categories, the city as where, and web as the source", () => {
    expect(toRequest(s({ when: "tonight", kinds: ["outdoors", "wildlife"], view: "map" }), saturdayNoon))
      .toEqual({ city: "nairobi", window: "tonight", categories: ["outdoors", "wildlife"], where: "city", source: "web" });
    expect(toRequest(s(), saturdayNoon)).toEqual({ city: "nairobi", window: "now", where: "city", source: "web" });
  });

  it("Tomorrow is a picked day with tomorrow's city date; a date goes only with a picked day", () => {
    expect(toRequest(s({ when: "tomorrow" }), saturdayNoon)).toMatchObject({ window: "day", date: "2026-12-06" });
    expect(toRequest(s({ when: "tomorrow" }), at(6, 2))).toMatchObject({ window: "day", date: "2026-12-06" });
    expect(toRequest(s({ when: "day", date: "2026-12-09" }), saturdayNoon)).toMatchObject({ window: "day", date: "2026-12-09" });
    expect(toRequest(s({ when: "weekend" }), saturdayNoon)).not.toHaveProperty("date");
  });

  it("carries no free text, no position and nothing about the person", () => {
    const allowed = ["city", "window", "date", "kinds", "categories", "where", "source"];
    for (const when of ["now", "today", "tonight", "tomorrow", "weekend", "day"] as const) {
      expect(allowed).toEqual(expect.arrayContaining(Object.keys(toRequest(s({ when, kinds: ["outdoors"] }), saturdayNoon))));
    }
  });
});

describe("the fixture reply", () => {
  it("has at least 12 made-up cards across the three kinds, each with a source, and one with none", () => {
    const shown = FIXTURE_CARDS.filter((c) => c.sources.length);
    expect(shown.length).toBeGreaterThanOrEqual(12);
    for (const kind of ["place", "event", "activity"] as const) expect(shown.filter((c) => c.kind === kind).length).toBeGreaterThanOrEqual(3);
    expect(FIXTURE_CARDS.filter((c) => !c.sources.length).map((c) => c.id)).toEqual(["fx-x1"]);
    expect(new Set(FIXTURE_CARDS.map((c) => c.id)).size).toBe(FIXTURE_CARDS.length);
  });

  it("links only to example.com, but for the two bad links kept to test the page", () => {
    const links = FIXTURE_CARDS.flatMap((c) => [...c.sources.map((x) => x.link), c.booking?.link]).filter((l): l is string => !!l);
    const web = links.filter((l) => /^https?:/.test(l));
    for (const l of web) expect(new URL(l).hostname).toBe("example.com");
    expect(links.filter((l) => !/^https?:/.test(l)).map((l) => l.split(":")[0])).toEqual(["javascript", "data"]);
  });

  it("holds no phone number, email address or handle, and every name says it is made up", () => {
    const text = JSON.stringify(FIXTURE_CARDS);
    expect(text).not.toMatch(/\+?\d[\d\s-]{8,}\d/);
    expect(text).not.toMatch(/[\w.]+@[\w-]+\.\w+/);
    expect(text).not.toMatch(/@\w+/);
    for (const c of FIXTURE_CARDS) expect(`${c.title} ${c.subtitle ?? ""}`).toMatch(/Test|Made-up|made-up/);
    for (const x of FIXTURE_CARDS.flatMap((c) => c.sources)) expect(x.name).toMatch(/fixture|Plansy checks/);
  });

  it("is in the reply's shape and never carries a score, a weight or a cost", () => {
    const reply = fixtureReply({ city: "nairobi", window: "tonight", where: "city", source: "web" }, saturdayNoon);
    expect(reply).toMatchObject({
      window: { start: "2026-12-05T14:00:00.000Z", end: "2026-12-06T02:00:00.000Z", timeZone: "Africa/Nairobi", label: "Tonight, Sat 5 Dec, 17:00 to 05:00" },
      personalised: false, where: "All of Nairobi", weather: null, nextCursor: null,
    });
    expect(reply).not.toHaveProperty("empty");
    expect(reply).not.toHaveProperty("leftOut");
    expect(Object.keys(reply.cards[0]!).sort()).toEqual(
      ["actions", "area", "booking", "buzz", "category", "dayParts", "flags", "id", "kind", "location", "price", "reasons", "sources", "subtitle", "timeLine", "title", "trust"].sort(),
    );
    expect(JSON.stringify(reply)).not.toMatch(/"(score|weight|cost|rank)"/);
    // The reply's reasons are a code and a sentence: no "personal" flag for the page to lean on.
    for (const r of reply.cards.flatMap((c) => c.reasons)) expect(Object.keys(r).filter((k) => k !== "code" && k !== "text")).toEqual([]);
  });

  it("narrows by kind of card and by category", () => {
    const events = fixtureReply({ city: "nairobi", window: "tonight", kinds: ["event"], where: "city", source: "web" }, saturdayNoon);
    expect(events.cards.every((c) => c.kind === "event")).toBe(true);
    expect(events.cards.length).toBeGreaterThan(1);
  });
});

describe("each window loads its cards through loadExplore", () => {
  const cases: Array<{ name: string; sp: Record<string, string>; request: Record<string, unknown>; window: RequestWindow; label: string; checked: string }> = [
    { name: "Now", sp: {}, request: { window: "now" }, window: "now", label: "Now, Sat 5 Dec, 12:00 to 14:00", checked: "Now. Open or starting within 2 hours, and easy to reach" },
    { name: "Today", sp: { when: "today" }, request: { window: "today" }, window: "today", label: "Today, Sat 5 Dec, 12:00 to 17:00", checked: "Today. From now to 17:00" },
    { name: "Tonight", sp: { when: "tonight" }, request: { window: "tonight" }, window: "tonight", label: "Tonight, Sat 5 Dec, 17:00 to 05:00", checked: "Tonight. 17:00 to 05:00" },
    { name: "Tomorrow, as a picked day", sp: { when: "tomorrow" }, request: { window: "day", date: "2026-12-06" }, window: "day", label: "Sun 6 Dec, 05:00 to 05:00", checked: "Tomorrow. Tomorrow, day and night" },
    { name: "This weekend", sp: { when: "weekend" }, request: { window: "weekend" }, window: "weekend", label: "This weekend, Sat 5 Dec 12:00 to Mon 7 Dec 05:00", checked: "This weekend. Friday 17:00 to Sunday midnight" },
    { name: "A picked day", sp: { when: "day", date: "2026-12-09" }, request: { window: "day", date: "2026-12-09" }, window: "day", label: "Wed 9 Dec, 05:00 to 05:00", checked: "Wed 9 Dec. One day you choose, day and night" },
  ];

  it.each(cases)("$name", async ({ sp, request, window, label, checked }) => {
    const r = await page(sp);
    expect(loadExplore).toHaveBeenCalledTimes(1);
    expect(r.request).toEqual({ city: "nairobi", where: "city", source: "web", ...request });
    expect(ids(r.html, "data-card")).toEqual(inWindow(window));
    expect(ids(r.html, "data-card").length).toBeGreaterThan(0);
    expect(r.html).toContain(label);
    expect(r.html).toContain("All of Nairobi");
    // The kit's time switch draws every window, with this one chosen.
    expect(count(r.html, 'role="radio"')).toBe(6);
    expect(r.html).toContain(`aria-checked="true" aria-label="${checked}"`);
    expect(count(r.html, 'aria-checked="true"')).toBe(1);
  });

  it("the Ask Tilly bar is on top and links to Ask", async () => {
    const { html } = await page({ when: "tonight" });
    const ask = html.indexOf('data-testid="explore-ask"');
    expect(ask).toBeGreaterThan(0);
    expect(ask).toBeLessThan(html.indexOf('role="radiogroup"'));
    expect(html.slice(html.lastIndexOf("<a", ask), html.indexOf(">", ask))).toContain('href="/ask"');
  });

  it("the day field shows only for a picked day, from today to 14 days ahead", async () => {
    expect((await page({ when: "tonight" })).html).not.toContain('type="date"');
    const { html } = await page({ when: "day", date: "2026-12-09", kinds: "outdoors", view: "map" });
    const form = html.slice(html.indexOf('data-testid="explore-day"'), html.indexOf("</form>"));
    expect(form).toContain('type="date"');
    expect(form).toContain('value="2026-12-09"');
    expect(form).toContain('min="2026-12-05"');
    expect(form).toContain('max="2026-12-19"');
    // The form carries the rest of the state, so it works before JavaScript loads.
    expect(form).toContain('<input type="hidden" name="when" value="day"/>');
    expect(form).toContain('<input type="hidden" name="kinds" value="outdoors"/>');
    expect(form).toContain('<input type="hidden" name="view" value="map"/>');
  });

  it("Pick a day with no date opens on tomorrow", async () => {
    const r = await page({ when: "day" });
    expect(r.request).toMatchObject({ window: "day", date: "2026-12-06" });
    expect(r.html).toContain('value="2026-12-06"');
  });

  it("each card shows its time line, price, trust, flags and source line", async () => {
    const { html } = await page({ when: "tonight" });
    const card = html.slice(html.indexOf('data-card="fx-e2"'), html.indexOf('data-card="fx-e4"'));
    expect(card).toContain("Event · Starts 19:30");
    expect(card).toContain("Test Open-air Film Night");
    expect(card).toContain("Shows and screens · Karen · KES 1,000 to 2,000");
    expect(card).toContain("Verified");
    expect(card).toContain("Sold out");
    expect(card).toContain("Found on Made-up Film Club (fixture), checked 1h ago");
    expect(card).toContain('href="https://example.com/fixture/film-night"');
    expect(card).toContain("Why this?");
    // Buzz never sits beside a warning: not as a badge, not as a reason.
    expect(card).not.toContain("Selling fast");
    expect(drawCard("fx-e2", true)).not.toContain("Selling fast");
    expect(drawCard("fx-e1", true)).toContain("Selling fast");
  });

  it("a booking link is shown only when it is a plain web address", () => {
    expect(drawCard("fx-e1")).toContain('href="https://example.com/fixture/jazz-night/tickets"');
    expect(drawCard("fx-e1")).toContain("Get tickets");
    expect(drawCard("fx-a8")).not.toContain("Book");
    const bad = toCard({ ...fixtureReply({ city: "nairobi", window: "tonight", where: "city", source: "web" }, saturdayNoon).cards[0]!, booking: { how: "link", link: "javascript:alert(1)" } }, saturdayNoon);
    expect(bad?.booking).toBeNull();
  });

  it("the page is never indexed while it shows the fixture", async () => {
    expect(await generateMetadata({ searchParams: Promise.resolve({ when: "tonight" }) })).toMatchObject({ title: "Explore Nairobi", robots: { index: false, follow: false }, alternates: { canonical: "/explore" } });
  });
});

describe("kinds narrow the cards", () => {
  it("one kind, several kinds, and all kinds", async () => {
    const all = await page({ when: "weekend" });
    const one = await page({ when: "weekend", kinds: "outdoors" });
    const two = await page({ when: "weekend", kinds: "outdoors,wildlife" });
    const three = await page({ when: "weekend", kinds: "wildlife,outdoors,shows-screens" });
    expect(ids(one.html, "data-card")).toEqual(["fx-a1"]);
    expect(ids(two.html, "data-card")).toEqual(["fx-a1", "fx-a2"]);
    expect(ids(three.html, "data-card")).toEqual(inWindow("weekend", ["outdoors", "wildlife", "shows-screens"]));
    expect(ids(all.html, "data-card")).toEqual(inWindow("weekend"));
    expect(ids(all.html, "data-card").length).toBeGreaterThan(ids(three.html, "data-card").length);
    expect(one.request).toMatchObject({ categories: ["outdoors"] });
    expect(two.request).toMatchObject({ categories: ["outdoors", "wildlife"] });
    expect(all.request).not.toHaveProperty("categories");
  });

  it("the kit's chips show what is chosen", async () => {
    const two = (await page({ when: "weekend", kinds: "outdoors,wildlife" })).html;
    const chips = two.slice(two.indexOf('aria-label="Kinds"'), two.indexOf('data-testid="explore-window"'));
    expect(count(chips, "<button")).toBe(11);
    expect(count(chips, 'aria-pressed="true"')).toBe(2);
    expect(chips).toMatch(/aria-pressed="false"[^>]*><span>All kinds/);
    const none = (await page({ when: "weekend" })).html;
    expect(none.slice(none.indexOf('aria-label="Kinds"'))).toMatch(/aria-pressed="true"[^>]*><span>All kinds/);
  });

  it("a kind with nothing in the window says so and offers All kinds and Ask", async () => {
    const { html } = await page({ kinds: "wildlife" });
    const empty = html.slice(html.indexOf('data-testid="explore-empty"'));
    expect(empty).toContain("Nothing of those kinds fits this time. Try all kinds, or another time.");
    expect(empty).toContain('href="/ask"');
    expect(empty).toMatch(/href="\/explore"[^>]*>(<[^>]+>)*All kinds/);
    expect(ids(html, "data-card")).toEqual([]);
  });
});

describe("list and map", () => {
  it("show the same cards: each with a spot is a pin, the rest are marked", async () => {
    const list = await page({ when: "weekend" });
    const map = await page({ when: "weekend", view: "map" });
    const listIds = ids(list.html, "data-card");
    expect(ids(map.html, "data-card")).toEqual(listIds);
    const pinIds = ids(map.html, "data-pin");
    expect(mapPins.last.map((p) => p.id)).toEqual(pinIds);
    const noSpot = FIXTURE_CARDS.filter((c) => c.in.includes("weekend") && c.sources.length && !c.location).map((c) => c.id);
    expect(noSpot.length).toBeGreaterThan(0);
    expect([...pinIds, ...noSpot].sort()).toEqual([...listIds].sort());
    expect(count(map.html, "Not on the map")).toBe(noSpot.length);
    expect(list.html).not.toContain("Not on the map");
    // Each pin leads to its card under the map.
    for (const p of mapPins.last) expect(map.html).toContain(`id="${p.href.slice(1)}"`);
  });

  it("the map follows the kinds too", async () => {
    const map = await page({ when: "weekend", kinds: "outdoors,wildlife", view: "map" });
    expect(ids(map.html, "data-pin")).toEqual(["fx-a1", "fx-a2"]);
    expect(ids(map.html, "data-card")).toEqual(["fx-a1", "fx-a2"]);
  });

  it("the view links keep the rest of the state", async () => {
    const { html } = await page({ when: "tonight", kinds: "games-fun" });
    const view = html.slice(html.indexOf('aria-label="View"'));
    expect(view).toContain('href="/explore?when=tonight&amp;kinds=games-fun"');
    expect(view).toContain('href="/explore?when=tonight&amp;kinds=games-fun&amp;view=map"');
    expect(pinsFor([])).toEqual([]);
  });
});

describe("an empty window", () => {
  it("says so in the reply's words and offers Ask and the closest things", async () => {
    const date = "2026-12-15"; // ten days ahead: the fixture knows only the week ahead
    expect(FIXTURE_DAYS_AHEAD).toBe(7);
    const reply = fixtureReply({ city: "nairobi", window: "day", date, where: "city", source: "web" }, saturdayNoon);
    expect(reply.cards).toEqual([]);
    expect(reply.empty?.sentence).toBe("Nothing is listed for Tue 15 Dec yet. Listings open about a week ahead.");

    const { html } = await page({ when: "day", date });
    const empty = html.slice(html.indexOf('data-testid="explore-empty"'));
    expect(empty).toContain(reply.empty!.sentence);
    expect(empty).toMatch(/href="\/ask"[^>]*>(<[^>]+>)*(<span>)?Ask Tilly/);
    expect(empty).toContain('href="/explore?when=weekend"');
    expect(empty).toContain('href="/explore?when=day&amp;date=2026-12-12"');
    expect(empty).toContain("Sat 12 Dec");
    expect(ids(html, "data-card")).toEqual([]);
    expect(html).not.toContain("things to do</");
  });

  it("the map view of an empty window says the same and draws no map", async () => {
    mapPins.last = [];
    const { html } = await page({ when: "day", date: "2026-12-15", view: "map" });
    expect(html).toContain('data-testid="explore-empty"');
    expect(html).not.toContain('data-testid="explore-map"');
  });

  it("a reply with no cards and no sentence still says so", async () => {
    const data = await loadExplore({ city: "nairobi", window: "tonight", where: "city", source: "web" }, saturdayNoon, () => ({
      window: { start: "", end: "", timeZone: "Africa/Nairobi", label: "Tonight" }, personalised: false, where: "All of Nairobi", weather: null, sunset: null, cards: [], nextCursor: null,
    }));
    const html = renderToStaticMarkup(<ExploreView s={s({ when: "tonight" })} data={data} now={saturdayNoon} />);
    expect(html).toContain("Nothing is listed for this time yet.");
    expect(html).toContain('href="/ask"');
  });
});

describe("Today's daytime is over", () => {
  const cases = [
    { name: "after 17:00", now: at(5, 18) },
    { name: "before 05:00", now: at(6, 2) },
  ];
  it.each(cases)("$name: says so, with Tonight and Pick a day (which opens on tomorrow)", async ({ now }) => {
    const { html, request } = await page({ when: "today", kinds: "outdoors" }, now);
    expect(request).toMatchObject({ window: "today" });
    const over = html.slice(html.indexOf('data-testid="explore-day-over"'));
    expect(over).toContain("Today&#x27;s daytime is over");
    expect(over).toMatch(/href="\/explore\?when=tonight&amp;kinds=outdoors"[^>]*>(<[^>]+>)*Tonight/);
    expect(over).toMatch(/href="\/explore\?when=day&amp;date=2026-12-06&amp;kinds=outdoors"[^>]*>(<[^>]+>)*Pick a day/);
    expect(ids(html, "data-card")).toEqual([]);
    expect(html).not.toContain('data-testid="explore-empty"');
  });

  it("nothing is read when the daytime is over", async () => {
    const read = vi.fn(fixtureReply);
    expect(await loadExplore({ city: "nairobi", window: "today", where: "city", source: "web" }, at(5, 18), read)).toEqual({ status: "day-over" });
    expect(read).not.toHaveBeenCalled();
  });

  it("at 16:55 and at 05:00 Today still loads", async () => {
    expect(ids((await page({ when: "today" }, at(5, 16, 55))).html, "data-card")).toEqual(inWindow("today"));
    expect(ids((await page({ when: "today" }, at(6, 5))).html, "data-card")).toEqual(inWindow("today"));
  });
});

describe("the why line and the why sheet", () => {
  it("a card shows at most 2 reasons; the sheet shows every reason that may be shown", () => {
    // fx-a1 has five reasons; the first is personal, so four may be shown.
    const { card, sheet } = parts(drawCard("fx-a1", true));
    const shown = ["Open till 18:00", "Dry afternoon, good for outdoors", "Good for a Saturday afternoon", "Confirmed by the venue 2 days ago"];
    expect(card).toContain(shown[0]);
    expect(card).toContain(shown[1]);
    expect(card).not.toContain(shown[2]);
    expect(card).not.toContain(shown[3]);
    expect(card).toContain("Why this?");
    expect(sheet).toContain('role="dialog"');
    for (const text of shown) expect(count(sheet, `>${text}<`)).toBe(1);
  });

  it("the sheet is closed until asked for", () => {
    expect(parts(drawCard("fx-a1")).sheet).toBe("");
    expect(drawCard("fx-a1")).not.toContain('role="dialog"');
  });

  it("the sheet shows each source with its link and check time, and Not for me", () => {
    const { card, sheet } = parts(drawCard("fx-a1", true));
    expect(sheet).toContain("Where this comes from");
    expect(sheet).toContain("Found on Made-up Trails (fixture), checked 2h ago");
    expect(sheet).toContain('href="https://example.com/fixture/fig-loop"');
    expect(sheet).toContain("Found on Plansy checks, checked 30h ago");
    expect(count(sheet, "Open source")).toBe(1); // Plansy checks has no link
    expect(sheet).toMatch(/<button[^>]*><span[^>]*>Not for me<\/span><\/button>/);
    // The card's own source line names the first source and says there are more.
    expect(card).toContain("Found on Made-up Trails (fixture), checked 2h ago");
    expect(card).toContain("and 1 more source in Why this?");
  });

  it("a source that was never checked shows no check time", () => {
    expect(drawCard("fx-e4", true)).toContain(">Found on Made-up Comedy Club (fixture)<");
    expect(toSource({ name: "A", link: "https://example.com/a", checkedAt: null }, "event", saturdayNoon)).toEqual({ name: "A", href: "https://example.com/a" });
    expect(toSource({ name: "A", checkedAt: at(5, 10).toISOString() }, "place", saturdayNoon)).toEqual({ name: "A", checked: "2h ago" });
  });

  it("the personalisation switch stays off", () => {
    const { sheet } = parts(drawCard("fx-a2", true));
    expect(sheet).toContain('role="switch" aria-checked="false"');
    expect(sheet).not.toContain('aria-checked="true"');
  });
});

describe("no personal reason is ever drawn", () => {
  // The fixture's personal reasons, by their sentences. None carries a flag: the page marks them itself.
  const PERSONAL = [
    { code: "friends.going", text: "3 friends are going" },
    { code: "taste.matches", text: "Matches your taste for wildlife" },
    { code: "distance.minutes", text: "25 minutes from you" },
    { code: undefined, text: "Because you like making things" },
    { code: "mood.cosy", text: "A cosy pick for you" },
    { code: "friends.saved", text: "2 friends saved this" },
    { code: "taste.been_before", text: "been here 3 times" },
  ];

  it("the fixture holds each of them, with no flag", () => {
    const reasons = FIXTURE_CARDS.flatMap((c) => c.reasons);
    for (const p of PERSONAL) {
      const found = reasons.find((r) => r.code === p.code && r.text.includes(p.text));
      expect(found, p.text).toBeDefined();
      expect(found).not.toHaveProperty("personal");
    }
  });

  it.each(PERSONAL)("$code is marked personal and dropped", ({ code, text }) => {
    expect(isPersonalReason(code)).toBe(true);
    expect(reasonsToDraw([{ ...(code ? { code } : {}), text }, { code: "price.free", text: "Free" }])).toEqual([{ code: "price.free", text: "Free", personal: false }]);
  });

  it.each(["taste.saved_similar", "taste.follows", "taste.asked", "taste.anything_new", "friends.anything_new", "", "TIME.OPEN_TILL", "time.open_till ", "price", "constructor", "__proto__"])("%j is personal", (code) => {
    expect(isPersonalReason(code)).toBe(true);
  });

  it("appears nowhere in the markup: every window, list and map, every card's sheet open", async () => {
    const pages: string[] = [];
    for (const when of ["now", "today", "tonight", "tomorrow", "weekend", "day"]) {
      for (const view of ["list", "map"]) pages.push((await page({ when, view })).html);
    }
    const sheets = FIXTURE_CARDS.filter((c) => c.sources.length).map((c) => drawCard(c.id, true));
    const all = [...pages, ...sheets].join("\n");
    for (const p of PERSONAL) expect(all, p.text).not.toContain(p.text);
    // (The kit's switch label says "Use my taste and friends to pick"; that is a label, not a reason.)
    expect(all).not.toMatch(/friends? (are|is) going|friends saved|your taste for|minutes from you|You&#x27;ve been|You saved|You follow|you asked Tilly/i);
  });

  it("what is sent to the browser parts holds no personal reason either", () => {
    for (const c of FIXTURE_CARDS.filter((x) => x.sources.length)) {
      const sent = JSON.stringify(fixtureCard(c.id));
      for (const p of PERSONAL) expect(sent, `${c.id}: ${p.text}`).not.toContain(p.text);
      expect(fixtureCard(c.id).reasons.every((r) => r.personal === false)).toBe(true);
    }
  });

  const NOT_PERSONAL = [
    "time.starts_in", "time.starts_at", "time.on_now", "time.open_till", "time.open_all_day", "time.best_at_sunset", "time.day_part", "time.takes",
    "distance.area", "price.under_budget", "price.free", "group.fits", "kids.ok", "fresh.checked", "fresh.venue", "buzz.label",
    "weather.dry", "weather.indoors", "new.this_week",
  ];

  it("there are 19 codes that are not personal", () => {
    expect(NOT_PERSONAL).toHaveLength(19);
    expect([...NOT_PERSONAL_CODES].sort()).toEqual([...NOT_PERSONAL].sort());
  });

  it.each(NOT_PERSONAL)("%s can appear: on a card, in the sheet, and from the fixture", (code) => {
    expect(isPersonalReason(code)).toBe(false);
    const text = `A sentence for ${code}`;
    const base = fixtureReply({ city: "nairobi", window: "weekend", where: "city", source: "web" }, saturdayNoon).cards.find((c) => c.id === "fx-p3")!;
    const card = toCard({ ...base, reasons: [{ code: "friends.going", text: "9 friends are going" }, { code, text }] }, saturdayNoon)!;
    const html = renderToStaticMarkup(<ul><ExploreCard card={card} defaultWhyOpen /></ul>);
    expect(count(html, text)).toBe(2); // the why line and the sheet
    expect(html).not.toContain("9 friends are going");
    // And the fixture has one that the page draws.
    const drawn = FIXTURE_CARDS.filter((c) => c.sources.length).some((c) => {
      const r = c.reasons.find((x) => x.code === code);
      return !!r && drawCard(c.id, true).includes(r.text);
    });
    expect(drawn, `${code} in the fixture`).toBe(true);
  });
});

describe("sources", () => {
  const base = (): ReplyCard => fixtureReply({ city: "nairobi", window: "weekend", where: "city", source: "web" }, saturdayNoon).cards.find((c) => c.id === "fx-p3")!;

  it("a card with no source is not shown", async () => {
    expect(toCard({ ...base(), sources: [] }, saturdayNoon)).toBeNull();
    expect(toCard({ ...base(), sources: [{ name: "  " }] }, saturdayNoon)).toBeNull();
    // The fixture's reply carries one in every window; the page never draws it.
    for (const when of ["now", "today", "tonight", "tomorrow", "weekend", "day"]) {
      const reply = fixtureReply(toRequest(s({ when: when as ExploreState["when"] }), saturdayNoon), saturdayNoon);
      expect(reply.cards.map((c) => c.id)).toContain("fx-x1");
      for (const view of ["list", "map"]) {
        const { html } = await page({ when, view });
        expect(html).not.toContain("fx-x1");
        expect(html).not.toContain("No-source Test Place");
      }
    }
  });

  it.each(["javascript:alert(1)", "data:text/html,<b>hello</b>", "JaVaScRiPt:alert(1)", " javascript:alert(1)", "vbscript:x", "file:///etc/hosts", "www.example.com", "//example.com/x", ""])("a source link %j gives no link", (link) => {
    expect(toSource({ name: "A source", link, checkedAt: null }, "place", saturdayNoon)).toEqual({ name: "A source" });
    const card = toCard({ ...base(), sources: [{ name: "A source", link }] }, saturdayNoon)!;
    const html = renderToStaticMarkup(<ul><ExploreCard card={card} defaultWhyOpen /></ul>);
    expect(html).toContain("Found on A source");
    expect(html).not.toContain("Open source");
    expect(html).not.toMatch(/href=/);
  });

  it("the fixture's javascript: and data: links are named as sources and never linked", () => {
    const html = drawCard("fx-a5", true);
    const { sheet } = parts(html);
    expect(sheet).toContain("Found on Made-up class list (fixture), checked 3h ago");
    expect(sheet).toContain("Found on Made-up flyer (fixture)");
    expect(count(sheet, "Open source")).toBe(1);
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("data:text");
    expect(JSON.stringify(fixtureCard("fx-a5"))).not.toMatch(/javascript:|data:text/);
    expect(ids(html, "href").every((h) => h.startsWith("https://example.com/"))).toBe(true);
  });

  it("http and https links are kept", () => {
    expect(toSource({ name: "A", link: "https://example.com/a" }, "place", saturdayNoon).href).toBe("https://example.com/a");
    expect(toSource({ name: "A", link: "http://example.com/a" }, "place", saturdayNoon).href).toBe("http://example.com/a");
  });
});

describe("failing and loading", () => {
  it("the source failing shows the notice the page uses today, and a way to try again", async () => {
    for (const read of [() => { throw new Error("down"); }, () => Promise.reject(new Error("down"))]) {
      const data = await loadExplore({ city: "nairobi", window: "tonight", where: "city", source: "web" }, saturdayNoon, read);
      expect(data).toEqual({ status: "failed" });
      const html = renderToStaticMarkup(<ExploreView s={s({ when: "tonight", kinds: ["outdoors"] })} data={data} now={saturdayNoon} />);
      const error = html.slice(html.indexOf('data-testid="explore-error"'));
      expect(error).toContain("We can&#x27;t reach our listings right now. Try again in a moment.");
      expect(error).toContain('role="alert"');
      expect(error).toMatch(/href="\/explore\?when=tonight&amp;kinds=outdoors"[^>]*>Try again/);
      // The switch and the chips are still there to move on with.
      expect(html).toContain('role="radiogroup"');
    }
  });

  it("the page shows the failing state when its read fails", async () => {
    vi.setSystemTime(saturdayNoon);
    vi.mocked(loadExplore).mockResolvedValueOnce({ status: "failed" });
    const html = renderToStaticMarkup(await ExplorePage({ searchParams: Promise.resolve({ when: "tonight" }) }));
    expect(html).toContain('data-testid="explore-error"');
  });

  it("loading state", () => {
    const html = renderToStaticMarkup(<ExploreLoading />);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('role="status"');
    // Found in a real browser: a paragraph inside a paragraph breaks the page when it loads.
    expect(html).not.toMatch(NESTED_P);
    expect("<p><span>a</span><p>b</p></p>").toMatch(NESTED_P);
    expect('<p>a</p><path d="1"></path><p class="x">b</p>').not.toMatch(NESTED_P);
  });

  it("no page state nests a paragraph in a paragraph", async () => {
    const pages = [await page({ when: "weekend" }), await page({ when: "weekend", view: "map" }), await page({ when: "day", date: "2026-12-15" }), await page({ when: "today" }, at(5, 18))];
    for (const p of [...pages.map((x) => x.html), drawCard("fx-a1", true)]) expect(NESTED_P.test(p)).toBe(false);
  });

  it("a weather line is shown only when the reply has one", async () => {
    const reply = fixtureReply({ city: "nairobi", window: "today", where: "city", source: "web" }, saturdayNoon);
    const data = await loadExplore({ city: "nairobi", window: "today", where: "city", source: "web" }, saturdayNoon, () => ({ ...reply, weather: "Dry afternoon, 24°. Weather: MET Norway" }));
    expect(renderToStaticMarkup(<ExploreView s={s({ when: "today" })} data={data} now={saturdayNoon} />)).toContain("Dry afternoon, 24°. Weather: MET Norway");
    expect((await page({ when: "today" })).html).not.toContain("Weather:");
  });
});
