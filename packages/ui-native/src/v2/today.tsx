import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { tokens } from "./tokens";
import { useTheme } from "./theme";
import { Avatar, Text } from "./base";
import { CollectionTile, EventCard, FeedRow, PlaceCard, PlanCard, TakeCard, TrendingCard } from "./cards";
import { BUZZ_FOOTNOTE, FRIENDS_EMPTY, TODAY_SECTIONS, TRENDING_NOTE, type PlanSummary, type TodayFeedData, type TodaySectionId, type TrendingItem } from "./feed";
import { GroupedList, LargeTitleHeader, SearchField, Shelf, TabBar, useCollapsingTitle, type TabKey } from "./structure";

export type TodayFeedProps = {
  data: TodayFeedData;
  /** The city in "Trending in ..." (Nairobi at launch). */
  city?: string;
  /** The buzz label for a trending item (the buzz component, built on its own). Leave out to show no label. */
  renderBuzz?: (item: TrendingItem) => ReactNode;
  /** A card or row was tapped. */
  onOpen?: (section: TodaySectionId, id: string) => void;
  /** "See all" on a section (on friends it opens Seen). */
  onSeeAll?: (section: TodaySectionId) => void;
  onWantToGo?: (takeId: string) => void;
};

/**
 * The Today feed of decision 42, as one section list under the live plan:
 * Tonight near you, Trending in <city>, This weekend, From your friends, New this week, Collections.
 * A section with nothing to show is left out, except "From your friends", which says how to fill it.
 * While a section loads it keeps its place with skeleton cards.
 */
export function TodayFeed({ data, city = "Nairobi", renderBuzz, onOpen, onSeeAll, onWantToGo }: TodayFeedProps) {
  const open = (s: TodaySectionId, id: string) => () => onOpen?.(s, id);
  const seeAll = (s: TodaySectionId) => (onSeeAll ? () => onSeeAll(s) : undefined);
  const trendingShown = data.trending.items.length > 0;

  const render: Record<TodaySectionId, (title: string) => ReactNode> = {
    tonight: (title) => (
      <Shelf key="tonight" testID="today-tonight" title={title} onSeeAll={seeAll("tonight")} loading={data.tonight.loading} skeleton={{ width: 156, height: 195 }}>
        {data.tonight.items.map((p) => <PlaceCard key={p.id} title={p.title} meta={p.meta} photo={p.photo} tag={p.tag} tagKind={p.tagKind} width={156} onPress={open("tonight", p.id)} />)}
      </Shelf>
    ),
    trending: (title) => (
      <Shelf key="trending" testID="today-trending" title={title} subtitle={TRENDING_NOTE} onSeeAll={seeAll("trending")} loading={data.trending.loading} skeleton={{ width: 248, height: 300 }}>
        {data.trending.items.map((t) => <TrendingCard key={t.id} title={t.title} meta={t.meta} photo={t.photo} why={t.why} buzz={renderBuzz?.(t)} onPress={open("trending", t.id)} />)}
      </Shelf>
    ),
    weekend: (title) => (
      <Shelf key="weekend" testID="today-weekend" title={title} onSeeAll={seeAll("weekend")} loading={data.weekend.loading} skeleton={{ width: 200, height: 250 }}>
        {data.weekend.items.map((e) => <EventCard key={e.id} title={e.title} meta={e.meta} photo={e.photo} date={e.date} width={200} onPress={open("weekend", e.id)} />)}
      </Shelf>
    ),
    friends: (title) => {
      const f = data.friends;
      return (
        <Shelf key="friends" testID="today-friends" title={title} onSeeAll={seeAll("friends")} loading={f.loading} layout="stack" emptyText={FRIENDS_EMPTY} skeleton={{ width: 300, height: 220 }}>
          {f.takes.length || f.rows.length ? (
            <View style={{ gap: 12 }}>
              {f.takes.map((k) => (
                <TakeCard key={k.id} author={k.author} place={k.place} when={k.when} kind={k.kind} photo={k.photo} rating={k.rating} criteria={k.criteria} text={k.text} reactions={k.reactions}
                  onPress={open("friends", k.id)} onWantToGo={onWantToGo ? () => onWantToGo(k.id) : undefined} />
              ))}
              {f.rows.length ? (
                <GroupedList>
                  {f.rows.map((r) => <FeedRow key={r.id} person={r.person} action={r.action} sub={r.sub} thumb={r.thumb} onPress={open("friends", r.id)} />)}
                </GroupedList>
              ) : null}
            </View>
          ) : null}
        </Shelf>
      );
    },
    fresh: (title) => (
      <Shelf key="fresh" testID="today-fresh" title={title} onSeeAll={seeAll("fresh")} loading={data.fresh.loading} skeleton={{ width: 168, height: 168 }}>
        {data.fresh.items.map((p) => <PlaceCard key={p.id} title={p.title} meta={p.meta} photo={p.photo} tag={p.tag} tagKind={p.tagKind} width={168} ratio={1} onPress={open("fresh", p.id)} />)}
      </Shelf>
    ),
    collections: (title) => {
      const items = data.collections.items;
      const rows = [items.slice(0, 2), items.slice(2, 4)].filter((r) => r.length);
      return (
        <Shelf key="collections" testID="today-collections" title={title} onSeeAll={seeAll("collections")} loading={data.collections.loading} layout="stack" skeleton={{ width: 170, height: 110 }}>
          {items.length ? (
            <View style={{ gap: 12, paddingHorizontal: tokens.space.gutter }}>
              {rows.map((row, i) => (
                <View key={i} style={{ flexDirection: "row", gap: 12 }}>
                  {row.map((c) => <CollectionTile key={c.id} title={c.title} count={c.count} photo={c.photo} onPress={open("collections", c.id)} />)}
                  {row.length === 1 ? <View style={{ flex: 1 }} /> : null}
                </View>
              ))}
            </View>
          ) : null}
        </Shelf>
      );
    },
  };

  return (
    <View testID="today-feed">
      {TODAY_SECTIONS.map((s) => render[s.id](s.title(city)))}
      {trendingShown ? <Text variant="footnote" color="text-muted" style={{ textAlign: "center", marginTop: 24, marginBottom: 8, paddingHorizontal: tokens.space.gutter }}>{BUZZ_FOOTNOTE}</Text> : null}
    </View>
  );
}

export type TodayScreenProps = TodayFeedProps & {
  /** The area under the title ("Westlands"); undefined while location loads. */
  area?: string;
  areaLoading?: boolean;
  /** The live plan; null when there is none; undefined while it loads. */
  plan: PlanSummary | null | undefined;
  planAction?: string;
  me?: { name: string; photo?: string | null };
  activeTab?: TabKey;
  onTab?: (key: TabKey) => void;
  onAsk?: () => void;
  /** Ask by voice (the mic in the Ask Plansy field). */
  onVoice?: () => void;
  onArea?: () => void;
  onPlan?: () => void;
  onPlanAction?: () => void;
  onStartPlan?: () => void;
  topInset?: number;
  bottomInset?: number;
};

/** Today, composed: large title with the area, Ask Plansy, the live plan, the feed, the tab bar. */
export function TodayScreen({ area, areaLoading, plan, planAction = "Pick your spot", me, activeTab = "today", onTab, onAsk, onVoice, onArea, onPlan, onPlanAction, onStartPlan, topInset = 0, bottomInset = 0, ...feed }: TodayScreenProps) {
  const theme = useTheme();
  const { collapsed, onScroll } = useCollapsingTitle();
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingTop: topInset + 52, paddingBottom: 128 + bottomInset }}>
        <LargeTitleHeader title="Today" part="title" subtitle={area} loading={areaLoading} onSubtitlePress={onArea} />
        <View style={{ paddingHorizontal: tokens.space.gutter, marginTop: 12 }}><SearchField onPress={onAsk} onMic={onVoice} /></View>
        <View style={{ marginTop: 20 }}>
          <PlanCard plan={plan ?? null} loading={plan === undefined} action={planAction} onAction={onPlanAction} onPress={onPlan} onStart={onStartPlan} />
        </View>
        <TodayFeed {...feed} />
      </ScrollView>
      <View style={{ position: "absolute", top: 0, left: 0, right: 0 }}>
        <LargeTitleHeader title="Today" collapsed={collapsed} part="bar" topInset={topInset} right={me ? <Avatar person={me} size={36} /> : undefined} />
      </View>
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
        <TabBar active={activeTab} onChange={onTab} dots={["plans"]} mePhoto={me?.photo} bottomInset={bottomInset} />
      </View>
    </View>
  );
}
