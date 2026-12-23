/**
 * Search (V26 "Find it fast"): one search bar, Right Now, category and tag chips, a filters sheet,
 * and the same results as a list or on the map. Every call goes to the real search route
 * (`GET /search`); its rows become the hub's cards, so source and "checked" show on each one.
 * Things to do come from `GET /activities` and are listed in their own section.
 */
import { THING_KINDS, type ActivityCard, type ResponseOf } from "@tonightly/contracts";
import { Button, Chip, ChipRow, SegmentedControl, Sheet, Text, TextField, Toggle } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useAnalytics } from "@/src/shell/Shell";
import { Surface, space } from "@/src/ui";
import { AreaMap, pinsFor, type Pin } from "../explore/components/AreaMap";
import { ItemRow } from "../explore/components/ItemCard";
import { Empty, LoadError, Loading } from "../explore/components/Parts";
import { fromRanking, type HubItem } from "../explore/hub/cards";
import { openItem } from "../explore/hub/nav";
import { useAsync, useHubSource } from "../explore/hub/useHub";
import { checkedLine, thingPrice } from "../thing/words";
import {
  CATEGORY_CHIPS, EMPTY, GROUP_SIZES, HEAD_PRICES, PRICE_BANDS, RATINGS, TAG_CHIPS, filterCount, forKinds, isBlank, keyOf, splitForMap, thingsOnly,
  toQuery, toThingsQuery, toggle, understoodWords,
  type SearchQueryIn, type SearchState, type ThingsQueryIn, type View as ViewMode, type Where,
} from "./model";

export type SearchResponse = ResponseOf<"search">;
export type SearchLoader = (query: SearchQueryIn) => Promise<SearchResponse>;

export type ThingsLoader = (query: ThingsQueryIn) => Promise<ResponseOf<"listActivities">>;

type Page = { items: HubItem[]; things?: ActivityCard[]; hasMore: boolean; understood: SearchResponse["understood"] | null; wordsNotMatched?: boolean };

/** The real route through the shell's contracts client. */
function useSearchLoader(): SearchLoader {
  const source = useHubSource();
  return useCallback((query) => source.api.call("search", { query }), [source]);
}

function useThingsLoader(): ThingsLoader {
  const source = useHubSource();
  return useCallback((query) => source.api.call("listActivities", { query }), [source]);
}

export function SearchScreen(props: { initial?: Partial<SearchState>; where?: Where; view?: ViewMode }) {
  const load = useSearchLoader();
  const loadThings = useThingsLoader();
  return <SearchView {...props} load={load} loadThings={loadThings} onOpen={undefined} />;
}

/**
 * The screen itself, given how to load. Tests pass a loader; the app passes the real route.
 * `onOpen` defaults to the hub's place and event pages.
 */
export function SearchView({ load, loadThings, initial, where = {}, view: startView = "list", onOpen, onOpenThing, now }: {
  load: SearchLoader;
  loadThings?: ThingsLoader;
  initial?: Partial<SearchState>;
  where?: Where;
  view?: ViewMode;
  onOpen?: (item: HubItem, position: number) => void;
  onOpenThing?: (activityId: string) => void;
  now?: () => Date;
}) {
  const [state, setState] = useState<SearchState>({ ...EMPTY, ...initial });
  const [typed, setTyped] = useState(state.q);
  const [view, setView] = useState<ViewMode>(startView);
  const [sheet, setSheet] = useState(false);
  const [extra, setExtra] = useState<{ key: string; pages: Page[] }>({ key: "", pages: [] });
  const [more, setMore] = useState<"idle" | "loading" | "error">("idle");

  // Typing waits 350 ms before searching.
  useEffect(() => {
    const t = setTimeout(() => setState((s) => (s.q === typed.trim() ? s : { ...s, q: typed.trim() })), 350);
    return () => clearTimeout(t);
  }, [typed]);

  const blank = isBlank(state);
  const key = blank ? null : keyOf(state, where);
  const toPage = useCallback((r: SearchResponse): Page => {
    const at = now?.() ?? new Date();
    return {
      items: r.results.map((x) => fromRanking(x, at)).filter((x): x is HubItem => !!x), hasMore: r.hasMore, understood: r.understood,
      wordsNotMatched: r.results.some((x) => x.flags.includes("words_not_matched")),
    };
  }, [now]);
  const doing = thingsOnly(state);
  const first = useAsync<Page>(key, async () => {
    const q = toThingsQuery(state, where);
    const read = async () => (q && loadThings ? (await loadThings(q)).activities : []);
    if (doing) return { items: [], things: await read(), hasMore: false, understood: null };
    // Things to do beside places and events are an extra: if they cannot be read, the rest still shows.
    const [page, things] = await Promise.all([load(toQuery(state, where, 0)).then(toPage), read().catch(() => [])]);
    return { ...page, things };
  });

  // Later pages belong to the same key; a new search starts again from page one.
  const pages = useMemo(() => (first.status === "ready" ? [first.data, ...(extra.key === key ? extra.pages : [])] : []), [first, extra, key]);
  const items = useMemo(() => dedupe(pages.flatMap((p) => p.items)), [pages]);
  const hasMore = pages.at(-1)?.hasMore ?? false;
  const loadMore = async () => {
    if (!key || more === "loading") return;
    setMore("loading");
    try {
      const page = await load(toQuery(state, where, items.length)).then(toPage);
      setExtra((e) => ({ key, pages: [...(e.key === key ? e.pages : []), page] }));
      setMore("idle");
    } catch {
      setMore("error");
    }
  };

  const set = (patch: Partial<SearchState>) => setState((s) => ({ ...s, ...patch }));
  const reset = () => {
    setTyped("");
    setState({ ...EMPTY });
  };

  const router = useRouter();
  const analytics = useOptionalAnalytics();
  const open = (item: HubItem, i: number) => {
    if (onOpen) onOpen(item, i);
    else if (analytics) openItem(router, analytics, item, "search", i);
  };

  const things = first.status === "ready" ? (first.data.things ?? []) : [];
  const openThing = (id: string) => (onOpenThing ? onOpenThing(id) : router.push(`/thing/${id}` as never));
  // Words no place or event matched are said, whether or not a thing to do did (as on the web).
  const wordsNotMatched = first.status === "ready" && !!first.data.wordsNotMatched;
  // Words that only things to do matched: they come first, above the stand-in places and events.
  const thingsFirst = wordsNotMatched && things.length > 0;

  const count = filterCount(state);
  const understood = first.status === "ready" ? understoodWords(first.data.understood ?? undefined) : [];

  return (
    <ScrollView testID="search-screen" contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
      <Text variant="title-1" heading>Search</Text>
      <TextField label="Search places, events and things to do" hideLabel icon="magnifying-glass" value={typed} onChangeText={setTyped}
        placeholder="Rooftop in Westlands, live music tonight..." maxLength={120} testID="search-input" />

      {doing ? (
        <ChipRow label="Kinds of things to do">
          <Chip selected onPress={() => setState((s) => forKinds(s, []))}>Things to do</Chip>
          {THING_KINDS.map((k) => (
            <Chip key={k.key} selected={state.thingKinds.includes(k.key)} onPress={() => set({ thingKinds: toggle(state.thingKinds, k.key) })}>{k.label}</Chip>
          ))}
        </ChipRow>
      ) : (
        <>
          <ChipRow label="Right now and kinds of place">
            <Chip selected={state.rightNow} icon="timer" onPress={() => set({ rightNow: !state.rightNow })}>Right Now</Chip>
            <Chip selected={false} onPress={() => setState((s) => forKinds(s, ["activity"]))}>Things to do</Chip>
            {CATEGORY_CHIPS.map((ch) => (
              <Chip key={ch.key} selected={state.categories.includes(ch.key)} onPress={() => set({ categories: toggle(state.categories, ch.key) })}>{ch.label}</Chip>
            ))}
          </ChipRow>
          <ChipRow label="Tags">
            {TAG_CHIPS.map((t) => (
              <Chip key={t.key} size="sm" selected={state.tags.includes(t.key)} onPress={() => set({ tags: toggle(state.tags, t.key) })}>{t.label}</Chip>
            ))}
          </ChipRow>
        </>
      )}

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <Button variant="secondary" size="sm" icon="sliders-horizontal" onPress={() => setSheet(true)} testID="open-filters">
          {count ? `Filters (${count})` : "Filters"}
        </Button>
        {doing ? null : (
          <View style={{ width: 160 }}>
            <SegmentedControl label="Show results as" options={[{ value: "list", label: "List" }, { value: "map", label: "Map" }]} value={view} onChange={(v) => setView(v as ViewMode)} />
          </View>
        )}
      </View>

      {state.rightNow ? (
        <Text variant="caption" color="muted" testID="right-now-note">
          Open by the hours we hold, within about 30 minutes of {where.lat !== undefined && where.lng !== undefined ? "you" : "the city centre"}. No live space info yet: call ahead for big groups.
        </Text>
      ) : null}
      {understood.length ? <Text variant="caption" color="muted" testID="understood">{`Read as: ${understood.join(", ")}`}</Text> : null}

      {blank ? (
        <Empty kind="quiet-feed" title="What are you after?" body="Type a place, a dish or a vibe, or pick Right Now or a chip." />
      ) : first.status === "loading" ? (
        <Loading label="Searching" />
      ) : first.status === "error" ? (
        <LoadError error={first.error} onRetry={first.reload} />
      ) : !items.length && !things.length ? (
        <Empty title="Nothing matches yet" body="Try fewer chips or filters, or other words." action="Clear all" onAction={reset} />
      ) : (
        <View style={{ gap: 10 }}>
          <Text variant="caption" color="muted" testID="search-count">{`${items.length + things.length}${hasMore ? "+" : ""} results`}</Text>
          {thingsFirst ? <Things things={things} onOpen={openThing} /> : null}
          {wordsNotMatched && items.length ? <Text variant="caption" color="muted" testID="words-not-matched">Your words didn't match any place or event, so these fit your chips and filters.</Text> : null}
          {!items.length ? null : view === "map" ? <ResultsMap items={items} onOpen={open} /> : (
            <View testID="results-list" style={{ gap: 8 }}>
              {items.map((it, i) => <ItemRow key={it.key} item={it} onPress={() => open(it, i)} testID={`result-${it.id}`} />)}
            </View>
          )}
          {hasMore ? (
            <Button variant="secondary" size="sm" loading={more === "loading"} onPress={loadMore} testID="load-more">
              {more === "error" ? "That didn't load. Try again" : "Show more"}
            </Button>
          ) : null}
          {things.length && !thingsFirst ?<Things things={things} onOpen={openThing} /> : null}
        </View>
      )}

      {sheet ? <FiltersSheet value={state} onClose={() => setSheet(false)} onApply={(next) => { setState(next); setSheet(false); }} /> : null}
    </ScrollView>
  );
}

/** Things to do in the results, each opening its own screen. They have no pins on the map. */
function Things({ things, onOpen }: { things: ActivityCard[]; onOpen: (id: string) => void }) {
  return (
    <View testID="search-things" style={{ gap: space[2] }}>
      <Text variant="title-3" heading>Things to do</Text>
      {things.map((a) => (
        <Pressable key={a.id} role="button" aria-label={a.title} onPress={() => onOpen(a.id)} testID={`search-thing-${a.id}`}>
          <Surface flat style={{ padding: space[4], gap: space[1] }}>
            <Text variant="body-lg">{a.title}</Text>
            <Text variant="caption" color="muted">{[a.kindName, a.placeName, a.areaName, thingPrice(a)].filter(Boolean).join(" · ")}</Text>
            <Text variant="caption" color="muted">{checkedLine(a.checkedAt) ?? "Not checked yet"}</Text>
            {a.advisory ? <Text variant="caption" color="muted">{a.advisory.message}</Text> : null}
          </Surface>
        </Pressable>
      ))}
    </View>
  );
}

function dedupe(items: HubItem[]): HubItem[] {
  const seen = new Set<string>();
  return items.filter((i) => (seen.has(i.key) ? false : (seen.add(i.key), true)));
}

/** The analytics client when the screen runs inside the shell; tests may render without it. */
function useOptionalAnalytics() {
  try {
    return useAnalytics();
  } catch {
    return null;
  }
}

/** The map view: the same results as the list, as pins; results with no point are listed under it. */
export function ResultsMap({ items, onOpen }: { items: HubItem[]; onOpen: (item: HubItem, i: number) => void }) {
  const { width } = useWindowDimensions();
  const [selected, setSelected] = useState<string | null>(null);
  const placed = useMemo(() => items.filter((i): i is Extract<HubItem, { lat: number | null }> => i.kind === "place" || i.kind === "event"), [items]);
  const { pinned, offMap } = splitForMap(placed);
  const others = items.filter((i) => i.kind !== "place" && i.kind !== "event");
  const pins: Pin[] = pinsFor(pinned);
  const chosen = pinned.find((p) => p.key === selected) ?? null;
  return (
    <View testID="results-map" style={{ gap: 8 }}>
      <View testID="map-pins" aria-label={`${pins.length} on the map`}>
        <AreaMap pins={pins} selected={selected} onSelect={(p) => setSelected(p.item.key)} width={Math.min(width - 32, 600)} height={320} />
      </View>
      {pins.map((p) => <View key={p.item.key} testID={`pin-${p.item.id}`} />)}
      {chosen ? <ItemRow item={chosen} onPress={() => onOpen(chosen, items.indexOf(chosen))} testID={`selected-${chosen.id}`} /> : null}
      {[...offMap, ...others].length ? (
        <View testID="off-map" style={{ gap: 8 }}>
          <Text variant="caption" color="muted">Not on the map (no exact spot yet)</Text>
          {[...offMap, ...others].map((it) => <ItemRow key={it.key} item={it} onPress={() => onOpen(it, items.indexOf(it))} testID={`offmap-${it.id}`} />)}
        </View>
      ) : null}
    </View>
  );
}

/** Every filter, in a bottom sheet. Nothing applies until "Show results". */
export function FiltersSheet({ value, onClose, onApply }: { value: SearchState; onClose: () => void; onApply: (s: SearchState) => void }) {
  const [d, setD] = useState(value);
  const set = (patch: Partial<SearchState>) => setD((x) => ({ ...x, ...patch }));
  return (
    <Sheet open onClose={onClose} title="Filters">
      <View style={{ gap: 14 }} testID="filters-sheet">
        <ChipRow label="Show">
          <Chip selected={d.kinds.length !== 1} onPress={() => setD((x) => forKinds(x, []))}>Everything</Chip>
          <Chip selected={d.kinds.length === 1 && d.kinds[0] === "place"} onPress={() => setD((x) => forKinds(x, ["place"]))}>Places</Chip>
          <Chip selected={d.kinds.length === 1 && d.kinds[0] === "event"} onPress={() => setD((x) => forKinds(x, ["event"]))}>Events</Chip>
          <Chip selected={thingsOnly(d)} onPress={() => setD((x) => forKinds(x, ["activity"]))}>Things to do</Chip>
        </ChipRow>
        {thingsOnly(d) ? (
          <>
            <Toggle label="Free" checked={d.free} onChange={(v) => set({ free: v })} />
            <Toggle label="Good with kids" checked={d.kids} onChange={(v) => set({ kids: v })} />
            <Toggle label="Can be booked or has tickets" checked={d.bookable} onChange={(v) => set({ bookable: v })} />
            <ChipRow label="The most a head">
              <Chip selected={!d.maxHead} onPress={() => set({ maxHead: 0 })}>Any</Chip>
              {HEAD_PRICES.map((p) => <Chip key={p} selected={d.maxHead === p} onPress={() => set({ maxHead: p })}>{`KSh ${p.toLocaleString("en-US")}`}</Chip>)}
            </ChipRow>
            <ChipRow label="How many are going">
              <Chip selected={!d.group} onPress={() => set({ group: 0 })}>Any</Chip>
              {GROUP_SIZES.map((n) => <Chip key={n} selected={d.group === n} onPress={() => set({ group: n })}>{String(n)}</Chip>)}
            </ChipRow>
            <ChipRow label="Indoor or outdoor">
              <Chip selected={!d.setting} onPress={() => set({ setting: null })}>Either</Chip>
              <Chip selected={d.setting === "indoor"} onPress={() => set({ setting: "indoor" })}>Indoor</Chip>
              <Chip selected={d.setting === "outdoor"} onPress={() => set({ setting: "outdoor" })}>Outdoor</Chip>
            </ChipRow>
            <TextField label="The youngest person going" keyboardType="number-pad" maxLength={2} testID="youngest-input"
              value={d.age === null ? "" : String(d.age)} onChangeText={(t) => { const n = t.replace(/\D/g, ""); set({ age: n ? Number(n) : null }); }} />
          </>
        ) : (
          <>
            <Toggle label="Open now" checked={d.openNow} onChange={(v) => set({ openNow: v })} />
            <Toggle label="Can book in the app" checked={d.bookable} onChange={(v) => set({ bookable: v })} />
            <ChipRow label="Price up to">
              <Chip selected={!d.maxPriceBand} onPress={() => set({ maxPriceBand: 0 })}>Any</Chip>
              {PRICE_BANDS.map((p) => <Chip key={p.band} selected={d.maxPriceBand === p.band} onPress={() => set({ maxPriceBand: p.band })}>{p.label}</Chip>)}
            </ChipRow>
            <ChipRow label="Plansy rating">
              <Chip selected={!d.minRating} onPress={() => set({ minRating: 0 })}>Any</Chip>
              {RATINGS.map((r) => <Chip key={r.min} selected={d.minRating === r.min} onPress={() => set({ minRating: r.min })}>{r.label}</Chip>)}
            </ChipRow>
          </>
        )}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button variant="secondary" onPress={() => setD(thingsOnly(d) ? { ...EMPTY, q: d.q, kinds: d.kinds, thingKinds: d.thingKinds } : { ...d, kinds: [], openNow: false, bookable: false, maxPriceBand: 0, minRating: 0 })}>Clear</Button>
          <Button onPress={() => onApply(d)} testID="apply-filters">Show results</Button>
        </View>
      </View>
    </Sheet>
  );
}

