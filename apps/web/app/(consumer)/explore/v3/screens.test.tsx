// The v3 Explore screens (pb3b), drawn on made-up data with a fixed clock. Each screen is one HTML snapshot
// (light and dark share the markup; the colours follow <html data-theme> in explore-theme.css) and the data
// rules are checked on the markup: rounded counts, checked dates, stale wording, no distance before consent,
// offline rows without open status, the credit on the map.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/src/consumer/components/ExploreMapLoader", () => ({ ExploreMapLoader: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));

const S = await import("./ExploreScreens");
const { SCREEN_VIEW, leaveHref } = await import("./ExploreV3");
const { EXPLORE_NOW, EXPLORE_PLACES } = await import("@tonightly/contracts");

const NOW = new Date(EXPLORE_NOW);
const base = { go: () => undefined, now: NOW, area: "Westlands", chips: [] as string[], located: false };
const saved = (n: string) => new URL(`../__snapshots__/explore-v3-${n}.html`, import.meta.url).pathname;
const draw = (el: React.ReactElement) => renderToStaticMarkup(el);
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");

describe("snapshots", () => {
  const cases: Array<[string, React.ReactElement]> = [
    ["home", <S.ExploreHome key="a" {...base} />],
    ["filtered", <S.ExploreFiltered key="a" {...base} chips={["Open now", "Live music"]} />],
    ["area-westlands", <S.ExploreArea key="a" {...base} />],
    ["map", <S.ExploreMap key="a" {...base} />],
    ["map-pin", <S.ExploreMapPin key="a" {...base} pin="p-sky" />],
    ["empty", <S.ExploreEmpty key="a" {...base} area="Karen" chips={["Open now", "Live music"]} />],
    ["map-empty", <S.ExploreMapEmpty key="a" {...base} area="Karen" chips={["Open now", "Live music"]} />],
    ["offline", <S.ExploreOffline key="a" {...base} />],
    ["map-offline", <S.ExploreMapOffline key="a" {...base} />],
    ["error", <S.ExploreError key="a" {...base} area="Kilimani" />],
    ["low-data", <S.ExploreLowData key="a" {...base} />],
    ["loading", <S.ExploreLoading key="a" />],
    ["stale-row", <S.ExploreMapPin key="a" {...base} pin="p-old" />],
    ["located", <S.ExploreArea key="a" {...base} located />],
    ["search", <S.ExploreSearch key="a" {...base} q="rooftop" />],
    ["search-empty", <S.ExploreSearchEmpty key="a" {...base} q="zzzz" />],
    ["filters", <S.ExploreFilters key="a" {...base} chips={["Rooftop"]} />],
    ["location-consent", <S.LocationConsent key="a" {...base} />],
  ];
  for (const [name, el] of cases) it(name, async () => { await expect(draw(el)).toMatchFileSnapshot(saved(name)); });
});

describe("data rules on the screens", () => {
  it("counts are rounded down on the home", () => {
    const t = text(draw(<S.ExploreHome {...base} />));
    expect(t).toContain("240+ places"); // 243 places
    expect(t).toContain("30+ open now"); // 34
    expect(t).toContain("34 open in Westlands".replace("34", "30+"));
    expect(t).not.toMatch(/\b243\b|\b34 /);
    expect(t).toContain("Counts are rounded down. Places refresh every week.");
  });
  it("every row shows a checked date; a stale one is amber and says Usually open", () => {
    const html = draw(<S.ExploreArea {...base} />);
    expect(html.split('data-testid="checked"').length - 1).toBe(EXPLORE_PLACES.filter((p) => p.area === "Westlands").length);
    const stale = draw(<S.ExploreMapPin {...base} pin="p-old" />);
    expect(text(stale)).toContain("Usually open till 11pm");
    expect(text(stale)).not.toMatch(/\bOpen till/);
    expect(stale).toContain("var(--warning)");
    expect(draw(<S.ExploreMapPin {...base} pin="p-sky" />)).not.toContain("var(--warning)");
  });
  it("no distance until location is allowed, then distances", () => {
    expect(text(draw(<S.ExploreArea {...base} />))).not.toMatch(/\d(\.\d)? km|\d+ m\b/);
    expect(text(draw(<S.ExploreArea {...base} located />))).toMatch(/1\.2 km/);
    expect(text(draw(<S.ExploreMapPin {...base} pin="p-sky" />))).toContain("Westlands");
    expect(text(draw(<S.ExploreMapPin {...base} pin="p-sky" located />))).toContain("1.2 km");
  });
  it("offline rows have a saved time and no open status", () => {
    for (const el of [<S.ExploreOffline {...base} />, <S.ExploreMapOffline {...base} />]) {
      const t = text(draw(el));
      expect(t).toContain("Saved at 5:12pm · checked 8 Dec");
      expect(t).not.toMatch(/\bOpen (till|now)|Usually open/);
    }
    expect(text(draw(<S.ExploreMapOffline {...base} />))).toContain("Try again");
  });
  it("the empty state's pointer comes from data and hides when no area matches", () => {
    const t = text(draw(<S.ExploreEmpty {...base} area="Karen" chips={["Open now", "Live music"]} />));
    expect(t).toContain("Nothing open with live music in Karen now");
    expect(t).toContain("Westlands has 2 places with live music open now.");
    for (const b of ['Drop "Open now"', "Show Westlands", "See it on the map"]) expect(t.replace(/&quot;/g, '"')).toContain(b);
    expect(text(draw(<S.ExploreMapEmpty {...base} area="Karen" chips={["Live music"]} />))).toContain("No pins in Karen");
  });
  it("the error screen shows nothing made up", () => {
    const html = draw(<S.ExploreError {...base} area="Kilimani" />);
    expect(text(html)).toContain("Kilimani didn't load");
    expect(html).not.toContain('data-testid="place-row"');
    expect(text(html)).toContain("Back to all areas");
  });
  it("low data: a callout, icon tiles and no photos on rows", () => {
    const html = draw(<S.ExploreLowData {...base} />);
    expect(text(html)).toContain("Low data is on. Photos load when you tap them.");
    expect(html).not.toContain("data:image/svg");
  });
  it("one filled button per screen at most; the consent screen has Not now", () => {
    for (const [, View] of Object.entries(SCREEN_VIEW)) {
      const html = draw(<View {...base} pin="p-sky" />);
      expect((html.match(/class="btn(?! tinted| plain)[^"]*"/g) ?? []).length).toBeLessThanOrEqual(1);
    }
    expect(text(draw(<S.LocationConsent {...base} />))).toContain("Not now");
  });
  it("the map screens carry the credit", () => {
    for (const el of [<S.ExploreMap {...base} />, <S.ExploreMapPin {...base} pin="p-sky" />, <S.ExploreMapEmpty {...base} chips={[]} />]) expect(text(draw(el))).toContain("© OpenStreetMap contributors");
  });
  it("no person's name appears: fixtures hold places only", () => {
    expect(JSON.stringify(EXPLORE_PLACES)).not.toMatch(/@|\+254|handle/);
  });
});

describe("chips filter, and empty results route to the empty state", () => {
  it("a chip narrows the list and sorts by match", () => {
    const html = draw(<S.ExploreFiltered {...base} chips={["Live music"]} />);
    expect(html.split('data-testid="place-row"').length - 1).toBe(2);
    expect(text(html)).toContain("2 places · best match first");
    expect(html.indexOf("Skyline Terrace")).toBeLessThan(html.indexOf("Blue Door Jazz"));
  });
  it("unknown hours come after places with known hours", () => {
    const html = draw(<S.ExploreArea {...base} />);
    expect(html.indexOf("Corner Stop")).toBeGreaterThan(html.indexOf("Old Mill Bistro"));
  });
  it("an area with nothing for the chips shows the empty state, not a blank list", () => {
    const html = draw(<S.ExploreArea {...base} area="Karen" chips={["Live music"]} />);
    expect(html).toContain('data-testid="explore-empty"');
    expect(text(html)).toContain("Nothing open with live music in Karen now");
  });
  it("an area with no places at all shows the empty state too", () => {
    expect(draw(<S.ExploreArea {...base} area="CBD" />)).toContain('data-testid="explore-empty"');
  });
  it("the pointer names the chips that are on, and hides when no area matches", () => {
    expect(text(draw(<S.ExploreEmpty {...base} area="Karen" chips={["Rooftop"]} />))).toContain("Westlands has 1 place with rooftop open now.");
    expect(text(draw(<S.ExploreEmpty {...base} area="Karen" chips={["Choma", "Rooftop"]} />))).not.toContain(" has ");
    expect(text(draw(<S.ExploreEmpty {...base} area="Karen" chips={["Open now"]} />))).toContain("Nothing open in Karen now");
  });
  it("the map with nothing to show is the empty map", () => {
    expect(draw(<S.ExploreMap {...base} area="Karen" chips={["Live music"]} />)).toContain('data-testid="explore-map-empty"');
  });
  it("map chips show as selected", () => {
    expect(draw(<S.ExploreMap {...base} chips={["Rooftop"]} />)).toMatch(/aria-pressed="true"[^>]*>(<[^>]+>)*<span>Rooftop/);
  });
  it("place art keeps its Stand-in art label", () => {
    expect(draw(<S.ExploreArea {...base} />)).toContain('alt="Stand-in art"');
  });
  it("low data uses icon tiles on every list screen", () => {
    for (const el of [<S.ExploreArea {...base} lowData />, <S.ExploreFiltered {...base} chips={["Open now"]} lowData />]) expect(draw(el)).not.toContain("data:image/svg");
  });
});

describe("filters sheet, shelves, search", () => {
  it("the home shows the shelves, one tag per card", () => {
    const html = draw(<S.ExploreHome {...base} />);
    const t = text(html);
    for (const h of ["Trending places and events", "Picks for your taste", "This weekend"]) expect(t).toContain(h);
    expect(t).toContain("Up 3x this week");
    expect(t).toContain("You said: chill and green");
  });
  it("the Filters chip opens the sheet; the sheet marks chosen rows and has one filled button", () => {
    const html = draw(<S.ExploreFilters {...base} chips={["Rooftop", "Open now"]} />);
    expect((html.match(/class="tick"/g) ?? []).length).toBe(2);
    expect((html.match(/class="btn(?! tinted| plain)[^"]*"/g) ?? []).length).toBe(1);
    expect(text(html)).toContain("Show results");
    expect(text(html)).toContain("Clear all");
  });
  it("search draws a form, the words it understood as removable chips, places and Also", () => {
    const html = draw(<S.ExploreSearch {...base} q="rooftop" />);
    expect(html).toContain('action="/explore"');
    expect(html).toContain('name="q"');
    const t = text(html);
    expect(html).toContain('aria-label="Looking for"');
    expect(t).toContain("Skyline Terrace");
    expect(t).toContain("Cancel");
    expect(t).toContain("Showing going-out places only.");
  });
  it("the search form carries area, chips, location and low data, and Cancel is a plain link", () => {
    const html = draw(<S.ExploreSearch {...base} area="Karen" chips={["Rooftop"]} located lowData q="x" />);
    for (const n of ['name="area" value="Karen"', 'name="chips" value="Rooftop"', 'name="lowdata" value="1"']) expect(html).toContain(n);
    expect(html).toMatch(/<a class="btn plain sm" href="\/explore"/);
    expect(html).not.toContain('name="located"'); // location is never carried in an address
  });
  it("a search with no match says so, with the words it did not match", () => {
    const t = text(draw(<S.ExploreSearchEmpty {...base} q="zzzz" />));
    expect(t).toContain("No going-out places match");
    expect(t).toContain("zzzz");
  });
});

describe("leaving Explore", () => {
  it("the place page and the Me setting are other pages", () => {
    expect(leaveHref({ screen: "place", area: "Westlands", chips: [], located: false, lowData: false, pin: "p-sky" })).toBe("/places/p-sky");
    expect(leaveHref({ screen: "me-low-data", area: "Westlands", chips: [], located: false, lowData: true })).toBe("/me");
    expect(leaveHref({ screen: "explore", area: "Westlands", chips: [], located: false, lowData: false })).toBeNull();
  });

  it("low data: the map waits for a tap (with the credit and the list still there); off, it draws at once", () => {
    const wait = draw(<S.ExploreMap {...base} lowData />);
    expect(wait).toContain('data-testid="map-wait"');
    expect(text(wait)).toContain("Low data is on. The map loads when you tap it.");
    expect(text(wait)).toMatch(/places open now/);
    expect(draw(<S.ExploreMap {...base} />)).not.toContain("map-wait");
    expect(draw(<S.ExploreMapPin {...base} pin="p-sky" lowData />)).toContain("map-wait");
  });

  it("the one switch (lowSwitch) makes the map wait and rows icons, but never writes ?lowdata=1 into a pin link", () => {
    const html = draw(<S.ExploreMap {...base} lowSwitch />);
    expect(html).toContain("map-wait");
    expect(html).not.toContain("lowdata");
    expect(draw(<S.ExploreArea {...base} lowSwitch />)).toBe(draw(<S.ExploreArea {...base} lowData />));
    expect(draw(<S.ExploreMapEmpty {...base} area="Karen" chips={["Open now", "Live music"]} lowSwitch />)).toContain("map-wait");
  });

  it("map pins keep where the person came from, so Back from a pin still finds it", () => {
    const west = EXPLORE_PLACES.filter((p) => p.area === "Westlands");
    const pins = S.pinsOf(west, { area: "Westlands", chips: [], located: false, from: "explore-area" });
    expect(pins.length).toBeGreaterThan(0);
    for (const p of pins) expect(p.href).toContain("from=explore-area");
    expect(S.pinsOf(west, { area: "Westlands", chips: [], located: false })[0]!.href).not.toContain("from=");
  });

  it("T25: events that have not started are on the shelves; one that has started is not", () => {
    const html = text(draw(<S.ExploreHome {...base} />));
    expect(html).toContain("Live music night at Blue Door");
    expect(html).toContain("Today 9:00 pm");
    expect(html).toContain("Sunday choma brunch");
    expect(html).toContain("Sun 20 Dec, 11:00 am");
    expect(html).not.toContain("Rooftop sundowner");   // started at 9am
    expect(text(draw(<S.ExploreHome {...base} now={new Date("2026-12-14T22:00:00+03:00")} />))).not.toContain("Live music night at Blue Door");
  });

  it("events are rounded-square pins on the map, only the ones that have not started, at places in view", () => {
    const west = EXPLORE_PLACES.filter((p) => p.area === "Westlands");
    const pins = S.pinsOf(west, { area: "Westlands", chips: [], located: false }, NOW);
    const ev = pins.filter((p) => p.kind === "event");
    expect(ev.map((p) => p.id)).toEqual(["ev-jazz", "ev-brunch"]);   // ev-sunset started at 9am: gone
    expect(ev[0]!.href).toBe("/events/ev-jazz");
    expect(pins.filter((p) => p.kind !== "event").length).toBe(west.filter((p) => ["p-sky", "p-acacia", "p-jazz", "p-old", "p-nohrs"].includes(p.id)).length);
    expect(S.pinsOf(EXPLORE_PLACES.filter((p) => p.area === "Karen"), { area: "Karen", chips: [], located: false }, NOW).some((p) => p.kind === "event")).toBe(false);
    expect(S.pinsOf(west, { area: "Westlands", chips: [], located: false }).some((p) => p.kind === "event")).toBe(false);
  });

  it("search: Show everyday places is a button under the results and a switch row on the empty search", () => {
    expect(text(draw(<S.ExploreSearch {...base} q="rooftop" />))).toContain("Show everyday places too");
    expect(text(draw(<S.ExploreSearch {...base} q="rooftop" everyday />))).toContain("Hide everyday places");
    expect(text(draw(<S.ExploreSearch {...base} q="pharmacy" everyday />))).toContain("Westlands Pharmacy");
    expect(text(draw(<S.ExploreSearch {...base} q="pharmacy" />))).not.toContain("Westlands Pharmacy");
    const empty = draw(<S.ExploreSearchEmpty {...base} q="pharmacy" />);
    expect(empty).toContain('role="switch"');
    expect(empty).toContain('aria-checked="false"');
    expect(draw(<S.ExploreSearch {...base} q="x" everyday />)).toContain('name="everyday"');
  });
});
