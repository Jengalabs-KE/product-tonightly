/**
 * Search (V26 "Find it fast"): one search bar, Right Now, category and tag chips, a filters sheet,
 * and the same results as a list or on the map. Every call goes to the real search route
 * (`GET /search`); its rows become the hub's cards, so source and "checked" show on each one.
 * Things to do come from `GET /activities` and are listed in their own section.
 */
import { THING_KINDS, type ActivityCard, type ResponseOf } from "@tonightly/contracts";
import { Button, Chip, ChipRow, SegmentedControl, Sheet, Text, TextField, Toggle } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { View, useWindowDimensions } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAnalytics, useSaidUnder18 } from "@/src/shell/Shell";
import { IconButton, List, ListRowSkeleton, MOTION, Pressable, Surface, space } from "@/src/ui";
import { fadeTo } from "@/src/ui/motion";
import { AreaMap, pinsFor, type Pin } from "../explore/components/AreaMap";
import { ItemRow } from "../explore/components/ItemCard";
import { Empty, LoadError } from "../explore/components/Parts";
import { fromRanking, type HubItem } from "../explore/hub/cards";
import { openItem } from "../explore/hub/nav";
import { useAsync, useHubSource } from "../explore/hub/useHub";
import { addNext } from "../me/data/pages";
import { listedLine, thingPrice } from "../thing/words";
import { useBookingWords } from "../plan/booking/words";
import {
  CATEGORY_CHIPS, CUT_WORDS, EMPTY, GROUP_SIZES, HEAD_PRICES, MAX_OFFSET, PAGE, PRICE_BANDS, RATINGS, TAG_CHIPS, THINGS_FAILED, THINGS_LIMIT, filterCount, forKinds, isBlank, keyOf, splitForMap, thingsOnly,
  toQuery, toThingsQuery, toggle, understoodWords,
  type SearchQueryIn, type SearchState, type ThingsQueryIn, type View as ViewMode, type Where,
} from "./model";

export type SearchResponse = ResponseOf<"search">;
export type SearchLoader = (query: SearchQueryIn) => Promise<SearchResponse>;

export type ThingsLoader = (query: ThingsQueryIn) => Promise<ResponseOf<"listActivities">>;

/** `thingsCut`: there are more things to do than came. `thingsFailed`: they could not be read beside the places. */
type Page = { items: HubItem[]; things?: ActivityCard[]; thingsCut?: boolean; thingsFailed?: boolean; hasMore: boolean; understood: SearchResponse["understood"] | null; wordsNotMatched?: boolean };

/** How faint the last results are while the next search runs. */
const STALE_OPACITY = 0.5;
const NO_PAGES: Page[] = [];
const rowKey = (i: HubItem) => i.key;
/** A result row brings its own side gap; the page already has one, so it is taken back and every edge lines up. */
const EDGE = { marginHorizontal: -space.gutter };
const hasResults = (p: Page | undefined) => !!p && (p.items.length > 0 || !!p.things?.length);
/**
 * Words with nothing the search reads in them (an emoji, "!!!", letters of another alphabet) cannot be matched. The
 * route keeps only a to z and 0 to 9 once accents are off, and drops the rest without saying so.
 */
const wordless = (q: string) => !!q && !/[a-z0-9]/.test(q.normalize("NFKD").toLowerCase());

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
  // "Show more", by the search and the end of its list it was pressed for.
  const [more, setMore] = useState<Record<string, "loading" | "error" | undefined>>({});

  // Typing waits 350 ms before searching.
  useEffect(() => {
    const t = setTimeout(() => setState((s) => (s.q === typed.trim() ? s : { ...s, q: typed.trim() })), 350);
    return () => clearTimeout(t);
  }, [typed]);

  const blank = isBlank(state);
  const young = useSaidUnder18();
  // With nothing else picked, such words have no answer: the route would read them as no words and list anything.
  const nothingToAsk = wordless(state.q) && isBlank({ ...state, q: "" });
  const key = blank ? null : `${keyOf(state, where)}${young ? ":u18" : ""}`;
  const keyNow = useRef(key);
  useEffect(() => {
    keyNow.current = key;
  }, [key]);
  const toPage = useCallback((r: SearchResponse): Page => {
    const at = now?.() ?? new Date();
    return {
      items: r.results.map((x) => fromRanking(x, at)).filter((x): x is HubItem => !!x), hasMore: r.hasMore, understood: r.understood,
      wordsNotMatched: r.results.some((x) => x.flags.includes("words_not_matched")),
    };
  }, [now]);
  const doing = thingsOnly(state);
  const first = useAsync<Page>(key, async () => {
    if (nothingToAsk) return { items: [], things: [], hasMore: false, understood: null };
    const q = toThingsQuery(state, where);
    const read = async (): Promise<Pick<Page, "things" | "thingsCut" | "thingsFailed">> => {
      if (!q || !loadThings) return { things: [] };
      const r = await loadThings(q);
      // A server that does not say yet: a full answer may have been cut.
      return { things: r.activities, thingsCut: r.hasMore ?? r.activities.length >= THINGS_LIMIT };
    };
    if (doing) return { items: [], ...(await read()), hasMore: false, understood: null };
    // Things to do beside places and events are an extra: if they cannot be read, the rest still shows,
    // and a line says that they are missing.
    const [page, things] = await Promise.all([load(toQuery(state, where, 0)).then(toPage), read().catch(() => ({ things: [], thingsFailed: true }))]);
    return { ...page, ...things };
  });

  // Later pages belong to the same key; a new search starts again from page one.
  const ready = first.status === "ready" ? first.data : null;
  const answered = useMemo(() => (ready ? [ready, ...(extra.key === key ? extra.pages : [])] : null), [ready, extra, key]);
  // The last answer stays on screen, faint, until the next one arrives, so typing does not clear the results.
  const [kept, setKept] = useState<Page[] | null>(null);
  // Not across the "I'm under 18" switch: the last answer may hold 18+ places.
  const [keptFor, setKeptFor] = useState(young);
  if (keptFor !== young) {
    setKeptFor(young);
    setKept(null);
  }
  else if (answered && answered !== kept) setKept(answered);
  else if (kept && (blank || first.status === "error")) setKept(null);
  const stale = !blank && first.status === "loading" && hasResults(kept?.[0]);
  const pages = answered ?? (stale ? kept! : NO_PAGES);
  const items = useMemo(() => dedupe(pages.flatMap((p) => p.items)), [pages]);
  const hasMore = !stale && (pages.at(-1)?.hasMore ?? false);
  // Counted by the pages read, not the rows held: the server leaves rows out after it has cut a page.
  const skip = pages.length * PAGE;
  // The server still has rows, but it skips no further: this list is cut, not over.
  const cut = hasMore && skip > MAX_OFFSET;
  const end = `${skip} ${key}`;
  // A failed page belongs to the list and the end it failed under: any other one starts clean.
  if (Object.entries(more).some(([k, v]) => k !== end && v === "error")) {
    setMore((m) => Object.fromEntries(Object.entries(m).filter(([k, v]) => k === end || v !== "error")));
  }
  const loadMore = async () => {
    if (!key || more[end] === "loading") return;
    setMore((m) => ({ ...m, [end]: "loading" }));
    try {
      const page = await load(toQuery(state, where, skip)).then(toPage);
      // Another search by now: its own later pages stay as they are. So do those of this one, if it was opened again
      // and has not been read as far as this page yet.
      if (keyNow.current === key) {
        setExtra((e) => {
          const held = e.key === key ? e.pages : [];
          return addNext(e, (1 + held.length) * PAGE, skip, () => ({ key, pages: [...held, page] }));
        });
      }
      setMore((m) => ({ ...m, [end]: undefined }));
    } catch {
      setMore((m) => ({ ...m, [end]: "error" }));
    }
  };

  const dim = useSharedValue(1);
  useEffect(() => {
    dim.set(fadeTo(stale ? STALE_OPACITY : 1, MOTION.state));
  }, [stale, dim]);
  const dimmed = useAnimatedStyle(() => ({ opacity: dim.get() }), [dim]);

  const set = (patch: Partial<SearchState>) => setState((s) => ({ ...s, ...patch }));
  const reset = () => {
    setTyped("");
    setState({ ...EMPTY });
  };

  const router = useRouter();
  const insets = useSafeAreaInsets();
  const back = () => (router.canGoBack() ? router.back() : router.replace("/explore" as never));
  const analytics = useOptionalAnalytics();
  const open = (item: HubItem, i: number) => {
    if (onOpen) onOpen(item, i);
    else if (analytics) openItem(router, analytics, item, "search", i);
  };

  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  });
  const row = useCallback((it: HubItem, i: number) => (
    <Animated.View style={[EDGE, dimmed]}><ItemRow item={it} onPress={() => openRef.current(it, i)} testID={`result-${it.id}`} /></Animated.View>
  ), [dimmed]);

  const things = pages[0]?.things ?? [];
  // There are more things to do, which this list cannot reach.
  const thingsCut = !!pages[0]?.thingsCut;
  const anyThings = things.length > 0 || thingsCut;
  const moreState = more[end];
  const openThing = (id: string) => (onOpenThing ? onOpenThing(id) : router.push(`/thing/${id}` as never));
  // Words no place or event matched are said, whether or not a thing to do did (as on the web).
  // The route drops wordless words without saying so, so the page says it for itself.
  const wordsNotMatched = !!pages[0]?.wordsNotMatched || wordless(state.q);
  // Words that only things to do matched: they come first, above the stand-in places and events.
  const thingsFirst = wordsNotMatched && things.length > 0;

  const count = filterCount(state);
  const understood = understoodWords(pages[0]?.understood ?? undefined);

  // What is under the controls: nothing asked yet, a failure, the first wait, nothing found, or results.
  const none = !items.length && !things.length;
  // A page can come with every row left out and more behind it: that is not "nothing matches".
  const showing = !blank && (stale || (first.status === "ready" && (!none || hasMore || thingsCut)));
  const listed = showing && view !== "map";

  const header = (
    <View style={{ gap: 12, paddingBottom: listed && items.length ? 10 : 0 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
        <IconButton icon="caret-left" label="Back" onPress={back} />
        <Text variant="title-1" heading>Search</Text>
      </View>
      <TextField label="Search places, events and things to do" hideLabel icon="magnifying-glass" value={typed} onChangeText={setTyped}
        placeholder="Rooftop in Westlands, live music tonight..." maxLength={120} testID="search-input"
        trailing={typed ? <IconButton icon="x" label="Clear search" onPress={() => { setTyped(""); set({ q: "" }); }} /> : undefined} />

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
      {understood.length ? <Animated.View style={dimmed}><Text variant="caption" color="muted" testID="understood">{`Read as: ${understood.join(", ")}`}</Text></Animated.View> : null}

      {!stale && pages[0]?.thingsFailed ? <Text variant="caption" color="muted" testID="search-things-failed">{THINGS_FAILED}</Text> : null}

      {blank ? (
        <Empty kind="quiet-feed" title="What are you after?" body="Type a place, a dish or a vibe, or pick Right Now or a chip." />
      ) : first.status === "error" ? (
        <LoadError what="your search" error={first.error} onRetry={first.reload} />
      ) : first.status === "loading" && !stale ? (
        <View style={{ marginHorizontal: -16 }}><ListRowSkeleton label="Searching" rows={4} lead={76} /></View>
      ) : !showing ? (
        <Empty title="Nothing matches yet" body="Try fewer chips or filters, or other words." action="Clear all" onAction={reset} />
      ) : (
        <Animated.View style={[{ gap: 10 }, dimmed]} aria-busy={stale}>
          <Text variant="caption" color="muted" testID="search-count">{stale ? "Searching…" : none ? "Nothing to show yet. There may be more." : `${items.length + things.length}${hasMore || thingsCut ? "+" : ""} results`}</Text>
          {thingsFirst ? <Things things={things} cut={thingsCut} onOpen={openThing} /> : null}
          {wordsNotMatched && items.length ? <Text variant="caption" color="muted" testID="words-not-matched">Your words didn't match any place or event, so these fit your chips and filters.</Text> : null}
          {!items.length || view !== "map" ? null : <ResultsMap items={items} onOpen={open} />}
        </Animated.View>
      )}
    </View>
  );
  const footer = showing ? (
    <Animated.View style={[{ gap: 10, paddingTop: 10 }, dimmed]}>
      {cut ? (
        <Text variant="caption" color="muted" testID="search-cut">{CUT_WORDS}</Text>
      ) : hasMore ? (
        <Button variant="secondary" size="sm" loading={moreState === "loading"} onPress={loadMore} testID="load-more">
          {moreState === "error" ? "That didn't load. Try again" : "Show more"}
        </Button>
      ) : null}
      {anyThings && !thingsFirst ? <Things things={things} cut={thingsCut} onOpen={openThing} /> : null}
    </Animated.View>
  ) : null;

  return (
    <View style={{ flex: 1 }}>
      {/* A recycling list, so a long run of results stays quick. The controls are its header. */}
      <List
        testID="search-screen"
        data={listed ? items : []}
        keyOf={rowKey}
        renderItem={row}
        gap={8}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        // Under the status bar, so the Back button can be tapped on a phone with a notch.
        contentContainerStyle={{ padding: 16, paddingTop: insets.top + space[2] }}
        keyboardShouldPersistTaps="handled"
        maintainVisibleContentPosition={{ disabled: true }}
      />
      {sheet ? <FiltersSheet value={state} onClose={() => setSheet(false)} onApply={(next) => { setState(next); setSheet(false); }} /> : null}
    </View>
  );
}

/** A group of choices under its own title, so two groups that both start with "Any" can be told apart. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: space[2] }}>
      <Text variant="caption" color="muted" weight={700}>{title}</Text>
      <ChipRow label={title}>{children}</ChipRow>
    </View>
  );
}

/** Things to do in the results, each opening its own screen. They have no pins on the map. */
function Things({ things, cut, onOpen }: { things: ActivityCard[]; cut: boolean; onOpen: (id: string) => void }) {
  return (
    <View testID="search-things" style={{ gap: space[2] }}>
      <Text variant="title-3" heading>Things to do</Text>
      {things.map((a) => (
        <Pressable key={a.id} role="button" feedback="dim" aria-label={a.title} onPress={() => onOpen(a.id)} testID={`search-thing-${a.id}`}>
          <Surface flat style={{ padding: space[4], gap: space[1] }}>
            <Text variant="body-lg">{a.title}</Text>
            <Text variant="caption" color="muted">{[a.kindName, a.placeName, a.areaName, thingPrice(a)].filter(Boolean).join(" · ")}</Text>
            <Text variant="caption" color="muted">{listedLine(a.checkedAt) ?? "Not checked yet"}</Text>
            {a.advisory ? <Text variant="caption" color="muted">{a.advisory.message}</Text> : null}
          </Surface>
        </Pressable>
      ))}
      {cut ? <Text variant="caption" color="muted" testID="search-things-cut">{CUT_WORDS}</Text> : null}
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
      {chosen ? <View style={EDGE}><ItemRow item={chosen} onPress={() => onOpen(chosen, items.indexOf(chosen))} testID={`selected-${chosen.id}`} /></View> : null}
      {[...offMap, ...others].length ? (
        <View testID="off-map" style={{ gap: 8 }}>
          <Text variant="caption" color="muted">Not on the map (no exact spot yet)</Text>
          {[...offMap, ...others].map((it) => <View key={it.key} style={EDGE}><ItemRow item={it} onPress={() => onOpen(it, items.indexOf(it))} testID={`offmap-${it.id}`} /></View>)}
        </View>
      ) : null}
    </View>
  );
}

/** Every filter, in a bottom sheet. Nothing applies until "Show results". */
export function FiltersSheet({ value, onClose, onApply }: { value: SearchState; onClose: () => void; onApply: (s: SearchState) => void }) {
  const words = useBookingWords();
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
            <Group title="The most a head">
              <Chip selected={!d.maxHead} onPress={() => set({ maxHead: 0 })}>Any</Chip>
              {HEAD_PRICES.map((p) => <Chip key={p} selected={d.maxHead === p} onPress={() => set({ maxHead: p })}>{`KSh ${p.toLocaleString("en-US")}`}</Chip>)}
            </Group>
            <Group title="How many are going">
              <Chip selected={!d.group} onPress={() => set({ group: 0 })}>Any</Chip>
              {GROUP_SIZES.map((n) => <Chip key={n} selected={d.group === n} onPress={() => set({ group: n })}>{String(n)}</Chip>)}
            </Group>
            <Group title="Indoor or outdoor">
              <Chip selected={!d.setting} onPress={() => set({ setting: null })}>Either</Chip>
              <Chip selected={d.setting === "indoor"} onPress={() => set({ setting: "indoor" })}>Indoor</Chip>
              <Chip selected={d.setting === "outdoor"} onPress={() => set({ setting: "outdoor" })}>Outdoor</Chip>
            </Group>
            <TextField label="The youngest person going" keyboardType="number-pad" maxLength={2} testID="youngest-input"
              value={d.age === null ? "" : String(d.age)} onChangeText={(t) => { const n = t.replace(/\D/g, ""); set({ age: n ? Number(n) : null }); }} />
          </>
        ) : (
          <>
            <Toggle label="Open now" checked={d.openNow} onChange={(v) => set({ openNow: v })} />
            <Toggle label={words.searchBookable} checked={d.bookable} onChange={(v) => set({ bookable: v })} />
            <Group title="Price up to">
              <Chip selected={!d.maxPriceBand} onPress={() => set({ maxPriceBand: 0 })}>Any</Chip>
              {PRICE_BANDS.map((p) => <Chip key={p.band} selected={d.maxPriceBand === p.band} onPress={() => set({ maxPriceBand: p.band })}>{p.label}</Chip>)}
            </Group>
            <Group title="Plansy rating">
              <Chip selected={!d.minRating} onPress={() => set({ minRating: 0 })}>Any</Chip>
              {RATINGS.map((r) => <Chip key={r.min} selected={d.minRating === r.min} onPress={() => set({ minRating: r.min })}>{r.label}</Chip>)}
            </Group>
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

