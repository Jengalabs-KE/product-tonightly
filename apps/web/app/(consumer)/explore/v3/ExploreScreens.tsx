// Explore on the v3 kit (pb3b): one component per screen of the prototype, drawn from made-up data and the
// shared Explore rules (counts round down, stale places say "Usually open", no distance before consent,
// offline rows carry no open status). Presentational: every tap calls `go` with an action; nav.ts says where it leads.
import {
  AREA_CHIPS, EXPLORE_AREAS, EXPLORE_PLACES, EXPLORE_SHELVES, QUICK_CHIPS, SAVED_LIST, VIBE_CHIPS,
  areaPointer, chipWords, countLabel, eventWhen, liveEvents, matchesChips, offlineRow, rowLines, searchExplore, withoutLooking, type ExplorePlace,
} from "@tonightly/contracts";
import {
  Art, ArtCard, ArtEmptyState, Button, Callout, Chip, ChipRow, GlassButton, IconTile, LargeTitleHeader, ListGroup, ListRow, MatchScore, NavBar,
  SearchField, Skeleton, Tag, Text, type ArtName,
} from "@tonightly/ui-web/v2";
import { useState, type ReactNode } from "react";
import { ExploreMapLoader } from "@/src/consumer/components/ExploreMapLoader";
import { DEFAULT_CITY } from "@/src/consumer/lib/config";
import { hrefV3, type Action, type ScreenId } from "@tonightly/contracts";

export type Go = (a: Action) => void;
export type ScreenProps = { go: Go; now: Date; area: string; chips: string[]; located: boolean; pin?: string; lowData?: boolean; from?: ScreenId; /** the one real switch (Me, footer, browser): shows low data but never goes into the address */ lowSwitch?: boolean; /** "Show everyday places" in search */ everyday?: boolean; q?: string };

const KIND_ART: Record<string, ArtName> = {
  "Rooftop bar": "rooftop", Choma: "nyama-choma", "Live music": "live-music", Restaurant: "garden", Cafe: "brunch", "Garden cafe": "garden", "Cocktail bar": "dj-night",
};
/** Made-up spots for the fixture places (no real venue positions). */
const SPOT: Record<string, { lat: number; lng: number }> = {
  "p-sky": { lat: -1.2641, lng: 36.8027 }, "p-acacia": { lat: -1.2669, lng: 36.8101 }, "p-jazz": { lat: -1.2603, lng: 36.8062 },
  "p-old": { lat: -1.2688, lng: 36.8004 }, "p-nohrs": { lat: -1.2622, lng: 36.8119 }, "p-garden": { lat: -1.2899, lng: 36.7872 }, "p-lamp": { lat: -1.2931, lng: 36.7905 },
};
type MapPin = { id: string; name: string; href: string; meta: string; lat: number; lng: number; kind?: "place" | "event" };
/** Events that have not started yet (T25), at their place, drawn as rounded squares. */
const eventPins = (list: ExplorePlace[], now: Date, _s: unknown): MapPin[] =>
  liveEvents(now).flatMap((e) => (list.some((p) => p.id === e.placeId) && SPOT[e.placeId] ? [{ id: e.id, name: e.title, kind: "event" as const, meta: eventWhen(e, now), href: `/events/${encodeURIComponent(e.id)}`, ...SPOT[e.placeId]! }] : []));
export const pinsOf = (list: ExplorePlace[], s: { area: string; chips: string[]; located: boolean; lowData?: boolean; from?: ScreenId }, now?: Date): MapPin[] => [...list.flatMap((p) => (SPOT[p.id] ? [{ id: p.id, name: p.name, href: hrefV3({ screen: "explore-map-pin", area: s.area, chips: s.chips, located: s.located, lowData: !!s.lowData, ...(s.from ? { from: s.from } : {}), pin: p.id }), meta: p.kind, ...SPOT[p.id]! }] : [])), ...(now ? eventPins(list, now, s) : [])];
const artOf = (p: Pick<ExplorePlace, "kind">): ArtName => KIND_ART[p.kind] ?? "matatu-art";
/** Places that match the chips (all areas when `area` is null): best match first, unknown hours after the rest (decision 8). */
const visible = (area: string | null, chips: string[]) =>
  EXPLORE_PLACES.filter((p) => (area === null || p.area === area) && matchesChips(p, chips))
    .sort((a, b) => Number(a.openUntil === null) - Number(b.openUntil === null) || b.match - a.match);
const areaPlaces = (area: string, chips: string[] = []) => visible(area, chips);
/** The nearest other area with matches, and its count, from the data and the chips that are on. */
const pointerFor = (area: string, chips: string[]) =>
  areaPointer(AREA_CHIPS.map((a) => ({ area: a, matches: visible(a, chips).length })), area, chipWords(chips));
const areaInfo = (area: string) => EXPLORE_AREAS.find((a) => a.name === area);
const openCount = (area: string) => countLabel(areaInfo(area)?.openNow ?? 0);

/* ---------- parts ---------- */

/** One place row: art, name, meta (area, or distance once allowed), the open line, the checked date (amber when stale) and the match. */
export function PlaceRow({ p, now, located, go, icon }: { p: ExplorePlace; now: Date; located: boolean; go: Go; icon?: boolean }) {
  const r = rowLines(p, now, located);
  return (
    <button type="button" className="li3" onClick={() => go({ type: "pin", id: p.id })} data-testid="place-row" data-stale={r.checkedStale ? "1" : undefined}>
      {icon ? <IconTile icon="map-pin" /> : <Art name={artOf(p)} width={64} height={64} radius={12} />}
      <span className="tt">
        <Text variant="body-lg" lines={1}>{p.name}</Text>
        <Text variant="footnote" color="muted" lines={1}>{r.meta}</Text>
        <span className="t-footnote" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <Tag kind={r.status.tone === "open" ? "live" : r.status.tone === "stale" ? "warning" : "neutral"}>{r.status.text}</Tag>
          <span className="c-muted" style={r.checkedStale ? { color: "var(--warning)" } : undefined} data-testid="checked">{r.checked}</span>
        </span>
      </span>
      <MatchScore value={p.match} flat />
    </button>
  );
}

function AreaChips({ area, go }: { area: string; go: Go }) {
  return (
    <ChipRow scroll label="Area">
      {AREA_CHIPS.map((a) => <Chip key={a} size="sm" selected={a === area} onPress={() => go({ type: "area", area: a })}>{a}</Chip>)}
    </ChipRow>
  );
}

function QuickChips({ chips, go }: { chips: string[]; go: Go }) {
  return (
    <ChipRow scroll label="Quick filters">
      {QUICK_CHIPS.map((c) => <Chip key={c} size="sm" selected={chips.includes(c)} onPress={() => go(c === "Filters" ? { type: "filters" } : { type: "chip", chip: c })}>{c}</Chip>)}
    </ChipRow>
  );
}

const Foot = ({ children }: { children: ReactNode }) => <Text variant="footnote" color="muted" as="p" className="lg3-f">{children}</Text>;
const Page = ({ id, children }: { id: string; children: ReactNode }) => <div data-testid={id} className="p2-screen">{children}</div>;
const MapButton = ({ go }: { go: Go }) => <GlassButton small icon="map-trifold" label="Map" onClick={() => go({ type: "map" })} />;

/* ---------- screens ---------- */

/** 1. The Explore home: search, chips, the map card, then By area. */
export function ExploreHome({ go, now, area, chips }: ScreenProps) {
  return (
    <Page id="explore-home">
      <LargeTitleHeader title="Explore" right={<MapButton go={go} />} />
      <SearchField placeholder="Places, food, events, areas" onClick={() => go({ type: "search" })} />
      <QuickChips chips={chips} go={go} />
      <ChipRow scroll label="Vibe">
        {VIBE_CHIPS.map((c) => <Chip key={c} size="sm" selected={chips.includes(c)} onPress={() => go({ type: "chip", chip: c })}>{c}</Chip>)}
      </ChipRow>
      <ArtCard width={358} artHeight={180} art="rooftop" title="Open the map" meta={`${AREA_CHIPS[0]} and around`} tag={`${openCount(area)} open in ${area}`} onClick={() => go({ type: "map" })} />
      <Button kind="tinted" size="sm" onClick={() => go({ type: "map" })}>Open map</Button>
      <ListGroup header="By area" footer="Counts are rounded down. Places refresh every week.">
        {EXPLORE_AREAS.map((a) => (
          <ListRow key={a.id} title={a.name} subtitle={`${countLabel(a.places)} places · ${countLabel(a.openNow)} open now · ${a.goodFor}`} accessory="chevron"
            lead={<Art name={a.art as ArtName} width={56} height={56} radius={12} />} onClick={() => go({ type: "area", area: a.name })} />
        ))}
      </ListGroup>
      {EXPLORE_SHELVES.map((sh) => (
        <section key={sh.id} aria-label={sh.title} data-testid={`shelf-${sh.id}`}>
          <Text variant="title-3" as="h2">{sh.title}</Text>
          <div className="chips" style={{ overflowX: "auto" }}>
            {sh.items.flatMap((it) => {
              const p = EXPLORE_PLACES.find((x) => x.id === it.placeId);
              if (!p) return [];
              const r = rowLines(p, now, false);
              return [<ArtCard key={p.id} art={artOf(p)} title={p.name} meta={`${r.meta} · ${r.checked}`} match={p.match} reason={{ lead: it.reason }} tag={it.tag} onClick={() => go({ type: "pin", id: p.id })} />];
            })}
            {sh.id === "trending" || sh.id === "weekend" ? liveEvents(now, sh.id).map((e) => {
              const p = EXPLORE_PLACES.find((x) => x.id === e.placeId);
              return <ArtCard key={e.id} art={p ? artOf(p) : "dj-night"} title={e.title} meta={`${eventWhen(e, now)}${p ? ` · ${p.name}` : ""}`} tag="Event" onClick={() => go({ type: "open-event", id: e.id })} />;
            }) : null}
          </div>
        </section>
      ))}
    </Page>
  );
}

/** 2. Chips on: the list narrowed, with Reset. */
export function ExploreFiltered(props: ScreenProps) {
  const { go, now, chips, located } = props;
  const lowData = props.lowData || props.lowSwitch;
  const list = visible(null, chips);
  if (!list.length) return <ExploreEmpty {...props} />;
  return (
    <Page id="explore-filtered">
      <NavBar title={chips.join(" · ") || "Filters"} onBack={() => go({ type: "back" })} right={<Button kind="plain" size="sm" onClick={() => go({ type: "reset" })}>Reset</Button>} />
      <QuickChips chips={chips} go={go} />
      <div className="c-row-between"><Text variant="footnote" color="muted">{`${countLabel(list.length)} places · best match first`}</Text><Button kind="plain" size="sm" onClick={() => go({ type: "map" })}>Map</Button></div>
      <ListGroup>{list.map((p) => <PlaceRow key={p.id} p={p} now={now} located={located} go={go} icon={lowData} />)}</ListGroup>
    </Page>
  );
}

/** 3. One area, with a checked date on every row. */
export function ExploreArea(props: ScreenProps & { icons?: boolean }) {
  const { go, now, area, chips, located, icons } = props;
  const lowData = props.lowData || props.lowSwitch;
  const list = areaPlaces(area, chips);
  if (!list.length) return <ExploreEmpty {...props} />;
  return (
    <Page id="explore-area">
      <NavBar title={area} onBack={() => go({ type: "back" })} right={<MapButton go={go} />} />
      <AreaChips area={area} go={go} />
      <QuickChips chips={chips} go={go} />
      <Text variant="footnote" color="muted" as="p">{`${countLabel(list.filter((p) => p.openUntil !== null).length)} open now · Best match first`}</Text>
      <ListGroup footer="Checked this week: most places on 8 Dec.">
        {list.map((p) => <PlaceRow key={p.id} p={p} now={now} located={located} go={go} icon={icons || lowData} />)}
      </ListGroup>
    </Page>
  );
}

/** 4. The map: pins, glass chips, the credit, and a sheet with the count. */
export function ExploreMap(props: ScreenProps) {
  const { go, now, area, chips, located } = props;
  const list = areaPlaces(area, chips);
  if (!list.length) return <ExploreMapEmpty {...props} />;
  return (
    <Page id="explore-map">
      <NavBar onBack={() => go({ type: "back" })} right={<><GlassButton small icon="map-pin" label="Locate me" onClick={() => go({ type: "locate" })} /></>} />
      <ChipRow scroll label="Map filters">
        {["Open now", "Tonight", "Live music", "Rooftop"].map((c) => <Chip key={c} size="sm" selected={chips.includes(c)} onPress={() => go({ type: "chip", chip: c })}>{c}</Chip>)}
      </ChipRow>
      <MapGate lowData={props.lowData || props.lowSwitch}><ExploreMapLoader pins={pinsOf(list, props, now)} centre={DEFAULT_CITY.centre} /></MapGate>
      <ul className="tn-sr" aria-label="Pins">
        {list.slice(0, 3).map((p) => <li key={p.id}><button type="button" aria-label={`${p.name}, ${p.kind}`} onClick={() => go({ type: "pin", id: p.id })}>{p.name}</button></li>)}
      </ul>
      <Text variant="footnote" color="muted" as="p">© OpenStreetMap contributors</Text>
      <Text variant="headline" as="h2">{`${countLabel(list.filter((p) => p.openUntil !== null).length)} places open now`}</Text>
      <Button kind="plain" size="sm" onClick={() => go({ type: "list" })}>List</Button>
      {list[0] ? <ListGroup><PlaceRow p={list[0]} now={now} located={located} go={go} /></ListGroup> : null}
    </Page>
  );
}

/** Low data: the map does not load until a tap (it is the heaviest part of the page). Lists and dates still show. */
export function MapGate({ lowData, children }: { lowData?: boolean; children: ReactNode }) {
  const [shown, setShown] = useState(false);
  if (!lowData || shown) return <>{children}</>;
  return (
    <div className="tn-map-wait" data-testid="map-wait">
      <Callout tone="info" action="Show map" onAction={() => setShown(true)}>Low data is on. The map loads when you tap it.</Callout>
    </div>
  );
}

/** 5. A tapped pin: its card rises. The card opens the place page. */
export function ExploreMapPin({ go, now, area, located, pin, lowData, lowSwitch }: ScreenProps) {
  const p = EXPLORE_PLACES.find((x) => x.id === pin) ?? areaPlaces(area)[0];
  if (!p) return <ExploreError go={go} now={now} area={area} chips={[]} located={located} />;
  const r = rowLines(p, now, located);
  return (
    <Page id="explore-map-pin">
      <NavBar onBack={() => go({ type: "back" })} />
      <MapGate lowData={lowData || lowSwitch}><ExploreMapLoader pins={pinsOf([p], { area, chips: [], located })} centre={SPOT[p.id] ?? DEFAULT_CITY.centre} /></MapGate>
      <Text variant="footnote" color="muted" as="p">© OpenStreetMap contributors</Text>
      <button type="button" className="ac" data-testid="pin-card" onClick={() => go({ type: "open-place" })}>
        <Art name={artOf(p)} height={120} topRight={<MatchScore value={p.match} />} />
        <Text variant="headline" as="span" lines={1}>{p.name}</Text>
        <Text variant="footnote" color="muted" lines={1}>{r.meta}</Text>
        <span className="t-footnote"><Tag kind={r.status.tone === "open" ? "live" : r.status.tone === "stale" ? "warning" : "neutral"}>{r.status.text}</Tag>{" "}<span className="c-muted" style={r.checkedStale ? { color: "var(--warning)" } : undefined} data-testid="checked">{r.checked}</span></span>
      </button>
    </Page>
  );
}

/** 6. Chips with no result: the area to try comes from data, and is hidden when none has a match. */
export function ExploreEmpty({ go, area, chips }: ScreenProps) {
  const pointer = pointerFor(area, chips);
  const words = chipWords(chips);
  const title = `Nothing open${words ? ` with ${words}` : ""} in ${area} now`;
  return (
    <Page id="explore-empty">
      <NavBar title={area} onBack={() => go({ type: "back" })} right={<MapButton go={go} />} />
      <QuickChips chips={chips} go={go} />
      <ArtEmptyState art="empty-search" title={title} body={pointer?.text} />
      <div className="tn-state-actions">
        <Button kind="tinted" size="sm" onClick={() => go({ type: "drop", chip: "Open now" })}>Drop &quot;Open now&quot;</Button>
        {pointer ? <Button kind="plain" size="sm" onClick={() => go({ type: "show-area", area: pointer.area })}>{`Show ${pointer.area}`}</Button> : null}
        <Button kind="plain" size="sm" onClick={() => go({ type: "map" })}>See it on the map</Button>
      </div>
    </Page>
  );
}

/** 7. The map with the same chips and no pins. */
export function ExploreMapEmpty({ go, area, chips, lowData, lowSwitch }: ScreenProps) {
  const pointer = pointerFor(area, chips);
  return (
    <Page id="explore-map-empty">
      <NavBar onBack={() => go({ type: "back" })} />
      <ChipRow scroll label="Map filters">{chips.map((c) => <Chip key={c} size="sm" selected>{c}</Chip>)}</ChipRow>
      <MapGate lowData={lowData || lowSwitch}><ExploreMapLoader pins={[]} centre={DEFAULT_CITY.centre} /></MapGate>
      <Text variant="footnote" color="muted" as="p">© OpenStreetMap contributors</Text>
      <Text variant="headline" as="h2">{`No pins in ${area}`}</Text>
      <Text variant="body" color="2" as="p">Nothing here matches those filters right now.</Text>
      {pointer ? <Button kind="tinted" size="sm" onClick={() => go({ type: "show-area-map", area: pointer.area })}>{`Show ${pointer.area} on the map`}</Button> : null}
    </Page>
  );
}

/** 8. Offline: the saved list, with no open status. */
export function ExploreOffline({ go }: ScreenProps) {
  const rows = SAVED_LIST.rows.map((r) => offlineRow(r, SAVED_LIST.savedAt));
  return (
    <Page id="explore-offline">
      <LargeTitleHeader title="Explore" right={<MapButton go={go} />} />
      <Callout tone="warning" title="You're offline">{`This is the ${SAVED_LIST.area} list from ${SAVED_LIST.savedAt}. Hours and open status may have changed.`}</Callout>
      <ListGroup>{rows.map((r) => <ListRow key={r.id} title={r.name} subtitle={`${r.meta} · ${r.status}`} accessory="chevron" lead={<IconTile icon="map-pin" />} />)}</ListGroup>
    </Page>
  );
}

/** 9. The map cannot load: the saved list, and Try again. */
export function ExploreMapOffline({ go }: ScreenProps) {
  const rows = SAVED_LIST.rows.map((r) => offlineRow(r, SAVED_LIST.savedAt));
  return (
    <Page id="explore-map-offline">
      <NavBar title="Map" onBack={() => go({ type: "back" })} />
      <Callout tone="warning" action="Try again" onAction={() => go({ type: "retry" })}>{`The map can't load without a connection. Here is the list saved at ${SAVED_LIST.savedAt}.`}</Callout>
      <ListGroup footer={`Hours and open status may have changed since ${SAVED_LIST.savedAt}.`}>
        {rows.map((r) => <ListRow key={r.id} title={r.name} subtitle={`${r.meta} · ${r.status}`} lead={<IconTile icon="map-pin" />} />)}
      </ListGroup>
    </Page>
  );
}

/** 10. The area did not load. Nothing made up in its place. */
export function ExploreError({ go, area }: ScreenProps) {
  return (
    <Page id="explore-error">
      <NavBar title={area} onBack={() => go({ type: "back" })} />
      <AreaChips area={area} go={go} />
      <ArtEmptyState art="offline" title={`${area} didn't load`} body="Something went wrong on our side. Your connection is fine." />
      <div className="tn-state-actions">
        <Button kind="tinted" size="sm" onClick={() => go({ type: "retry" })}>Try again</Button>
        <Button kind="plain" size="sm" onClick={() => go({ type: "all-areas" })}>Back to all areas</Button>
      </div>
    </Page>
  );
}

/** 11. Low data: icon tiles in place of photos, and the one switch in Me. */
export function ExploreLowData({ go, now, area, chips, located }: ScreenProps) {
  return (
    <Page id="explore-low-data">
      <LargeTitleHeader title="Explore" right={<MapButton go={go} />} />
      <Callout tone="info" action="Change" onAction={() => go({ type: "change-low-data" })}>Low data is on. Photos load when you tap them.</Callout>
      <ExploreArea go={go} now={now} area={area} chips={chips} located={located} icons lowData />
    </Page>
  );
}

/** Loading: skeleton cards. One that fails says so alone. */
export function ExploreLoading() {
  return (
    <Page id="explore-loading">
      <LargeTitleHeader title="Explore" loading />
      <div role="progressbar" aria-label="Loading places" aria-busy="true">
        {[0, 1, 2].map((i) => <div key={i} style={{ marginBottom: 12 }}><Skeleton height={72} radius={12} /></div>)}
      </div>
    </Page>
  );
}

/** The search box: a plain form, so it works with no script. Cancel goes back to Explore. */
function SearchForm({ q, state }: { q?: string; state: Pick<ScreenProps, "area" | "chips" | "located" | "lowData" | "everyday"> }) {
  return (
    <form action="/explore" method="get" role="search" className="c-searchrow">
      <input type="hidden" name="screen" value="search" />
      {state.area !== "Westlands" ? <input type="hidden" name="area" value={state.area} /> : null}
      {state.chips.length ? <input type="hidden" name="chips" value={state.chips.join(",")} /> : null}
      {state.lowData ? <input type="hidden" name="lowdata" value="1" /> : null}
      {state.everyday ? <input type="hidden" name="everyday" value="1" /> : null}
      <input className="search" name="q" defaultValue={q ?? ""} placeholder="Places, food, events, areas" aria-label="Search places, food, events and areas" maxLength={80} />
      <a className="btn plain sm" href="/explore"><span className="t-label">Cancel</span></a>
    </form>
  );
}

/** Search (reskin only): the words it understood as removable chips, places, then "Also". */
export function ExploreSearch({ go, now, area, chips, located, lowData, everyday, q = "" }: ScreenProps) {
  const r = searchExplore(q, { everyday });
  return (
    <Page id="search">
      <SearchForm q={q} state={{ area, chips, located, lowData, everyday }} />
      {r.looking.length ? (
        <ChipRow scroll label="Looking for">
          {r.looking.map((c) => <Chip key={c} size="sm" selected icon="x" onPress={() => go({ type: "search-submit", q: withoutLooking(q, c) })}>{c}</Chip>)}
        </ChipRow>
      ) : null}
      <ListGroup header="Places">{r.places.map((p) => <PlaceRow key={p.id} p={p} now={now} located={located} go={go} />)}</ListGroup>
      {r.also.length ? <ListGroup header="Also">{r.also.map((a) => <ListRow key={a.title} title={a.title} subtitle={a.kind} accessory="chevron" />)}</ListGroup> : null}
      <Foot>{everyday ? "Showing going-out and everyday places." : "Showing going-out places only."}</Foot>
      <div className="tn-state-actions"><Button kind="plain" size="sm" onClick={() => go({ type: "toggle-everyday" })}>{everyday ? "Hide everyday places" : "Show everyday places too"}</Button></div>
    </Page>
  );
}

/** Nothing matched: the words it did not match, and a way to search the area instead. */
export function ExploreSearchEmpty({ go, area, chips, located, lowData, everyday, q = "" }: ScreenProps) {
  const r = searchExplore(q, { everyday });
  return (
    <Page id="search-empty">
      <SearchForm q={q} state={{ area, chips, located, lowData, everyday }} />
      <ArtEmptyState art="empty-search" title={everyday ? "No places match" : "No going-out places match"} body={r.unmatched.length ? `We did not match: ${r.unmatched.join(", ")}.` : undefined} />
      <div className="tn-state-actions"><Button kind="tinted" size="sm" onClick={() => go({ type: "area", area })}>{`Search ${area} instead`}</Button></div>
      <ListGroup><ListRow title="Show everyday places" subtitle="Pharmacies, supermarkets and the like" toggle={{ checked: !!everyday, onChange: () => go({ type: "toggle-everyday" }) }} /></ListGroup>
    </Page>
  );
}

/** The Filters sheet: every choice is a row with a tick; one filled button shows the results. */
export function ExploreFilters({ go, chips }: ScreenProps) {
  // The sheet works on a draft: nothing changes until "Show results"; Close leaves the chips as they were.
  const [draft, setDraft] = useState<string[]>(chips);
  const toggle = (c: string) => setDraft((d) => (d.includes(c) ? d.filter((x) => x !== c) : [...d, c]));
  const row = (c: string) => <ListRow key={c} title={c} accessory={draft.includes(c) ? "tick" : undefined} onClick={() => toggle(c)} />;
  return (
    <Page id="filters">
      <NavBar title="Filters" onBack={() => go({ type: "back" })} close right={<Button kind="plain" size="sm" onClick={() => setDraft([])}>Clear all</Button>} />
      <ListGroup header="Show">{QUICK_CHIPS.filter((c) => c !== "Filters").map(row)}</ListGroup>
      <ListGroup header="Vibe">{VIBE_CHIPS.map(row)}</ListGroup>
      <Button full onClick={() => go({ type: "set-chips", chips: draft })}>Show results</Button>
    </Page>
  );
}

/** Asked before the locate button does anything. "Not now" is always there. */
export function LocationConsent({ go }: ScreenProps) {
  return (
    <Page id="location-consent">
      <NavBar title="Use your location?" onBack={() => go({ type: "not-now" })} close />
      <Text variant="body" as="p">Plansy uses your position only to show how far places are. It is not saved.</Text>
      <Button full onClick={() => go({ type: "allow-location" })}>Allow while using Plansy</Button>
      <Button kind="plain" full onClick={() => go({ type: "not-now" })}>Not now</Button>
    </Page>
  );
}
