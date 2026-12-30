/**
 * Screens 14 and 15: one feed as a list (New this week, Opening soon, This weekend, Business this
 * month, Deals, a collection, Events tonight, For you, Near you, Seen by friends) and Right Now.
 */
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { contextFor, TillyHeaderButton } from "@/src/features/ask/anywhere";
import { useAnalytics } from "@/src/shell/Shell";
import { Button, IconButton, List, Notice, Text, space, useTheme, type IconName } from "@/src/ui";
import { ItemRow } from "./components/ItemCard";
import { LocationAsk, PickAreaHint, WhereChip } from "./components/LocationParts";
import { Empty, FollowCrew, LoadError, ModeNote, RowsLoading } from "./components/Parts";
import { nav } from "@/src/features/me/nav";
import { itemKey, itemKind, type HubItem } from "./hub/cards";
import { loadFeed, type FeedPage, type Mode } from "./hub/feeds";
import { useHubLocation, type LocationState } from "./hub/location";
import { useLowData } from "./hub/lowData";
import { openItem, trackFeed } from "./hub/nav";
import { usePullRefresh, useRefresh } from "./hub/refresh";
import type { FeedName } from "./hub/routes";
import { saveNameOf, useSaves } from "./hub/saves";
import { notifyAfterSaveScroll } from "../suggest/afterSave";
import { useAsync, useHubSource, useWho } from "./hub/useHub";

/**
 * `usesLocation`: measured from the device or area. `asksLocation`: the screens where C-LOC is asked in
 * context (docs/legal/07: Near me and Right Now); other feeds use an answer already given.
 */
export const FEED_META: Record<FeedName, { title: string; sub?: string; icon: IconName; usesLocation?: boolean; asksLocation?: boolean; /** Said in a row on Tonight and Explore when the feed has nothing. */ empty: string; /** Rows of feeds outside the five and the collections stay out of sight when empty. */ quietWhenEmpty?: boolean }> = {
  for_you: { title: "For you", icon: "sparkle", usesLocation: true, empty: "Nothing for you yet." },
  friends: { title: "Seen by friends", sub: "Takes and visits from people you follow", icon: "eyes", empty: "Your friends haven't picked anything yet." },
  nearby: { title: "Near you", icon: "map-pin", usesLocation: true, asksLocation: true, empty: "Nothing near you yet." },
  trending: { title: "Trending this week", icon: "star", empty: "Nothing is trending yet." },
  collections: { title: "Collections", icon: "bookmark-simple", empty: "No collections yet. Come back soon." },
  right_now: { title: "Right now", icon: "timer", usesLocation: true, asksLocation: true, empty: "Nothing open found right now." },
  events_tonight: { title: "Events tonight", icon: "ticket", usesLocation: true, empty: "Nothing on tonight yet. Check back later." },
  new_this_week: { title: "New this week", sub: "Places and events we found in the last 7 days", icon: "sparkle", empty: "Nothing new this week yet." },
  opening_soon: { title: "Opening soon", sub: "Dated openings checked by our team. Dates can change.", icon: "clock", empty: "No openings listed yet.", quietWhenEmpty: true },
  this_weekend: { title: "This weekend", sub: "Friday 5pm to Sunday night", icon: "sun-horizon", empty: "Nothing listed for this weekend yet." },
  business_this_month: { title: "Business this month", sub: "Expos, talks and networking in the next 30 days", icon: "buildings", empty: "No business events listed yet.", quietWhenEmpty: true },
  deals: { title: "Deals and offers", sub: "Offers, soonest to end first. Each says when we last checked it: confirm with the venue.", icon: "sparkle", empty: "No offers right now.", quietWhenEmpty: true },
};

/**
 * Right now in words that claim no more than we know: "you" only from the phone's own location, a picked
 * area by its name, and nothing about distance otherwise. Places with unchecked hours are in the list too.
 */
export function rightNowWords(where: LocationState): { sub: string; empty: string } {
  const from = where.kind === "device" ? "you" : where.kind === "area" ? where.name : null;
  const open = "open for the next 90 minutes, or hours not checked yet";
  return {
    sub: from ? `A short trip from ${from}: ${open}` : `${open.charAt(0).toUpperCase()}${open.slice(1)}`,
    empty: from ? `Nothing open near ${from} right now.` : "Nothing open found right now.",
  };
}

export function FeedScreen({ feed, occasion, collectionId, title, onBack }: { feed: FeedName; occasion?: string; collectionId?: string; title?: string; onBack: () => void }) {
  const meta = FEED_META[feed];
  const src = useHubSource();
  const loc = useHubLocation();
  const nowWords = feed === "right_now" ? rightNowWords(loc.state) : null;
  const sub = nowWords?.sub ?? meta.sub;
  const router = useRouter();
  const analytics = useAnalytics();
  const saves = useSaves();
  const lowData = useLowData();
  const insets = useSafeAreaInsets();
  const c = useTheme().colors;
  const ready = !meta.usesLocation || loc.state.kind !== "loading";
  const who = useWho();
  const pull = usePullRefresh(insets.top + space[2]);
  // A pull starts the later pages again: only page 0 is reloaded in place.
  const epoch = useRefresh()?.epoch ?? 0;
  const key = ready ? `${who}:${feed}:${occasion ?? ""}:${collectionId ?? ""}:${loc.where.lat},${loc.where.lng}` : null;
  const first = useAsync(key, () => loadFeed(src, feed, loc.where, { page: 0, occasion, collectionId }));
  // Later pages for this key only; a new key (another area) starts again from page 0.
  const [later, setLater] = useState<{ key: string | null; pages: FeedPage[]; error: unknown; busy: boolean }>({ key: null, pages: [], error: null, busy: false });
  const laterKey = key === null ? null : `${key}#${epoch}`;
  const mine = later.key === laterKey ? later : { key: laterKey, pages: [] as FeedPage[], error: null, busy: false };
  const lastPage = mine.pages[mine.pages.length - 1] ?? (first.status === "ready" ? first.data : null);
  const items = useMemo(() => {
    const seen = new Set<string>();
    return [...(first.data?.items ?? []), ...mine.pages.flatMap((p) => p.items)].filter((i) => (seen.has(i.key) ? false : (seen.add(i.key), true)));
  }, [first.data, mine.pages]);
  const mode: Mode = first.data?.mode ?? "ranked";
  const loading = first.status === "loading" || mine.busy;
  const error = first.status === "error" ? first.error : mine.error;
  const page = first.data ?? null;
  const noFollows = feed === "friends" && page?.coldStart === "no_follows";

  // One page at a time: onEndReached can fire twice before a render (Android).
  const fetching = useRef(false);
  const more = async () => {
    if (fetching.current || loading || !lastPage?.hasMore || first.status !== "ready") return;
    fetching.current = true;
    const n = mine.pages.length + 1;
    setLater({ ...mine, busy: true, error: null });
    try {
      const r = await loadFeed(src, feed, loc.where, { page: n, occasion, collectionId });
      setLater((l) => (l.key === laterKey ? { key: laterKey, pages: [...l.pages, r], error: null, busy: false } : l));
    } catch (e) {
      setLater((l) => (l.key === laterKey ? { ...l, error: e, busy: false } : l));
    } finally {
      fetching.current = false;
    }
  };
  const retry = () => (first.status === "error" ? first.reload() : void more());

  useEffect(() => {
    const f = trackFeed(feed);
    if (f) analytics.track("feed_viewed", { feed: f });
  }, [analytics, feed]);

  const renderItem = useCallback((item: HubItem, index: number) => {
    const target = item.kind === "place" ? { placeId: item.id } : item.kind === "event" ? { eventId: item.id } : null;
    const notify = feed === "opening_soon" && item.kind === "place";
    return (
      <View style={{ marginBottom: space[3] }}>
        <ItemRow
          item={item}
          lowData={lowData}
          testID={`feed-item-${index}`}
          onPress={() => openItem(router, analytics, item, feed, index)}
          saved={target ? saves.isSaved(target) : undefined}
          onSave={target && !notify ? () => (saves.canSave ? void saves.toggle(target, saveNameOf(item)) : router.push("/welcome")) : undefined}
          extra={
            <>
              {item.kind === "place" && item.noLiveInfo ? <Text variant="caption" color="text-muted">No live space info yet. Call ahead if it matters.</Text> : null}
              {notify && target ? (
                <View style={{ marginTop: space[1], alignSelf: "flex-start" }}>
                  <Button size="sm" kind={saves.isSaved(target) ? "tinted" : "filled"} icon="bell" onPress={() => (saves.canSave ? void saves.toggle(target, undefined, { quiet: true }) : router.push("/welcome"))}>
                    {saves.isSaved(target) ? "We'll tell you when it opens" : "Notify me"}
                  </Button>
                </View>
              ) : null}
            </>
          }
        />
      </View>
    );
    // saves changes re-render through its store
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analytics, feed, lowData, router, saves.version, saves.canSave]);

  const header = (
    <View style={{ paddingTop: insets.top + space[2], paddingBottom: space[3], gap: space[2] }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[3], paddingHorizontal: space.gutter }}>
        <IconButton icon="caret-left" label="Back" onPress={onBack} />
        <View style={{ flex: 1 }}>
          <Text variant="title-1" heading>{title ?? meta.title}</Text>
        </View>
        {feed === "collections" ? <TillyHeaderButton context={contextFor("collection", { name: title ?? meta.title, id: collectionId ?? occasion })} /> : null}
      </View>
      <View style={{ gap: space[2], paddingHorizontal: space.gutter }}>
        {feed === "right_now" && mode === "basic" ? (
          <Text variant="body" color="text-2">Places near you. Opening hours and space aren't checked yet: call ahead.</Text>
        ) : sub ? <Text variant="body" color="text-2">{sub}</Text> : null}
        {meta.usesLocation ? <WhereChip /> : null}
      </View>
      {meta.asksLocation && loc.shouldAsk ? <View style={{ paddingHorizontal: space.gutter }}><LocationAsk /></View> : null}
      {meta.usesLocation ? <PickAreaHint /> : null}
      {saves.error ? <View style={{ paddingHorizontal: space.gutter }}><Notice tone="error" icon="warning-circle">{saves.error}</Notice></View> : null}
      {first.refreshError ? <View style={{ paddingHorizontal: space.gutter }}><Notice tone="error" icon="warning-circle">{"Couldn't refresh. This is the list we had."}</Notice></View> : null}
      {noFollows ? (
        <>
          <FollowCrew onAction={() => router.push(nav.people("following") as never)} />
          {items.length ? <Text variant="body" color="text-2" style={{ paddingHorizontal: space.gutter }}>Meanwhile, here's what trusted locals say.</Text> : null}
        </>
      ) : null}
    </View>
  );

  const isCollection = feed === "collections" && !!(collectionId || occasion);
  const empty = loading ? (
    <RowsLoading label={`Loading ${meta.title}`} picture={!lowData} />
  ) : error ? (
    <LoadError what="this list" error={error} onRetry={retry} />
  ) : mode === "none" ? (
    <Empty kind="quiet-feed" title={`${meta.title} is coming soon`} body="This list needs our new ranking, which isn't switched on yet. Explore has everything in the meantime." action="Back" onAction={onBack} />
  ) : noFollows ? <View /> : isCollection ? (
    <Empty title="This collection isn't available right now." body="It may be getting a fresh check. Look at the other collections, or come back soon." action="Back" onAction={onBack} />
  ) : feed === "collections" ? (
    <Empty title="No collections yet." body="Our team is still checking places for them. Come back soon." action="Back" onAction={onBack} />
  ) : (
    <Empty title="Nothing here right now." body={nowWords ? `${nowWords.empty} Try another area.` : "Check back later, or try Explore."} action="Back" onAction={onBack} />
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} testID={`feed-${feed}`}>
      {pull.ring}
      <List
        data={items}
        keyOf={itemKey}
        renderItem={renderItem}
        getItemType={itemKind}
        maintainVisibleContentPosition={{ disabled: true }}
        extraData={saves.version}
        ListHeaderComponent={header}
        refreshControl={pull.control}
        onScroll={(e) => { pull.onScroll(e); notifyAfterSaveScroll(e.nativeEvent.contentOffset.y); }}
        scrollEventThrottle={16}
        ListEmptyComponent={empty}
        ListFooterComponent={items.length ? (loading ? <RowsLoading rows={2} picture={!lowData} /> : mine.error ? <LoadError what="more" error={mine.error} onRetry={() => void more()} /> : <ModeNote mode={mode} />) : undefined}
        contentContainerStyle={{ paddingBottom: space[8] }}
        onEndReached={() => void more()}
        onEndReachedThreshold={0.6}
      />
    </View>
  );
}
