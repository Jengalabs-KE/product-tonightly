// The search page body, shared by /search and /map: the search field with the filters in it, one row of
// chips, then the results as a list or on the map. Chips are links and the filters a plain
// GET form, so it all works before (or without) JavaScript.
import Link from "next/link";
import { isMadeUpVenueName, MADE_UP_VENUE, THING_KINDS } from "@tonightly/contracts";
import { Button, EmptyState, Notice, Text } from "@tonightly/ui-web";
import { ExploreMapLoader } from "@/src/consumer/components/ExploreMapLoader";
import { FindControls } from "@/src/consumer/components/FindControls";
import { LoadError } from "@/src/consumer/components/LoadError";
import { MapList } from "@/src/consumer/components/MapList";
import { ChipLink } from "@/src/consumer/components/links";
import { launchAreas } from "@/src/consumer/lib/areas";
import { artVariant, joinMeta, money } from "@/src/consumer/lib/format";
import {
  CATEGORY_CHIPS, GROUP_SIZES, HEAD_PRICES, MAX_PAGE, PRICE_BANDS, RATINGS, TAG_CHIPS, centreFor, filterCount, href, splitForMap, toggle,
  type Card, type SearchState,
} from "./model";

export type Loaded =
  | { status: "blank" }
  | { status: "ready"; cards: Card[]; things: Card[]; hasMore: boolean; thingsCut?: boolean; understood: string[]; wordsNotMatched: boolean }
  | { status: "failed" };

/** The map with nothing picked: every place (see the map page). */
const ALL_ON_MAP = "/map?all=1";

export function SearchView({ s, data, base = "/search" }: { s: SearchState; data: Loaded; base?: "/search" | "/map" }) {
  // A bare /map turns Right Now on, so a link that means "nothing picked" says so in the address.
  // Any change of words, chips or filters starts again at the first screenful.
  const go = (change: Partial<SearchState>) => {
    const to = href(s, { page: 1, ...change }, base);
    return to === "/map" ? ALL_ON_MAP : to;
  };
  const count = filterCount(s) + s.tags.length;
  const doing = s.kind === "activity";
  const onMap = base === "/map" || s.view === "map";
  // What the list is: over it, or under the map, which starts high on a phone.
  const told = (
    <div className="c-told">
      {/* A later screenful is told to a screen reader, as the count changes. */}
      <div data-testid="search-count" role="status">
        <Text variant="caption" color="muted" as="p">{countLine(s, data)}</Text>
      </div>
      {/* Not over an error: then nothing is said to be open. */}
      {s.rightNow && data.status === "ready" ? <div data-testid="right-now-note"><Text variant="caption" color="muted" as="p">Open now where we hold the hours, near {s.area ?? "the city centre"}. Call ahead for big groups.</Text></div> : null}
      {data.status === "ready" && data.understood.length ? <div data-testid="understood"><Text variant="caption" color="muted" as="p">Read as: {data.understood.join(", ")}</Text></div> : null}
    </div>
  );
  return (
    <div className="c-wrap" data-testid="search-page">
      <FindControls
        map={onMap}
        title={base === "/map" ? "Map" : s.q ? `"${s.q}"` : "Search"}
        titleMore={base === "/map" ? ` of ${s.area ?? "Nairobi"}` : undefined}
        area={{ picked: s.area, all: go({ area: null }), links: launchAreas().map((a) => ({ name: a.name, href: go({ area: a.name }) })) }}
        view={onMap ? href(s, { view: "list" }, "/search") : href(s, { view: "map" }, "/search")}
        search={{ action: base, label: "Search places, events and things to do", placeholder: "Rooftop in Westlands, live music tonight...", q: s.q, maxLength: 120, hidden: <Hidden s={s} skip={["q"]} base={base} /> }}
        filters={{ count, panel: (
          <div className="c-filters">
            {doing ? null : (
              <nav aria-label="Tags" data-testid="chips-tags">
                <h2>What it has</h2>
                <div className="tn-chips">
                  {TAG_CHIPS.map((t) => <ChipLink key={t.key} href={go({ tags: toggle(s.tags, t.key) })} selected={s.tags.includes(t.key)} size="sm">{t.label}</ChipLink>)}
                </div>
              </nav>
            )}
          <form action={base} method="get">
            <Hidden s={s} skip={["kind", "openNow", "maxPriceBand", "minRating", "bookable", "free", "maxHead", "group", "kids", "age", "setting"]} base={base} />
            <label>Show{" "}
              <select name="kind" defaultValue={s.kind ?? ""}>
                <option value="">Everything</option>
                <option value="place">Places</option>
                <option value="event">Events</option>
                <option value="activity">Things to do</option>
              </select>
            </label>
            {doing ? <ThingFilters s={s} /> : (
              <>
                <label><input type="checkbox" name="open" value="1" defaultChecked={s.openNow} /> Open now</label>
                <label><input type="checkbox" name="book" value="1" defaultChecked={s.bookable} /> Can book on Plansy</label>
                <label>Price up to{" "}
                  <select name="price" defaultValue={s.maxPriceBand ? String(s.maxPriceBand) : ""}>
                    <option value="">Any</option>
                    {PRICE_BANDS.map((p) => <option key={p.band} value={p.band}>{p.label}</option>)}
                  </select>
                </label>
                <label>Plansy rating{" "}
                  <select name="rating" defaultValue={s.minRating ? String(s.minRating) : ""}>
                    <option value="">Any</option>
                    {RATINGS.map((r) => <option key={r.min} value={r.min}>{r.label}</option>)}
                  </select>
                </label>
              </>
            )}
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <Button type="submit" size="sm">Show results</Button>
              <Link className="tn-btn tn-btn-ghost tn-btn-sm" href={go({ kind: doing ? "activity" : null, tags: [], openNow: false, maxPriceBand: 0, minRating: 0, bookable: false, free: false, maxHead: 0, group: 0, kids: false, age: null, setting: null })}>Clear filters</Link>
            </div>
          </form>
          </div>
        ) }}
        chips={doing ? (
          <nav className="tn-chips tn-chips-scroll" aria-label="Kinds of thing to do" data-testid="chips-things">
            <ChipLink href={go({ kind: null, thingKinds: [], free: false, maxHead: 0, group: 0, kids: false, age: null, setting: null })} selected size="sm">Things to do</ChipLink>
            {THING_KINDS.map((k) => (
              <ChipLink key={k.key} href={go({ thingKinds: toggle(s.thingKinds, k.key) })} selected={s.thingKinds.includes(k.key)} size="sm">{k.label}</ChipLink>
            ))}
          </nav>
        ) : (
          <nav className="tn-chips tn-chips-scroll" aria-label="Right now and kinds of place" data-testid="chips-category">
            <ChipLink href={go({ rightNow: !s.rightNow })} selected={s.rightNow} size="sm" icon="timer">Right Now</ChipLink>
            <ChipLink href={go({ kind: "activity", rightNow: false, categories: [], tags: [], openNow: false, maxPriceBand: 0, minRating: 0 })} selected={false} size="sm">Things to do</ChipLink>
            {CATEGORY_CHIPS.map((c) => (
              <ChipLink key={c.key} href={go({ categories: toggle(s.categories, c.key) })} selected={s.categories.includes(c.key)} size="sm">{c.label}</ChipLink>
            ))}
          </nav>
        )}
      />
      {onMap ? null : told}

      <div style={{ marginTop: onMap ? "0.5rem" : "1rem" }}>
        <h2 className="tn-sr">Results</h2>
        <Results s={s} data={data} base={base} seeAll={go({ rightNow: false })} first={go({ page: 1 })} />
        {onMap ? told : null}
        <Pages s={s} data={data} to={(page) => go({ page })} />
      </div>
    </div>
  );
}

// The server drops some rows after it has taken a screenful (bars and clubs nobody asked for, hidden
// areas), so a screenful may be short or empty with more behind it. No place in the whole list is
// ever written: only how many are on this page, and whether the server says there is more.
function countLine(s: SearchState, data: Loaded): string {
  if (data.status !== "ready") return "";
  const n = data.cards.length + data.things.length;
  if (!n) return s.page > 1 || data.hasMore ? `Page ${s.page}: nothing to show` : "";
  if (s.page > 1) return `Page ${s.page}: ${n} ${n === 1 ? "result" : "results"}`;
  // Things to do come one screenful at most: a full one may have been cut, so the sum is not whole.
  const more = data.hasMore || data.thingsCut;
  return `${n}${more ? "+" : ""} ${n === 1 && !more ? "result" : "results"}`;
}

/** The way to the rest of a long list, and back. */
function Pages({ s, data, to }: { s: SearchState; data: Loaded; to: (page: number) => string }) {
  if (data.status !== "ready") return null;
  const more = data.hasMore && s.page < MAX_PAGE;
  // The server still has rows, but it skips no further: this list is cut, not over.
  const cut = data.hasMore && s.page >= MAX_PAGE;
  // Past the end, the way back to the first results is offered instead.
  const earlier = s.page > 1 && (data.hasMore || data.cards.length + data.things.length > 0);
  if (!more && !earlier && !cut) return null;
  return (
    <>
      {cut ? <div data-testid="search-cut" style={{ marginTop: "1rem" }}><Text variant="caption" color="muted" as="p">The list goes no further than this page. Narrow your search to see if there is more.</Text></div> : null}
      {more || earlier ? (
        <nav aria-label="More results" data-testid="search-pages" style={{ display: "flex", gap: "1.5rem", marginTop: "1rem" }}>
          {earlier ? <Link href={to(s.page - 1)} style={TAP}>Show earlier results</Link> : null}
          {more ? <Link href={to(s.page + 1)} style={TAP}>Show more results</Link> : null}
        </nav>
      ) : null}
    </>
  );
}

/** As tall to tap as the site's other controls. */
const TAP = { display: "inline-flex", alignItems: "center", minHeight: 44 } as const;

function Results({ s, data, base, seeAll, first }: { s: SearchState; data: Loaded; base: "/search" | "/map"; seeAll: string; first: string }) {
  if (data.status === "blank") {
    return <EmptyState kind="quiet-feed" title="What are you after?" body="Type a place, a dish or a vibe, or pick Right Now or a chip." />;
  }
  if (data.status === "failed") {
    return <div data-testid="search-error"><LoadError what={base === "/map" ? "the map" : "your search"} retry={href(s, {}, base)} /></div>;
  }
  if (!data.cards.length && !data.things.length) {
    // Nothing left on this screenful, but the server has more: say so; the links below lead on.
    if (data.hasMore) {
      return <div data-testid="search-page-empty"><Notice tone="plain">Nothing to show on this page.{s.page < MAX_PAGE ? " There may be more on the next one." : ""}</Notice></div>;
    }
    // An address past the end of the list: not "nothing matches".
    if (s.page > 1) return <div data-testid="search-past-end"><Notice tone="plain">There are no more results.</Notice><p><Link href={first}>Back to the first results</Link></p></div>;
    // Late in the day nothing may be open. With only Right Now on, the map stays and says so.
    const onlyRightNow = s.rightNow && !s.q && !s.categories.length && !s.tags.length && !s.openNow && !s.maxPriceBand && !s.minRating && !s.bookable;
    if (base === "/map" && onlyRightNow) {
      return (
        <div data-testid="map-nothing-open">
          <Notice tone="plain">Nothing we know is open right now.</Notice>
          <p><Link href={seeAll}>See all places</Link></p>
          <ResultsMap s={s} cards={[]} />
        </div>
      );
    }
    return <div data-testid="search-empty"><EmptyState kind="no-results" body="Try fewer chips or filters, or other words." /><p><Link href={base === "/map" ? ALL_ON_MAP : base}>Clear all</Link></p></div>;
  }
  return (
    <>
      {data.wordsNotMatched && data.cards.length ? <Notice tone="plain">Your words didn&apos;t match any place or event, so these fit your chips and filters.</Notice> : null}
      {/* Words that only things to do matched: they come first, above the stand-in places and events. */}
      {data.wordsNotMatched ? <Things things={data.things} /> : null}
      {!data.cards.length ? null : s.view === "map" ? <ResultsMap s={s} cards={data.cards} /> : (
        <ul className="c-list" data-testid="results-list" style={{ listStyle: "none", padding: 0, display: "grid", gap: "0.75rem" }}>
          {data.cards.map((c) => <ResultCard key={c.id} c={c} />)}
        </ul>
      )}
      {data.wordsNotMatched ? null : <Things things={data.things} />}
    </>
  );
}

/** Things to do that match the words, beside the places and events. */
function Things({ things }: { things: Card[] }) {
  if (!things.length) return null;
  return (
    <section data-testid="things-results">
      <Text variant="title-3" as="h2">Things to do</Text>
      <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: "0.75rem" }}>
        {things.map((c) => <ResultCard key={c.id} c={c} />)}
      </ul>
    </section>
  );
}

function ThingFilters({ s }: { s: SearchState }) {
  return (
    <>
      <label><input type="checkbox" name="free" value="1" defaultChecked={s.free} /> Free</label>
      <label>Most a head{" "}
        <select name="head" defaultValue={s.maxHead ? String(s.maxHead) : ""}>
          <option value="">Any</option>
          {HEAD_PRICES.map((p) => <option key={p} value={p}>{money(p * 100, "KES")}</option>)}
        </select>
      </label>
      <label>How many of you{" "}
        <select name="group" defaultValue={s.group ? String(s.group) : ""}>
          <option value="">Any</option>
          {GROUP_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <label><input type="checkbox" name="kids" value="1" defaultChecked={s.kids} /> Good with kids</label>
      <label>Youngest going (age){" "}
        <input type="number" name="age" min={0} max={99} defaultValue={s.age ?? ""} style={{ width: "5rem" }} />
      </label>
      <label>Indoor or outdoor{" "}
        <select name="setting" defaultValue={s.setting ?? ""}>
          <option value="">Either</option>
          <option value="indoor">Indoor</option>
          <option value="outdoor">Outdoor</option>
        </select>
      </label>
      <label><input type="checkbox" name="book" value="1" defaultChecked={s.bookable} /> Can be booked</label>
    </>
  );
}

/** The map view: the same results as the list, as pins; anything with no exact spot is listed under it. */
export function ResultsMap({ s, cards }: { s: SearchState; cards: Card[] }) {
  const { pinned, offMap } = splitForMap(cards);
  const pins = pinned.map((c) => ({ id: c.id, name: c.title, href: c.href, meta: c.meta, lat: c.lat, lng: c.lng, kind: c.kind === "event" ? ("event" as const) : ("place" as const), note: joinMeta([c.status, ...c.flags, c.kind === "place" && isMadeUpVenueName(c.title) && MADE_UP_VENUE]) || null, art: c.art, artVariant: artVariant(c.id) }));
  return (
    <div data-testid="results-map">
      <ExploreMapLoader pins={pins} centre={centreFor(s)} />
      <MapList pins={pins} />
      {offMap.length ? (
        <>
          <Text variant="caption" color="muted" as="p">Not on the map (no exact spot yet)</Text>
          <ul data-testid="off-map" style={{ listStyle: "none", padding: 0, display: "grid", gap: "0.75rem" }}>
            {offMap.map((c) => <ResultCard key={c.id} c={c} />)}
          </ul>
        </>
      ) : null}
    </div>
  );
}

function ResultCard({ c }: { c: Card }) {
  return (
    <li data-result={c.id} className="tn-card c-result">
      <Text variant="overline" color="muted" as="p">{c.kind === "event" ? "Event" : c.kind === "activity" ? "Thing to do" : "Place"}{c.status ? ` · ${c.status}` : ""}</Text>
      <Text variant="title-3" as="h3"><Link href={c.href} className="tn-stretch">{c.title}</Link></Text>
      {c.meta ? <Text variant="caption" color="muted" as="p">{c.meta}</Text> : null}
      {c.flags.length ? <Text variant="caption" as="p">{c.flags.join(" · ")}</Text> : null}
      <Text variant="caption" color="muted" as="p">{c.proof}</Text>
    </li>
  );
}

type Field = "q" | "kind" | "openNow" | "maxPriceBand" | "minRating" | "bookable" | "free" | "maxHead" | "group" | "kids" | "age" | "setting";

/** The rest of the search, carried by a form that changes only some of it. */
function Hidden({ s, skip, base }: { s: SearchState; skip: Field[]; base: string }) {
  const keep: Array<[string, string]> = [];
  const add = (field: Field | null, name: string, v: string | false | null | undefined) => {
    if (v && !(field && skip.includes(field))) keep.push([name, v]);
  };
  add("q", "q", s.q);
  add(null, "now", s.rightNow && "1");
  add(null, "cat", s.categories.join(","));
  add(null, "tags", s.tags.join(","));
  add("kind", "kind", s.kind);
  add("openNow", "open", s.openNow && "1");
  add("maxPriceBand", "price", s.maxPriceBand ? String(s.maxPriceBand) : null);
  add("minRating", "rating", s.minRating ? String(s.minRating) : null);
  add("bookable", "book", s.bookable && "1");
  add(null, "do", s.thingKinds.join(","));
  add("free", "free", s.free && "1");
  add("maxHead", "head", s.maxHead ? String(s.maxHead) : null);
  add("group", "group", s.group ? String(s.group) : null);
  add("kids", "kids", s.kids && "1");
  add("age", "age", s.age !== null ? String(s.age) : null);
  add("setting", "setting", s.setting);
  add(null, "area", s.area);
  add(null, "view", base === "/search" && s.view === "map" && "map");
  return <>{keep.map(([n, v]) => <input key={n} type="hidden" name={n} value={v} />)}</>;
}

