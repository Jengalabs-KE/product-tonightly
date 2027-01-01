/**
 * Explore (screens 10, 11, 13): search, category chips, the filters sheet, the feeds list, and
 * results as a list or on the map with a card carousel. `?feed=` opens one feed (FeedScreen).
 */
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAnalytics } from "@/src/shell/Shell";
import { Button, CardRowSkeleton, Chip, ChipRow, Field, Icon, IconButton, List, Pressable, Shelf, Skeleton, TAP, Text, space, useTheme, type IconName, type ListRef } from "@/src/ui";
import { AreaMap, pinsFor, type Pin } from "./components/AreaMap";
import { CATEGORIES, FiltersSheet, filterCount } from "./components/FiltersSheet";
import { toggleQuick } from "./components/QuickChips";
import { EVENT_TILE_WIDTH, ItemRow, ItemTile, TILE_WIDTH } from "./components/ItemCard";
import { WhereChip } from "./components/LocationParts";
import { Carousel, Empty, LoadError, ModeNote, ROW_FAILED, RowEmpty, RowsLoading, SectionHead, tileRenderer } from "./components/Parts";
import { FEED_META, FeedScreen } from "./FeedScreen";
import { TomorrowScreen } from "./TomorrowScreen";
import { ExampleData } from "./v3/ExampleData";
import { ExploreV3 } from "./v3/ExploreV3";
import { isExploreV3 } from "./v3/flag";
import { itemKey, itemKind, type HubItem } from "./hub/cards";
import { OneErrorProvider, useOneError } from "./hub/oneError";
import { loadFeed, search, type Filters } from "./hub/feeds";
import { addNext } from "../me/data/pages";
import { CUT_WORDS, MAX_OFFSET, PAGE } from "../search/model";
import { HubLocationProvider, useHubLocation } from "./hub/location";
import { useLowData } from "./hub/lowData";
import { feedHref, openItem, type FeedLink } from "./hub/nav";
import { FEED_NAMES, type FeedName } from "./hub/routes";
import { RefreshProvider, usePullRefresh } from "./hub/refresh";
import { saveNameOf, useSaves } from "./hub/saves";
import { notifyAfterSaveScroll } from "../suggest/afterSave";
import { useAsync, useHubSource, useWho } from "./hub/useHub";
import { ThingsToDo } from "./components/ThingsToDo";
import { TrendingNow } from "./components/TrendingNow";

const CHIP_ICONS: Record<string, IconName> = { food: "fork-knife", drinks: "moon-stars", nightlife: "music-notes", events: "ticket", hospitality: "sun-horizon", business: "buildings", family: "users-three", culture: "star" };

/** `onFullSearch`: opens the full search (things to do, tags, group size). Its way in is a row of the filters sheet. */
export function ExploreScreen({ onFullSearch }: { onFullSearch?: () => void } = {}) {
  // `EXPO_PUBLIC_EXPLORE_V3=1`: the v3 screens (made-up data, never in the store build). Off, everything below is as before.
  if (isExploreV3()) {
    return (
      <View style={{ flex: 1 }}>
        <ExampleData />
        <View style={{ flex: 1 }}><ExploreV3 /></View>
      </View>
    );
  }
  return (
    <HubLocationProvider>
      <RefreshProvider>
        <ExploreRouter onFullSearch={onFullSearch} />
      </RefreshProvider>
    </HubLocationProvider>
  );
}

function ExploreRouter({ onFullSearch }: { onFullSearch?: () => void }) {
  const p = useLocalSearchParams<{ feed?: string; occasion?: string; collectionId?: string; title?: string; when?: string }>();
  const router = useRouter();
  const who = useWho();
  const feed = typeof p.feed === "string" && (FEED_NAMES as readonly string[]).includes(p.feed) ? (p.feed as FeedName) : null;
  if (feed) {
    return (
      <FeedScreen
        key={`${feed}:${p.occasion ?? ""}:${p.collectionId ?? ""}`}
        feed={feed}
        occasion={typeof p.occasion === "string" ? p.occasion : undefined}
        collectionId={typeof p.collectionId === "string" ? p.collectionId : undefined}
        title={typeof p.title === "string" ? p.title : undefined}
        onBack={() => (router.canGoBack() ? router.back() : router.setParams({ feed: undefined, occasion: undefined, collectionId: undefined, title: undefined }))}
      />
    );
  }
  if (p.when === "tomorrow") return <TomorrowScreen onBack={() => (router.canGoBack() ? router.back() : router.setParams({ when: undefined }))} />;
  // A new person on this phone starts from an empty search: no words, filters or results of the last one.
  return <ExploreHome key={who} onFullSearch={onFullSearch} />;
}

/** The rows on Explore's home, in order. */
const ROWS: Array<FeedLink & { width?: number }> = [
  { feed: "events_tonight" },
  { feed: "new_this_week" },
  { feed: "this_weekend" },
  { feed: "collections" },
  { feed: "opening_soon" },
  { feed: "business_this_month" },
  { feed: "deals" },
];

/** Room the long hint needs, in points at the usual letter size. With less, large letters cut it in the middle of a word. */
const HINT_NEEDS = 280;

function ExploreHome({ onFullSearch }: { onFullSearch?: () => void }) {
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const c = useTheme().colors;
  const analytics = useAnalytics();
  const [q, setQ] = useState("");
  const [typed, setTyped] = useState("");
  const [filters, setFilters] = useState<Filters>({});
  const [sheet, setSheet] = useState(false);
  const [view, setView] = useState<"list" | "map">("list");
  // Typing waits 350 ms before searching.
  useEffect(() => {
    const t = setTimeout(() => setQ(typed.trim()), 350);
    return () => clearTimeout(t);
  }, [typed]);
  const searching = q.length >= 2 || filterCount(filters) > 0;
  // The chip row: "Events" is a kind (events only); the others are one category each.
  const eventsOnly = filters.kinds?.length === 1 && filters.kinds[0] === "event";
  const category = eventsOnly && !filters.categories?.length ? "events" : filters.categories?.length === 1 ? filters.categories[0]! : null;
  const nothing = !filters.categories?.length && !filters.kinds?.length;
  const setCategory = (k: string | null) => {
    setFilters((f) => (k === "events" ? { ...f, categories: undefined, kinds: ["event"] } : { ...f, kinds: undefined, categories: k ? [k] : undefined }));
    if (k) analytics.track("filter_used", { filter: "category" });
  };
  const n = filterCount(filters);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} testID="explore">
      {/* A title row, then two rows of controls: what to look for, and what kind (F9). */}
      <View style={{ paddingTop: insets.top + space[1], gap: space[1], paddingBottom: space[1], zIndex: 2 }} testID="explore-controls">
        <View style={{ flexDirection: "row", alignItems: "center", gap: space[3], paddingHorizontal: space.gutter }}>
          <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space[3] }}>
            <Text variant="title-1" heading>Explore</Text>
            <WhereChip />
          </View>
          <IconButton icon={view === "map" ? "list-bullets" : "map-trifold"} label={view === "map" ? "Show the list" : "Show the map"} testID="explore-view"
            onPress={() => { setView(view === "map" ? "list" : "map"); if (view === "list") analytics.track("map_opened", {}); }} />
        </View>
        <View style={{ paddingHorizontal: space.gutter }}>
          <Field
            label="Search places, events, areas"
            hideLabel
            icon="magnifying-glass"
            placeholder={width / fontScale < HINT_NEEDS ? "Search" : "Places, events, areas"}
            value={typed}
            onChangeText={setTyped}
            onSubmitEditing={() => setQ(typed.trim())}
            returnKeyType="search"
            autoCorrect={false}
            testID="explore-search"
            trailing={
              <View style={{ flexDirection: "row", marginRight: -space[3] }}>
                {typed ? <FieldButton icon="x" label="Clear search" onPress={() => { setTyped(""); setQ(""); }} /> : null}
                <FieldButton icon="sliders-horizontal" label={n ? `Filters, ${n} on` : "Filters"} count={n} onPress={() => setSheet(true)} />
              </View>
            }
          />
        </View>
        <ChipRow scroll label="Kind of place">
          <Chip icon="compass" selected={nothing} onPress={() => setFilters((f) => ({ ...f, categories: undefined, kinds: undefined }))}>All</Chip>
          {CATEGORIES.map((k) => <Chip key={k.key} icon={CHIP_ICONS[k.key]} selected={category === k.key} onPress={() => setCategory(category === k.key ? null : k.key)}>{k.label}</Chip>)}
          <Chip icon="clock" selected={!!filters.openNow} onPress={() => {
            const on = !filters.openNow;
            setFilters((f) => toggleQuick(f, "open"));
            if (on) analytics.track("filter_used", { filter: "open_now" });
          }}>Open now</Chip>
        </ChipRow>
      </View>
      {searching ? (
        <Results q={q} filters={filters} view={view} onClearFilters={() => setFilters({})} onClear={() => { setFilters({}); setTyped(""); setQ(""); }} />
      ) : view === "map" ? (
        <BrowseMap />
      ) : (
        <Browse />
      )}
      <FiltersSheet open={sheet} value={filters} onClose={() => setSheet(false)} onFullSearch={onFullSearch ? () => { setSheet(false); onFullSearch(); } : undefined} onApply={(f) => {
        setSheet(false);
        setFilters(f);
        const kind = f.areas?.length ? "area" : f.maxPriceMinor ? "price" : f.diets?.length || f.allergenFree?.length ? "diet" : f.openNow ? "open_now" : f.radiusKm ? "distance" : f.minRating || f.bookable || f.vibes?.length ? "tag" : f.categories?.length || f.kinds?.length ? "category" : null;
        if (kind) analytics.track("filter_used", { filter: kind });
      }} />
    </View>
  );
}

/** A button inside the search field, a full tap area wide. `count`: how many filters are on. */
function FieldButton({ icon, label, onPress, count }: { icon: IconName; label: string; onPress: () => void; count?: number }) {
  const c = useTheme().colors;
  return (
    <Pressable role="button" aria-label={label} aria-pressed={count === undefined ? undefined : count > 0} onPress={onPress}
      style={{ minWidth: TAP, minHeight: TAP, paddingHorizontal: space[1], flexDirection: "row", gap: space[1], alignItems: "center", justifyContent: "center" }}>
      <Icon name={icon} size={20} color={count ? c["primary-text"] : c.text} />
      {count ? <Text variant="label" color="primary-text">{String(count)}</Text> : null}
    </Pressable>
  );
}

/** The sections of Explore's home, top to bottom. Trending comes after what is on: it is not there on every day. */
type Section = { key: string; row?: (typeof ROWS)[number] };
const rowSection = (row: (typeof ROWS)[number]): Section => ({ key: row.feed, row });
const SECTIONS: Section[] = [{ key: "right-now" }, ...ROWS.slice(0, 2).map(rowSection), { key: "trending" }, { key: "things" }, ...ROWS.slice(2).map(rowSection)];
const sectionKey = (s: Section) => s.key;
const SECTION_ORDER = SECTIONS.map(sectionKey);

/** The feeds list: one carousel per feed, each with See all. A list (M5-04), so a section loads when it nears the screen. */
function Browse() {
  return <OneErrorProvider order={SECTION_ORDER}><BrowseList /></OneErrorProvider>;
}

function BrowseList() {
  const router = useRouter();
  const pull = usePullRefresh(space[2]);
  const section = useCallback((s: Section) => {
    if (s.row) return <FeedRow link={s.row} />;
    if (s.key === "trending") return <TrendingNow />;
    if (s.key === "things") return <ThingsToDo />;
    return <RightNowLink onPress={() => router.push(feedHref({ feed: "right_now" }) as never)} />;
  }, [router]);
  return (
    <View style={{ flex: 1 }}>
      {pull.ring}
      <List data={SECTIONS} keyOf={sectionKey} renderItem={section}
        // One kind per section: a section keeps its own data and place, and is never reused for another.
        getItemType={sectionKey}
        maintainVisibleContentPosition={{ disabled: true }}
        contentContainerStyle={{ paddingBottom: space[8] }} testID="explore-browse" refreshControl={pull.control} onScroll={(e) => { pull.onScroll(e); notifyAfterSaveScroll(e.nativeEvent.contentOffset.y); }} scrollEventThrottle={16} />
    </View>
  );
}

function RightNowLink({ onPress }: { onPress: () => void }) {
  return (
    <View style={{ marginTop: space[2], paddingHorizontal: space.gutter }}>
      <Chip icon="timer" onPress={onPress}>Right now: walk in within the hour</Chip>
      <Text variant="footnote" color="text-muted" style={{ marginTop: space[1] }}>Uses your location or the area you pick.</Text>
    </View>
  );
}

/** Card width in a row: events and collections are wider, the way the prototype's shelves are. */
const tileWidth = (feed: FeedLink["feed"]) => (feed === "collections" || feed === "events_tonight" || feed === "this_weekend" ? EVENT_TILE_WIDTH : TILE_WIDTH);

export function FeedRow({ link, testID }: { link: FeedLink; testID?: string }) {
  const src = useHubSource();
  const loc = useHubLocation();
  const router = useRouter();
  const analytics = useAnalytics();
  const saves = useSaves();
  const lowData = useLowData();
  const meta = FEED_META[link.feed];
  const ready = loc.state.kind !== "loading";
  // Feeds are personal (taste and hard limits): a list belongs to whoever asked for it.
  const who = useWho();
  const data = useAsync(ready ? `${who}:${link.feed}:${loc.where.lat},${loc.where.lng}` : null, () => loadFeed(src, link.feed, loc.where, { pageSize: link.feed === "collections" ? 12 : 10 }));
  const render = useMemo(() => tileRenderer({
    lowData,
    width: tileWidth(link.feed),
    onOpen: (item, i) => openItem(router, analytics, item, link.feed, i),
    saved: (item) => (item.kind === "place" ? saves.isSaved({ placeId: item.id }) : item.kind === "event" ? saves.isSaved({ eventId: item.id }) : undefined),
    onSave: (item) => {
      if (!saves.canSave) return router.push("/welcome");
      void saves.toggle(item.kind === "event" ? { eventId: item.id } : { placeId: item.id }, saveNameOf(item));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [analytics, link.feed, lowData, router, saves.version, saves.canSave]);
  const failure = useOneError(link.feed, data);
  const nothing = data.status === "ready" && (data.data.mode === "none" || data.data.items.length === 0);
  if (nothing && meta.quietWhenEmpty) return null;
  if (failure?.show === "nothing") return null;
  const rowId = testID ?? `row-${link.feed}`;
  const seeAll = () => router.push(feedHref(link) as never);
  return (
    <View testID={rowId}>
      {data.status === "error" && !data.data ? (
        <>
          {failure?.page ? null : <SectionHead title={meta.title} action="See all" onAction={seeAll} />}
          {failure?.show === "line" ? <RowEmpty text={ROW_FAILED} /> : <LoadError what={failure?.page ? "Explore" : "this row"} error={data.error} onRetry={failure?.retry ?? data.reload} />}
        </>
      ) : !data.data ? (
        <View role="region" aria-label={meta.title} aria-busy>
          <SectionHead title={meta.title} />
          <CardRowSkeleton label={`Loading ${meta.title}`} width={tileWidth(link.feed)} height={tileWidth(link.feed)} />
        </View>
      ) : nothing ? (
        <>
          <SectionHead title={meta.title} action="See all" onAction={seeAll} />
          <RowEmpty testID={`${rowId}-empty`} text={data.data.mode === "none" ? `${meta.title} is coming soon.` : meta.empty} />
        </>
      ) : (
        <Shelf title={meta.title} layout="stack" onSeeAll={seeAll}>
          <Carousel items={data.data.items} render={render} width={tileWidth(link.feed)} label={meta.title} />
        </Shelf>
      )}
    </View>
  );
}

/** Browse on the map: places near you and events tonight. */
function BrowseMap() {
  const window = useWindowDimensions();
  const src = useHubSource();
  const loc = useHubLocation();
  const ready = loc.state.kind !== "loading";
  // Feeds are personal (taste and hard limits): a list belongs to whoever asked for it.
  const who = useWho();
  const data = useAsync(ready ? `${who}:map:${loc.where.lat},${loc.where.lng}` : null, async () => {
    const [near, tonight] = await Promise.all([loadFeed(src, "nearby", loc.where, { pageSize: 20 }), loadFeed(src, "events_tonight", loc.where)]);
    return { items: [...near.items, ...tonight.items], mode: near.mode };
  });
  if (data.status === "error" && !data.data) return <LoadError what="the map" error={data.error} onRetry={data.reload} />;
  if (!data.data) {
    return (
      <View style={{ flex: 1, gap: space[3] }}>
        <View style={{ flex: 1, minHeight: MAP_LEAST, overflow: "hidden" }}><Skeleton height={window.height} radius={0} /></View>
        <CardRowSkeleton label="Loading the map" count={1} width={MAP_CARD_MOST} height={space[16]} />
      </View>
    );
  }
  return <MapView items={data.data.items} title={`${pinsFor(data.data.items).length} near ${loc.label === "Near you" ? "you" : loc.label}`} />;
}

/** Search results: list or map (screen 11). */
function Results({ q, filters, view, onClear, onClearFilters }: { q: string; filters: Filters; view: "list" | "map"; onClear: () => void; onClearFilters: () => void }) {
  const src = useHubSource();
  const loc = useHubLocation();
  const router = useRouter();
  const analytics = useAnalytics();
  const saves = useSaves();
  const lowData = useLowData();
  // Search answers carry the asker's own limits (allergy flags): they belong to that person.
  const who = useWho();
  const key = JSON.stringify([who, q, filters, loc.where.lat, loc.where.lng]);
  const data = useAsync(key, () => search(src, q, filters, loc.where));
  // Later pages, for this search only (a new search starts again from its first page).
  const [extra, setExtra] = useState<{ key: string; pages: number; items: HubItem[]; hasMore: boolean; error: unknown }>({ key: "", pages: 0, items: [], hasMore: false, error: null });
  // A list that is opened again starts clean: the page that failed may have come in meanwhile.
  if (extra.key !== key && extra.error) setExtra({ ...extra, error: null });
  const more0 = extra.key === key ? extra : { key, pages: 0, items: [] as HubItem[], hasMore: data.status === "ready" ? data.data.hasMore : false, error: null as unknown };
  // Counted by the pages read (the first one and these), not the rows held: the server leaves rows out after it has cut a page.
  const skip = (1 + more0.pages) * PAGE;
  // The server still has rows, but it skips no further: this list is cut, not over.
  const cut = more0.hasMore && skip > MAX_OFFSET;
  // By search and page: a slow page of an old list, or of an end this one no longer has, does not hold it up.
  const loadingMore = useRef(new Set<string>());
  const keyNow = useRef(key);
  useEffect(() => {
    keyNow.current = key;
  }, [key]);
  const more = async () => {
    if (data.status !== "ready" || !more0.hasMore || cut) return;
    // A page with every row left out adds nothing to scroll to, so the list would not ask again: read on.
    let added = 0;
    let hasMore = true;
    for (let asked = more0.pages; !added && hasMore && (1 + asked) * PAGE <= MAX_OFFSET; asked++) {
      const ask = `${asked} ${key}`;
      if (loadingMore.current.has(ask)) return;
      loadingMore.current.add(ask);
      // Only under the end it was asked for: this search may have been left and opened again, from its first page.
      const put = (change: (held: typeof more0) => typeof more0) => setExtra((e) => {
        const held = e.key === key ? e : { key, pages: 0, items: [], hasMore: true, error: null };
        return addNext(e, held.pages, asked, () => change(held));
      });
      try {
        const r = await search(src, q, filters, loc.where, (1 + asked) * PAGE);
        // Another search by now: this one reads no further, and leaves the new list's pages alone.
        if (keyNow.current !== key) return;
        put((held) => ({ key, pages: asked + 1, items: [...held.items, ...r.items], hasMore: r.hasMore, error: null }));
        added = r.items.length;
        hasMore = r.hasMore;
      } catch (error) {
        if (keyNow.current === key) put((held) => ({ ...held, error }));
        return;
      } finally {
        loadingMore.current.delete(ask);
      }
    }
  };
  // While a new search loads, the old results are not shown as if they answered it.
  const current = data.status === "ready";
  const items = useMemo(() => {
    const seen = new Set<string>();
    if (!current) return [];
    return [...(data.data?.items ?? []), ...more0.items].filter((i) => (seen.has(i.key) ? false : (seen.add(i.key), true)));
  }, [current, data.data, more0.items]);
  // Nothing on the first page and more behind it: there is no end to scroll to, so ask here.
  const nothingYet = current && !items.length && more0.hasMore && !cut && !more0.error;
  useEffect(() => {
    if (!nothingYet) return;
    const t = setTimeout(() => void more(), 0);
    return () => clearTimeout(t);
  });
  const renderItem = useCallback((item: HubItem, index: number) => {
    const target = item.kind === "place" ? { placeId: item.id } : item.kind === "event" ? { eventId: item.id } : null;
    return (
      <View style={{ marginBottom: space[3] }}>
        <ItemRow item={item} lowData={lowData} testID={`result-${index}`} onPress={() => openItem(router, analytics, item, "search", index)}
          saved={target ? saves.isSaved(target) : undefined}
          onSave={target ? () => (saves.canSave ? void saves.toggle(target, saveNameOf(item)) : router.push("/welcome")) : undefined} />
      </View>
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analytics, lowData, router, saves.version, saves.canSave]);

  if (!data.data && data.status === "error") return <LoadError what="your search" error={data.error} onRetry={data.reload} />;
  if (data.status !== "ready") return <RowsLoading label="Searching" picture={!lowData} />;
  if (data.data.filtersNotApplied) {
    return (
      <View>
        <Empty title="These filters need our new search." body="It's switching on soon. Until then we only search by name and one kind of place, and we won't show places that might not fit what you picked." action="Clear filters" onAction={onClear} />
      </View>
    );
  }
  if (view === "map") return <MapView key={key} items={items} title={`${pinsFor(items).length} on the map`} />;
  const u = data.data.understood;
  const understood = u ? [...u.areas, ...u.tags.map((t) => t.replace(/-/g, " ")), ...u.diets, u.maxPriceMinor ? `under KSh ${Math.round(u.maxPriceMinor / 100).toLocaleString("en-US")}` : null, u.openNow ? "open now" : null].filter(Boolean) : [];
  const cutNote = (
    <View testID="search-cut" style={{ paddingHorizontal: space.gutter }}>
      <Text variant="footnote" color="text-muted">{CUT_WORDS}</Text>
    </View>
  );
  return (
    <List
      data={items}
      keyOf={itemKey}
      renderItem={renderItem}
      getItemType={itemKind}
      maintainVisibleContentPosition={{ disabled: true }}
      extraData={saves.version}
      onScroll={(e) => notifyAfterSaveScroll(e.nativeEvent.contentOffset.y)}
      scrollEventThrottle={16}
      contentContainerStyle={{ paddingBottom: space[8] }}
      ListHeaderComponent={
        <View style={{ flexDirection: "row", alignItems: "center", gap: space[3], marginBottom: space[2], paddingHorizontal: space.gutter }}>
          <View style={{ flex: 1, gap: space[1] }} accessible role="status">
            <Text variant="headline" heading>{items.length ? `${items.length}${more0.hasMore ? "+" : ""} results` : ""}</Text>
            {understood.length ? <Text variant="footnote" color="text-muted">{`Looking for: ${understood.join(", ")}`}</Text> : null}
            {u?.corrections.length ? <Text variant="footnote" color="text-muted">{`Also tried: ${u.corrections.map((c) => c.to).join(", ")}`}</Text> : null}
          </View>
          {items.length && filterCount(filters) ? <Button kind="plain" size="sm" onPress={onClearFilters}>Clear filters</Button> : null}
        </View>
      }
      ListEmptyComponent={
        nothingYet ? <RowsLoading label="Searching" picture={!lowData} />
          : more0.error ? <LoadError what="more results" error={more0.error} onRetry={() => void more()} />
            : cut ? cutNote
              : <Empty title="Nothing matches all of that." body="Try dropping one filter, or another area." action="Clear search and filters" onAction={onClear} />
      }
      ListFooterComponent={items.length ? (more0.error ? <LoadError what="more results" error={more0.error} onRetry={() => void more()} /> : cut ? cutNote : <ModeNote mode={data.data.mode} />) : undefined}
      onEndReached={() => void more()}
      onEndReachedThreshold={0.6}
    />
  );
}

const pinKey = (p: Pin) => p.item.key;

/** The widest a card under the map gets, and the least height the map keeps. */
const MAP_CARD_MOST = 420;
const MAP_LEAST = 200;

/** Map with pins and a card carousel that follows the selected pin (screen 13). */
function MapView({ items, title }: { items: HubItem[]; title: string }) {
  const { width } = useWindowDimensions();
  // The room this view really has (under the header, above the tab bar): the map gives way, not the cards.
  const [room, setRoom] = useState(0);
  const router = useRouter();
  const analytics = useAnalytics();
  const loc = useHubLocation();
  const pins = useMemo(() => pinsFor(items), [items]);
  const [selected, setSelected] = useState<string | null>(pins[0]?.item.key ?? null);
  const list = useRef<ListRef<Pin>>(null);
  const me = loc.state.kind === "device" ? { lat: loc.state.lat, lng: loc.state.lng } : null;
  // The card takes the height it needs (badges and proof line included); the map gets what is left.
  const mapH = Math.max(MAP_LEAST, room);
  // One card at a time, 12 from both edges; on a wide window it stays a card.
  const card = Math.min(width - space[3] * 2, MAP_CARD_MOST);
  const select = (p: Pin) => {
    setSelected(p.item.key);
    const i = pins.findIndex((x) => x.item.key === p.item.key);
    if (i >= 0) list.current?.scrollToIndex({ index: i, animated: true, viewOffset: -space[3] });
  };
  if (!pins.length) return <Empty title="Nothing to show on the map." body="None of these have a map location yet. Try the list." />;
  return (
    <View style={{ flex: 1 }} testID="explore-map">
      <View style={{ flex: 1, minHeight: MAP_LEAST, overflow: "hidden" }} onLayout={(e) => setRoom(e.nativeEvent.layout.height)}>
        <AreaMap pins={pins} me={me} selected={selected} onSelect={select} width={width} height={mapH} />
      </View>
      <View style={{ paddingTop: space[2] }}>
        <Text variant="footnote" color="text-muted" style={{ paddingHorizontal: space[3], marginBottom: space[2] }}>{`${title}. Tap a dot to see it here.`}</Text>
        <List
          ref={list}
          horizontal
          data={pins}
          keyOf={pinKey}
          renderItem={(p: Pin, index: number) => (
            <View style={{ width: card }}>
              {/* A compact card, so the whole of it (proof line included) fits under the map on any phone. */}
              <ItemTile item={p.item} width={card} lowData onPress={() => openItem(router, analytics, p.item, null, index, "map")} />
            </View>
          )}
          gap={space[3]}
          // The tab bar below already makes room for the home indicator.
          contentContainerStyle={{ paddingHorizontal: space[3], paddingBottom: space[3] }}
          showsHorizontalScrollIndicator={false}
          snapToInterval={card + space[3]}
          decelerationRate="fast"
          onMomentumScrollEnd={(e) => {
            const i = Math.round(e.nativeEvent.contentOffset.x / (card + space[3]));
            const p = pins[Math.max(0, Math.min(pins.length - 1, i))];
            if (p) setSelected(p.item.key);
          }}
        />
      </View>
    </View>
  );
}
