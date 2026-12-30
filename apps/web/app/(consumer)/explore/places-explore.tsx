// Explore as it is today (screens 10, 11, 13): search by name, kinds, area, filters, list or map.
// This is the body /explore renders while the new Explore is switched off (page.tsx);
// places-explore.test.tsx holds its markup.
import type { Metadata } from "next";
import { EmptyState, Text } from "@tonightly/ui-web";
import { PlaceTile } from "@/src/consumer/components/cards";
import { ExploreMapLoader } from "@/src/consumer/components/ExploreMapLoader";
import { FindControls } from "@/src/consumer/components/FindControls";
import { LoadError } from "@/src/consumer/components/LoadError";
import { MapList } from "@/src/consumer/components/MapList";
import { ShowMore } from "@/src/consumer/components/ShowMore";
import { ButtonLink, ChipLink } from "@/src/consumer/components/links";
import { isMadeUpVenueName, MADE_UP_VENUE, VIBE_TAGS } from "@tonightly/contracts";
import { anyChip, chipCount, chipFields, chipQuery, fromRanked, NO_CHIPS, parseChips, QUICK_CHIPS, toggled, type ChipPlace } from "./chips";
import { areaByName, areaNameAt, launchAreas } from "@/src/consumer/lib/areas";
import { DEFAULT_CITY } from "@/src/consumer/lib/config";
import { artFor, artVariant, categoryName, joinMeta, kindLabel, placeHref, priceLine } from "@/src/consumer/lib/format";
import { orUnavailable, serverApi } from "@/src/consumer/lib/server-api";
import { trendingNow } from "./trending";
import { TrendingSection } from "./TrendingSection";
import { ThingsToDo, thingsToDo } from "./ThingsToDo";
import "./places.css";

// "other" is the Everyday filter (shops, offices, clinics): off unless picked, so "All" is going-out places.
const CATEGORIES = ["food", "family", "culture", "hospitality", "wellness", "business", "drinks", "nightlife", "other"];
// The quick chips (pt26) ride along in every link, so a reload or a shared link keeps them.
type SP = { q?: string; category?: string; area?: string; view?: string; trend?: string; n?: string } & Partial<ReturnType<typeof chipFields>>;
export type RawSP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
function clean(raw: RawSP): SP {
  return { q: one(raw.q), category: one(raw.category), area: one(raw.area), view: one(raw.view), trend: one(raw.trend), n: shownOf(one(raw.n)) > STEP ? String(shownOf(one(raw.n))) : undefined, ...chipFields(parseChips(raw)) };
}

export function placesMetadata(raw: RawSP): Metadata {
  const sp = clean(raw);
  const category = sp.category && CATEGORIES.includes(sp.category) ? sp.category : undefined;
  const area = sp.area ? areaByName(sp.area) : null;
  const parts = [category ? categoryName(category) : null, area ? `in ${area.name}` : null].filter(Boolean);
  // Kind and area pages are useful local landing pages: each is its own canonical. Searches are not indexed.
  const canonical = href({ category, area: area?.name }, {});
  return {
    title: parts.length ? `${parts.join(" ")}, Nairobi` : "Explore Nairobi",
    description: `${parts.length ? `${parts.join(" ")}, Nairobi` : "Every place in Nairobi"}, each with its source. Search by name, kind of place and area.`,
    alternates: { canonical },
    // Everyday places are not what this site offers, and chipped pages are filtered views: reachable, not indexed.
    robots: sp.q || sp.view || sp.trend || anyChip(parseChips(raw)) || category === "other" ? { index: false, follow: true } : undefined,
  };
}

/** How many cards the list draws at once, and how many each "Show more" adds. */
const STEP = 12;
const MOST = 48;
/** The number in the address, in whole steps: 12, 24, 36 or 48. */
export function shownOf(n: string | undefined): number {
  const v = Number(n);
  return Number.isInteger(v) && v > STEP ? Math.min(MOST, Math.ceil(v / STEP) * STEP) : STEP;
}

/** What to know before going, for the card on the map. */
const pinNote = (status: string): string | null => ({ unverified: "Unconfirmed", closed_temporarily: "Closed for now", closed_permanently: "Closed for good", opening_soon: "Opening soon" })[status] ?? null;

/** Any other pick starts again at the first dozen. */
function href(sp: SP, change: Partial<SP>): string {
  const next = { ...sp, n: undefined, ...change };
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(next)) if (v) qs.set(k, v);
  const s = qs.toString();
  return s ? `/explore?${s}` : "/explore";
}

export async function PlacesExplore({ raw }: { raw: RawSP }) {
  const sp = clean(raw);
  const q = sp.q?.trim().slice(0, 80) ?? "";
  const category = sp.category && CATEGORIES.includes(sp.category) ? sp.category : undefined;
  const area = sp.area ? areaByName(sp.area) : null;
  const centre = area?.centre ?? DEFAULT_CITY.centre;
  const view = sp.view === "map" ? "map" : "list";
  const chips = parseChips(raw);
  const chipped = anyChip(chips);
  const onMap = view === "map";
  // Asked for alongside the places, on the unfiltered list only, and drawn with them: nothing lands late and moves the page.
  const front = !q && !category && !area && !chipped && !onMap;
  const asked = front ? thingsToDo() : [];
  const trend = front ? trendingNow(serverApi(), DEFAULT_CITY.slug, sp.trend) : null;
  const { value, failed } = chipped
    // A chip on: the server filters every place (GET /search), not just this page of results.
    ? await orUnavailable(
      serverApi().call("search", { query: chipQuery({ chips, q, category, centre, areaPicked: !!area, city: DEFAULT_CITY.slug }) })
        .then((r) => ({ places: r.results.map(fromRanked).filter((p): p is ChipPlace => p !== null) })),
      { places: [] as ChipPlace[] },
    )
    : await orUnavailable(
      serverApi().call("searchPlaces", {
        // The server returns going-out places unless category is "other" (Everyday).
        query: { q: q.length >= 2 ? q : undefined, category, near: `${centre.lat},${centre.lng}`, radiusM: area ? 3000 : q ? 50_000 : 12_000, limit: MOST },
      }),
      { places: [] },
    );
  const [things, trending] = await Promise.all([asked, trend]);
  // The server leaves everyday places out unless Everyday is picked, so the page only hides closed-for-good places.
  const places = value.places.filter((p) => p.status !== "closed_permanently" || q.length >= 2);
  const noChips = href(sp, chipFields(NO_CHIPS));
  // A full answer means there are more, also when a closed place was then left off the list.
  const full = value.places.length >= MOST;
  const withArea = places.map((p) => ({ p, area: areaNameAt(p.location) }));
  const pins = withArea.map(({ p, area: a }) => ({ id: p.id, name: p.name, href: placeHref(p), meta: joinMeta([kindLabel(p.category, p.subcategory), a, priceLine(p)]), lat: p.location.lat, lng: p.location.lng, note: joinMeta([pinNote(p.status), isMadeUpVenueName(p.name) && MADE_UP_VENUE]) || null, art: artFor(p.category, p.subcategory), artVariant: artVariant(p.id) }));
  const shown = shownOf(sp.n);
  const count = chipped
    ? `${places.length}${full ? "+ places match" : places.length === 1 ? " place matches" : " places match"}, best first`
    : `${places.length}${full ? "+" : ""} ${places.length === 1 && !full ? "place" : "places"}, nearest ${area ? `to ${area.name}` : "to the centre"} first`;

  return (
    <div className="c-wrap">
      <FindControls
        map={onMap}
        title={q ? `"${q}"` : category ? categoryName(category) : "Everything"}
        titleMore={q ? undefined : ` in ${area ? area.name : "Nairobi"}`}
        area={{ picked: area?.name ?? null, all: href(sp, { area: undefined }), links: launchAreas().map((a) => ({ name: a.name, href: href(sp, { area: a.name }) })) }}
        view={href(sp, { view: onMap ? undefined : "map" })}
        search={{
          action: "/explore", label: "Search places by name", placeholder: "Search places by name", q, maxLength: 80,
          hidden: (
            <>
              {category ? <input type="hidden" name="category" value={category} /> : null}
              {sp.area ? <input type="hidden" name="area" value={sp.area} /> : null}
              {onMap ? <input type="hidden" name="view" value="map" /> : null}
              {Object.entries(chipFields(chips)).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
            </>
          ),
        }}
        filters={{ count: chipCount(chips), panel: (
          <div className="c-filters">
            <nav aria-label="Quick filters" data-testid="quick-chips">
              <h2>Good to know</h2>
              <div className="tn-chips">
                {QUICK_CHIPS.filter((c) => c.key !== "open").map((c) => <ChipLink key={c.key} href={href(sp, chipFields(toggled(chips, c.key)))} selected={chips[c.key]} size="sm">{c.key === "near" ? `${c.label} of ${area ? area.name : "the centre"}` : c.label}</ChipLink>)}
              </div>
            </nav>
            <nav aria-label="Vibe">
              <h2>Vibe</h2>
              <div className="tn-chips">
                {VIBE_TAGS.map((v) => <ChipLink key={v.slug} href={href(sp, chipFields(toggled(chips, { vibe: v.slug })))} selected={chips.vibes.includes(v.slug)} size="sm">{v.label}</ChipLink>)}
              </div>
            </nav>
            {chipped ? <ButtonLink href={noChips} variant="secondary" size="sm" icon="x">{`Clear ${chipCount(chips) === 1 ? "filter" : "filters"}`}</ButtonLink> : null}
          </div>
        ) }}
        chips={(
          <nav className="tn-chips tn-chips-scroll" aria-label="Kind of place">
            <ChipLink href={href(sp, { category: undefined })} selected={!category} size="sm">All</ChipLink>
            {CATEGORIES.map((c) => <ChipLink key={c} href={href(sp, { category: c })} selected={category === c} size="sm">{categoryName(c)}</ChipLink>)}
            <ChipLink href={href(sp, chipFields(toggled(chips, "open")))} selected={chips.open} size="sm" icon="clock">Open now</ChipLink>
          </nav>
        )}
      />
      {trending && !failed ? <TrendingSection data={trending.data} only={trending.only} hrefFor={(k) => href(sp, { trend: k === "event" ? undefined : k })} /> : null}
      <ThingsToDo things={things} />
      <div style={{ marginTop: onMap ? "0.5rem" : "1rem" }}>
        <h2 className="tn-sr">Results</h2>
        {places.length && !onMap ? <Text variant="caption" color="muted" as="p" style={{ marginBottom: "0.75rem" }}>{count}</Text> : null}
        {failed ? (
          <LoadError what="the places" retry={href(sp, {})} />
        ) : !places.length && chipped ? (
          <div data-testid="chips-empty">
            <EmptyState kind="no-results" title="Nothing matches all of that." body="Try dropping a filter, or clear them all in one tap." />
            <div className="c-mini-actions" style={{ justifyContent: "center" }}>
              <ButtonLink href={noChips} size="sm" icon="x">Clear filters</ButtonLink>
            </div>
          </div>
        ) : !places.length ? (
          <EmptyState kind="no-results" body={q ? "Try another spelling, or drop a filter." : "Try dropping one filter."} />
        ) : onMap ? (
          <>
            <ExploreMapLoader pins={pins} centre={centre} />
            <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.5rem" }}>{count}</Text>
            <MapList pins={pins} />
          </>
        ) : (
          <>
            <div className="c-grid c-places">{withArea.slice(0, shown).map(({ p, area: a }) => <PlaceTile key={p.id} place={p} area={a} />)}</div>
            {places.length > STEP ? <ShowMore href={shown < places.length ? href(sp, { n: String(shown + STEP) }) : null} shown={Math.min(shown, places.length)} of={`${places.length}${full ? "+" : ""}`} /> : null}
            {shown >= places.length && full ? (
              <Text variant="caption" color="muted" as="p" style={{ marginTop: "1rem" }}>These are the first {places.length}. Pick {area && category ? "another area or kind of place" : area ? "a kind of place" : category ? "an area" : "an area or a kind of place"} to see others.</Text>
            ) : null}
          </>
        )}
        {/* Said where the list is, not above it: "All" leaves these two out, and their own chips bring them. */}
        {places.length && !category && !q && !chipped ? <Text variant="caption" color="muted" as="p" style={{ marginTop: "1rem" }}>Bars and nightlife have their own filters.</Text> : null}
      </div>
    </div>
  );
}
