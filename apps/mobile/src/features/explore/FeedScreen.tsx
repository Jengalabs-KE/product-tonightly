/**
 * Screens 14 and 15: one feed as a list (New this week, Opening soon, This weekend, Business this
 * month, Deals, a collection, Events tonight, For you, Near you, Seen by friends) and Right Now.
 */
import { Button, IconButton, Notice, Text, type IconName } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Platform, View, type ListRenderItemInfo } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@tonightly/ui-native";
import { useAnalytics } from "@/src/shell/Shell";
import { ItemRow } from "./components/ItemCard";
import { WhereChip, LocationAsk } from "./components/LocationParts";
import { Empty, LoadError, Loading, ModeNote } from "./components/Parts";
import type { HubItem } from "./hub/cards";
import { loadFeed, type FeedPage, type Mode } from "./hub/feeds";
import { useHubLocation } from "./hub/location";
import { useLowData } from "./hub/lowData";
import { openItem, trackFeed } from "./hub/nav";
import type { FeedName } from "./hub/routes";
import { useSaves } from "./hub/saves";
import { useHubSource } from "./hub/useHub";

export const FEED_META: Record<FeedName, { title: string; sub?: string; icon: IconName; usesLocation?: boolean }> = {
  for_you: { title: "For you", icon: "sparkle", usesLocation: true },
  friends: { title: "Seen by friends", sub: "Takes and visits from people you follow", icon: "eyes" },
  nearby: { title: "Near you", icon: "map-pin", usesLocation: true },
  trending: { title: "Trending this week", icon: "star" },
  collections: { title: "Collections", icon: "bookmark-simple" },
  right_now: { title: "Right now", sub: "Open for the next 90 minutes, within 30 minutes of you", icon: "timer", usesLocation: true },
  events_tonight: { title: "Events tonight", icon: "ticket", usesLocation: true },
  new_this_week: { title: "New this week", sub: "Places and events we found in the last 7 days", icon: "sparkle" },
  opening_soon: { title: "Opening soon", sub: "Dated openings checked by our team. Dates can change.", icon: "clock" },
  this_weekend: { title: "This weekend", sub: "Friday 5pm to Sunday night", icon: "sun-horizon" },
  business_this_month: { title: "Business this month", sub: "Expos, talks and networking in the next 30 days", icon: "buildings" },
  deals: { title: "Deals and offers", sub: "Live offers, soonest to end first. Offers are always labelled.", icon: "sparkle" },
};

export function FeedScreen({ feed, occasion, collectionId, title, onBack }: { feed: FeedName; occasion?: string; collectionId?: string; title?: string; onBack: () => void }) {
  const meta = FEED_META[feed];
  const src = useHubSource();
  const loc = useHubLocation();
  const router = useRouter();
  const analytics = useAnalytics();
  const saves = useSaves();
  const lowData = useLowData();
  const insets = useSafeAreaInsets();
  const c = useTheme().colors;
  const [items, setItems] = useState<HubItem[]>([]);
  const [page, setPage] = useState<FeedPage | null>(null);
  const [mode, setMode] = useState<Mode>("ranked");
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const whereKey = `${loc.where.lat},${loc.where.lng}`;

  const load = useCallback(async (n: number) => {
    const my = ++seq.current;
    setLoading(true);
    setError(null);
    try {
      const r = await loadFeed(src, feed, loc.where, { page: n, occasion, collectionId });
      if (my !== seq.current) return;
      setPage({ ...r, items: [] });
      setMode(r.mode);
      setItems((old) => {
        const merged = n === 0 ? r.items : [...old, ...r.items];
        const seen = new Set<string>();
        return merged.filter((i) => (seen.has(i.key) ? false : (seen.add(i.key), true)));
      });
    } catch (e) {
      if (my === seq.current) setError(e);
    } finally {
      if (my === seq.current) setLoading(false);
    }
    // whereKey stands for loc.where
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, feed, occasion, collectionId, whereKey]);

  const pageNo = useRef(0);
  useEffect(() => {
    if (meta.usesLocation && loc.state.kind === "loading") return;
    pageNo.current = 0;
    void load(0);
  }, [load, loc.state.kind, meta.usesLocation]);

  useEffect(() => {
    const f = trackFeed(feed);
    if (f) analytics.track("feed_viewed", { feed: f });
  }, [analytics, feed]);

  const more = () => {
    if (loading || !page?.hasMore) return;
    pageNo.current += 1;
    void load(pageNo.current);
  };

  const renderItem = useCallback(({ item, index }: ListRenderItemInfo<HubItem>) => {
    const target = item.kind === "place" ? { placeId: item.id } : item.kind === "event" ? { eventId: item.id } : null;
    const notify = feed === "opening_soon" && item.kind === "place";
    return (
      <View style={{ marginBottom: 12 }}>
        <ItemRow
          item={item}
          lowData={lowData}
          testID={`feed-item-${index}`}
          onPress={() => openItem(router, analytics, item, feed, index)}
          saved={target ? saves.isSaved(target) : undefined}
          onSave={target && !notify ? () => (saves.canSave ? void saves.toggle(target) : router.push("/welcome")) : undefined}
          extra={
            <>
              {item.kind === "place" && item.noLiveInfo ? <Text variant="caption" color="muted">No live space info yet. Call ahead if it matters.</Text> : null}
              {notify && target ? (
                <View style={{ marginTop: 6, alignSelf: "flex-start" }}>
                  <Button size="xs" variant={saves.isSaved(target) ? "secondary" : "primary"} icon="bell" onPress={() => (saves.canSave ? void saves.toggle(target) : router.push("/welcome"))}>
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
    <View style={{ paddingTop: insets.top + 6, paddingBottom: 12, gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <IconButton icon="caret-left" label="Back" onPress={onBack} />
        <View style={{ flex: 1 }}>
          <Text variant="title-2" heading>{title ?? meta.title}</Text>
        </View>
      </View>
      {meta.sub ? <Text variant="body" color="text-2">{meta.sub}</Text> : null}
      {meta.usesLocation ? <WhereChip /> : null}
      {meta.usesLocation && loc.state.kind === "ask" ? <LocationAsk /> : null}
      {saves.error ? <Notice tone="error" icon="warning-circle">{saves.error}</Notice> : null}
    </View>
  );

  const empty = loading ? (
    <Loading label={`Loading ${meta.title}`} />
  ) : error ? (
    <LoadError error={error} onRetry={() => void load(0)} />
  ) : mode === "none" ? (
    <Empty kind="quiet-feed" title={`${meta.title} is coming soon`} body="This list needs our new ranking, which isn't switched on yet. Explore has everything in the meantime." action="Go to Explore" onAction={onBack} />
  ) : feed === "friends" && page?.coldStart === "no_follows" ? (
    <Empty kind="quiet-feed" title="Your feed is quiet." body="Follow friends to see where they've been. Until then, here's what trusted locals say." />
  ) : (
    <Empty title="Nothing here right now." body={feed === "right_now" ? "Nothing open with space near you. Try another area." : "Check back later, or try Explore."} action="Go to Explore" onAction={onBack} />
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} testID={`feed-${feed}`}>
      <FlatList
        data={items}
        keyExtractor={(i) => i.key}
        renderItem={renderItem}
        extraData={saves.version}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={items.length ? (loading ? <Loading height={60} /> : <ModeNote mode={mode} />) : undefined}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 32 }}
        onEndReached={more}
        onEndReachedThreshold={0.6}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={7}
        removeClippedSubviews={Platform.OS === "android"}
      />
    </View>
  );
}
