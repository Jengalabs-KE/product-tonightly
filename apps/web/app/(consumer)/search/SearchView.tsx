// The search page body, shared by /search and /map: search bar, Right Now, category and tag chips,
// the filters form, then the results as a list or on the map. Chips are links and the filters a plain
// GET form, so it all works before (or without) JavaScript.
import Link from "next/link";
import { THING_KINDS } from "@tonightly/contracts";
import { Button, EmptyState, Notice, Text, TextField } from "@tonightly/ui-web";
import { ExploreMapLoader } from "@/src/consumer/components/ExploreMapLoader";
import { ChipLink } from "@/src/consumer/components/links";
import { launchAreas } from "@/src/consumer/lib/areas";
import { money } from "@/src/consumer/lib/format";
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
  const count = filterCount(s);
  const doing = s.kind === "activity";
  return (
    <div className="c-wrap" data-testid="search-page">
      <div className="c-toolbar">
        <Text variant="title-1" as="h1" style={{ overflowWrap: "anywhere" }}>{base === "/map" ? "Map" : s.q ? `"${s.q}"` : "Search"}</Text>
        <form action={base} method="get" className="c-searchrow" role="search">
          <TextField label="Search places, events and things to do" hideLabel icon="magnifying-glass" name="q" defaultValue={s.q} placeholder="Rooftop in Westlands, live music tonight..." maxLength={120} />
          <Hidden s={s} skip={["q"]} base={base} />
          <Button type="submit" size="sm" style={{ minHeight: 52 }}>Search</Button>
        </form>

        {doing ? (
          <nav className="tn-chips tn-chips-scroll" aria-label="Kinds of thing to do" data-testid="chips-things">
            <ChipLink href={go({ kind: null, thingKinds: [], free: false, maxHead: 0, group: 0, kids: false, age: null, setting: null })} selected size="sm">Things to do</ChipLink>
            {THING_KINDS.map((k) => (
              <ChipLink key={k.key} href={go({ thingKinds: toggle(s.thingKinds, k.key) })} selected={s.thingKinds.includes(k.key)} size="sm">{k.label}</ChipLink>
            ))}
          </nav>
        ) : (
          <>
            <nav className="tn-chips tn-chips-scroll" aria-label="Right now and kinds of place" data-testid="chips-category">
              <ChipLink href={go({ rightNow: !s.rightNow })} selected={s.rightNow} size="sm" icon="timer">Right Now</ChipLink>
              <ChipLink href={go({ kind: "activity", rightNow: false, categories: [], tags: [], openNow: false, maxPriceBand: 0, minRating: 0 })} selected={false} size="sm">Things to do</ChipLink>
              {CATEGORY_CHIPS.map((c) => (
                <ChipLink key={c.key} href={go({ categories: toggle(s.categories, c.key) })} selected={s.categories.includes(c.key)} size="sm">{c.label}</ChipLink>
              ))}
            </nav>
            <nav className="tn-chips tn-chips-scroll" aria-label="Tags" data-testid="chips-tags">
              {TAG_CHIPS.map((t) => (
                <ChipLink key={t.key} href={go({ tags: toggle(s.tags, t.key) })} selected={s.tags.includes(t.key)} size="sm">{t.label}</ChipLink>
              ))}
            </nav>
          </>
        )}
        <nav className="tn-chips tn-chips-scroll" aria-label="Area">
          <ChipLink href={go({ area: null })} selected={!s.area} size="sm" icon="map-pin">All of Nairobi</ChipLink>
          {launchAreas().map((a) => <ChipLink key={a.name} href={go({ area: a.name })} selected={s.area === a.name} size="sm">{a.name}</ChipLink>)}
        </nav>

        <details className="c-filters" data-testid="filters" open={count > 0 || undefined}>
          <summary>{count ? `Filters (${count})` : "Filters"}</summary>
          <form action={base} method="get" style={{ display: "grid", gap: "0.75rem", marginTop: "0.75rem" }}>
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
              <Link className="tn-btn tn-btn-ghost tn-btn-sm" href={go({ kind: doing ? "activity" : null, openNow: false, maxPriceBand: 0, minRating: 0, bookable: false, free: false, maxHead: 0, group: 0, kids: false, age: null, setting: null })}>Clear filters</Link>
            </div>
          </form>
        </details>

        {s.rightNow ? <div data-testid="right-now-note"><Text variant="caption" color="muted" as="p">Open by the hours we hold, within about 30 minutes of the {s.area ? s.area : "city centre"}. No live space info yet: call ahead for big groups.</Text></div> : null}
        {data.status === "ready" && data.understood.length ? <div data-testid="understood"><Text variant="caption" color="muted" as="p">Read as: {data.understood.join(", ")}</Text></div> : null}

        <div className="c-row-between">
          {/* A later screenful is told to a screen reader, as the count changes. */}
          <div data-testid="search-count" role="status">
            <Text variant="caption" color="muted" as="p">{countLine(s, data)}</Text>
          </div>
          <nav className="c-view" aria-label="View">
            <Link href={href(s, { view: "list" }, "/search")} aria-current={s.view === "list" ? "page" : undefined}>List</Link>
            <Link href={base === "/map" ? go({ view: "map" }) : href(s, { view: "map" }, "/search")} aria-current={s.view === "map" ? "page" : undefined}>Map</Link>
          </nav>
        </div>
      </div>

      <div style={{ marginTop: "1rem" }}>
        <h2 className="tn-sr">Results</h2>
        <Results s={s} data={data} base={base} seeAll={go({ rightNow: false })} first={go({ page: 1 })} />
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
    return <div data-testid="search-error"><Notice tone="warning">We can&apos;t reach search right now. Try again in a moment.</Notice><p><Link href={href(s, {}, base)}>Try again</Link></p></div>;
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
  const pins = pinned.map((c) => ({ id: c.id, name: c.title, href: c.href, meta: c.meta, lat: c.lat, lng: c.lng, kind: c.kind === "event" ? ("event" as const) : ("place" as const) }));
  return (
    <div data-testid="results-map">
      <ExploreMapLoader pins={pins} centre={centreFor(s)} />
      <h3 className="tn-sr">On the map</h3>
      <ul data-testid="map-pins" className="tn-sr">
        {pinned.map((c) => <li key={c.id} data-pin={c.id}><Link href={c.href}>{c.title}</Link></li>)}
      </ul>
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
    <li data-result={c.id} className="tn-card" style={{ padding: "0.75rem 1rem" }}>
      <Text variant="overline" color="muted" as="p">{c.kind === "event" ? "Event" : c.kind === "activity" ? "Thing to do" : "Place"}{c.status ? ` · ${c.status}` : ""}</Text>
      <Link href={c.href}><Text variant="title-3" as="h3">{c.title}</Text></Link>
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

