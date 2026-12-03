// Explore. Two pages behind one address, chosen by a server setting (exploreSource() in lib/config.ts):
// - unset (the default): the place search /explore has always been (places-explore.tsx), unchanged;
// - "fixtures": the new Explore (time switch, kinds, list or map, why lines and sources) on a fixture
//   reply, read through loadExplore(), until the real Explore route exists.
import type { Metadata } from "next";
<<<<<<< HEAD
import Link from "next/link";
import { Suspense } from "react";
import { Button, EmptyState, Notice, Text, TextField } from "@tonightly/ui-web";
import { PlaceTile } from "@/src/consumer/components/cards";
import { ExploreMapLoader } from "@/src/consumer/components/ExploreMapLoader";
import { ChipLink } from "@/src/consumer/components/links";
import { areaByName, areaNameAt, launchAreas } from "@/src/consumer/lib/areas";
import { DEFAULT_CITY } from "@/src/consumer/lib/config";
import { categoryName, joinMeta, kindLabel, placeHref, priceLine } from "@/src/consumer/lib/format";
import { orUnavailable, serverApi } from "@/src/consumer/lib/server-api";
import { loadTrending, trendKind, type TrendKind } from "./trending";
import { TrendingLoading, TrendingSection } from "./TrendingSection";

export const revalidate = 300;

const CATEGORIES = ["food", "drinks", "nightlife", "culture", "family", "hospitality", "wellness", "business"];
type SP = { q?: string; category?: string; area?: string; view?: string; trend?: string };
type RawSP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
function clean(raw: RawSP): SP {
  return { q: one(raw.q), category: one(raw.category), area: one(raw.area), view: one(raw.view), trend: one(raw.trend) };
}

=======
import { exploreSource } from "@/src/consumer/lib/config";
import { ExploreView } from "./ExploreView";
import { loadExplore } from "./load";
import { parse, toRequest } from "./model";
import { PlacesExplore, placesMetadata, type RawSP } from "./places-explore";

export const revalidate = 300;

>>>>>>> origin/main
export async function generateMetadata({ searchParams }: { searchParams: Promise<RawSP> }): Promise<Metadata> {
  const raw = await searchParams;
  if (exploreSource() !== "fixtures") return placesMetadata(raw);
  // The fixture's cards are made up: never indexed.
  return {
<<<<<<< HEAD
    title: parts.length ? `${parts.join(" ")}, Nairobi` : "Explore Nairobi",
    description: `${parts.length ? `${parts.join(" ")}, Nairobi` : "Every place in Nairobi"}, each with its source. Search by name, kind of place and area.`,
    alternates: { canonical },
    robots: sp.q || sp.view || sp.trend ? { index: false, follow: true } : undefined,
=======
    title: "Explore Nairobi",
    description: "Things to do in Nairobi now, today, tonight and this weekend, each with its source and why it is here.",
    alternates: { canonical: "/explore" },
    robots: { index: false, follow: false },
>>>>>>> origin/main
  };
}

export default async function ExplorePage({ searchParams }: { searchParams: Promise<RawSP> }) {
<<<<<<< HEAD
  const sp = clean(await searchParams);
  const q = sp.q?.trim().slice(0, 80) ?? "";
  const category = sp.category && CATEGORIES.includes(sp.category) ? sp.category : undefined;
  const area = sp.area ? areaByName(sp.area) : null;
  const centre = area?.centre ?? DEFAULT_CITY.centre;
  const view = sp.view === "map" ? "map" : "list";
  const { value, failed } = await orUnavailable(
    serverApi(300).call("searchPlaces", {
      query: { q: q.length >= 2 ? q : undefined, category, near: `${centre.lat},${centre.lng}`, radiusM: area ? 3000 : q ? 50_000 : 12_000, limit: 48 },
    }),
    { places: [] },
  );
  const places = value.places.filter((p) => p.status !== "closed_permanently" || q.length >= 2);
  const withArea = places.map((p) => ({ p, area: areaNameAt(p.location) }));
  const pins = withArea.map(({ p, area: a }) => ({ id: p.id, name: p.name, href: placeHref(p), meta: joinMeta([kindLabel(p.category, p.subcategory), a, priceLine(p)]), lat: p.location.lat, lng: p.location.lng }));
  const title = joinMeta([category ? categoryName(category) : "Everything", area ? `in ${area.name}` : "in Nairobi"]).replace(" · in", " in");

  return (
    <div className="c-wrap">
      <div className="c-toolbar">
        <Text variant="title-1" as="h1">{q ? `"${q}"` : title}</Text>
        <form action="/explore" method="get" className="c-searchrow" role="search">
          <TextField label="Search places by name" hideLabel icon="magnifying-glass" name="q" defaultValue={q} placeholder="Search places by name" maxLength={80} />
          {category ? <input type="hidden" name="category" value={category} /> : null}
          {sp.area ? <input type="hidden" name="area" value={sp.area} /> : null}
          <Button type="submit" size="sm" style={{ minHeight: 52 }}>Search</Button>
        </form>
        <nav className="tn-chips tn-chips-scroll" aria-label="Kind of place">
          <ChipLink href={href(sp, { category: undefined })} selected={!category} size="sm">All</ChipLink>
          {CATEGORIES.map((c) => <ChipLink key={c} href={href(sp, { category: c })} selected={category === c} size="sm">{categoryName(c)}</ChipLink>)}
        </nav>
        <nav className="tn-chips tn-chips-scroll" aria-label="Area">
          <ChipLink href={href(sp, { area: undefined })} selected={!area} size="sm" icon="map-pin">All of Nairobi</ChipLink>
          {launchAreas().map((a) => <ChipLink key={a.name} href={href(sp, { area: a.name })} selected={area?.name === a.name} size="sm">{a.name}</ChipLink>)}
        </nav>
        <div className="c-row-between">
          <Text variant="caption" color="muted" as="p">{places.length ? `${places.length}${places.length >= 48 ? "+" : ""} places, nearest ${area ? `to ${area.name}` : "to the centre"} first` : ""}</Text>
          <nav className="c-view" aria-label="View">
            <Link href={href(sp, { view: undefined })} aria-current={view === "list" ? "page" : undefined}>List</Link>
            <Link href={href(sp, { view: "map" })} aria-current={view === "map" ? "page" : undefined}>Map</Link>
          </nav>
        </div>
      </div>
      {!q && !category && !area && view === "list" ? (
        <Suspense fallback={<TrendingLoading />}>
          <Trending kind={trendKind(sp.trend)} hrefFor={(k) => href(sp, { trend: k === "event" ? undefined : k })} />
        </Suspense>
      ) : null}
      <div style={{ marginTop: "1rem" }}>
        <h2 className="tn-sr">Results</h2>
        {failed ? (
          <Notice tone="warning">We can&apos;t reach our listings right now. Try again in a moment.</Notice>
        ) : !places.length ? (
          <EmptyState kind="no-results" body={q ? "Try another spelling, or drop a filter." : "Try dropping one filter."} />
        ) : view === "map" ? (
          <ExploreMapLoader pins={pins} centre={centre} />
        ) : (
          <div className="c-grid">{withArea.map(({ p, area: a }) => <PlaceTile key={p.id} place={p} area={a} />)}</div>
        )}
      </div>
    </div>
  );
=======
  const raw = await searchParams;
  if (exploreSource() !== "fixtures") return PlacesExplore({ raw });
  const now = new Date();
  const s = parse(raw, now);
  const data = await loadExplore(toRequest(s, now), now);
  return <ExploreView s={s} data={data} now={now} />;
>>>>>>> origin/main
}

/** Trending now: published items only, refreshed every few minutes (the lists change hourly). */
async function Trending({ kind, hrefFor }: { kind: TrendKind; hrefFor: (k: TrendKind) => string }) {
  const data = await loadTrending(serverApi(300), DEFAULT_CITY.slug, kind);
  return <TrendingSection data={data} hrefFor={hrefFor} />;
}
