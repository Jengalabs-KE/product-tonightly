import type { ReactNode } from "react";
import { Avatar, Text } from "./base";
import { CollectionTile, EventCard, FeedRow, PlaceCard, PlanCard, TakeCard, TrendingCard } from "./cards";
import { BUZZ_FOOTNOTE, FRIENDS_EMPTY, TODAY_SECTIONS, TRENDING_NOTE, type PlanSummary, type TodayFeedData, type TodaySectionId, type TrendingItem } from "./feed";
import { GroupedList, LargeTitleHeader, SearchField, Shelf, TabBar, useCollapsingTitle, type TabKey } from "./structure";

export type TodayFeedProps = {
  data: TodayFeedData;
  /** The city in "Trending in ..." (Nairobi at launch). */
  city?: string;
  /** The buzz label for a trending item (the buzz component, built on its own). */
  renderBuzz?: (item: TrendingItem) => ReactNode;
  onOpen?: (section: TodaySectionId, id: string) => void;
  /** "See all" on a section (on friends it opens Seen). */
  onSeeAll?: (section: TodaySectionId) => void;
  onWantToGo?: (takeId: string) => void;
};

/**
 * The Today feed of decision 42 under the live plan: Tonight near you, Trending in <city>, This weekend,
 * From your friends, New this week, Collections. Empty sections are left out, except friends, which says how
 * to fill it. Loading sections keep their place with skeletons. Same rules as the native kit.
 */
export function TodayFeed({ data, city = "Nairobi", renderBuzz, onOpen, onSeeAll, onWantToGo }: TodayFeedProps) {
  const open = (s: TodaySectionId, id: string) => () => onOpen?.(s, id);
  const seeAll = (s: TodaySectionId) => (onSeeAll ? () => onSeeAll(s) : undefined);
  const render: Record<TodaySectionId, (title: string) => ReactNode> = {
    tonight: (title) => (
      <Shelf key="tonight" id="tonight" title={title} onSeeAll={seeAll("tonight")} loading={data.tonight.loading} skeleton={{ width: 156, height: 195 }}>
        {data.tonight.items.map((p) => <PlaceCard key={p.id} title={p.title} meta={p.meta} photo={p.photo} tag={p.tag} tagKind={p.tagKind} width={156} onClick={open("tonight", p.id)} />)}
      </Shelf>
    ),
    trending: (title) => (
      <Shelf key="trending" id="trending" title={title} subtitle={TRENDING_NOTE} onSeeAll={seeAll("trending")} loading={data.trending.loading} skeleton={{ width: 248, height: 300 }}>
        {data.trending.items.map((t) => <TrendingCard key={t.id} title={t.title} meta={t.meta} photo={t.photo} why={t.why} buzz={renderBuzz?.(t)} onClick={open("trending", t.id)} />)}
      </Shelf>
    ),
    weekend: (title) => (
      <Shelf key="weekend" id="weekend" title={title} onSeeAll={seeAll("weekend")} loading={data.weekend.loading} skeleton={{ width: 200, height: 250 }}>
        {data.weekend.items.map((e) => <EventCard key={e.id} title={e.title} meta={e.meta} photo={e.photo} date={e.date} width={200} onClick={open("weekend", e.id)} />)}
      </Shelf>
    ),
    friends: (title) => {
      const f = data.friends;
      return (
        <Shelf key="friends" id="friends" title={title} onSeeAll={seeAll("friends")} loading={f.loading} layout="stack" emptyText={FRIENDS_EMPTY} skeleton={{ width: 300, height: 220 }}>
          {f.takes.length || f.rows.length ? (
            <div style={{ display: "grid", gap: 12 }}>
              {f.takes.map((k) => (
                <TakeCard key={k.id} author={k.author} place={k.place} when={k.when} kind={k.kind} photo={k.photo} rating={k.rating} criteria={k.criteria} text={k.text} reactions={k.reactions}
                  onClick={open("friends", k.id)} onWantToGo={onWantToGo ? () => onWantToGo(k.id) : undefined} />
              ))}
              {f.rows.length ? (
                <GroupedList>{f.rows.map((r) => <FeedRow key={r.id} person={r.person} action={r.action} sub={r.sub} thumb={r.thumb} onClick={open("friends", r.id)} />)}</GroupedList>
              ) : null}
            </div>
          ) : null}
        </Shelf>
      );
    },
    fresh: (title) => (
      <Shelf key="fresh" id="fresh" title={title} onSeeAll={seeAll("fresh")} loading={data.fresh.loading} skeleton={{ width: 168, height: 168 }}>
        {data.fresh.items.map((p) => <PlaceCard key={p.id} title={p.title} meta={p.meta} photo={p.photo} tag={p.tag} tagKind={p.tagKind} width={168} ratio={1} onClick={open("fresh", p.id)} />)}
      </Shelf>
    ),
    collections: (title) => (
      <Shelf key="collections" id="collections" title={title} onSeeAll={seeAll("collections")} loading={data.collections.loading} layout="stack" skeleton={{ width: 170, height: 110 }}>
        {data.collections.items.length ? (
          <div className="coll">{data.collections.items.map((c) => <CollectionTile key={c.id} title={c.title} count={c.count} photo={c.photo} onClick={open("collections", c.id)} />)}</div>
        ) : null}
      </Shelf>
    ),
  };
  return (
    <div data-testid="today-feed">
      {TODAY_SECTIONS.map((s) => render[s.id](s.title(city)))}
      {data.trending.items.length ? <Text variant="footnote" color="muted" as="p" className="feed-foot">{BUZZ_FOOTNOTE}</Text> : null}
    </div>
  );
}

export type TodayScreenProps = TodayFeedProps & {
  area?: string;
  areaLoading?: boolean;
  /** null: no live plan; undefined: still loading. */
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
  /** Show the bottom tab bar (phone-width web). Wide layouts use the site nav instead. */
  tabBar?: boolean;
};

/** Today at phone width: large title with the area, Ask Plansy, the live plan, the feed, the tab bar. */
export function TodayScreen({ area, areaLoading, plan, planAction = "Pick your spot", me, activeTab = "today", onTab, onAsk, onVoice, onArea, onPlan, onPlanAction, onStartPlan, tabBar = true, ...feed }: TodayScreenProps) {
  const collapsed = useCollapsingTitle();
  return (
    <main className="today">
      <div className="topbar"><LargeTitleHeader title="Today" part="bar" collapsed={collapsed} right={me ? <Avatar person={me} size={36} /> : undefined} /></div>
      <LargeTitleHeader title="Today" part="title" subtitle={area} loading={areaLoading} onSubtitleClick={onArea} />
      <div style={{ padding: "0 var(--gutter)", marginTop: 12 }}><SearchField onClick={onAsk} onMic={onVoice} /></div>
      <div style={{ marginTop: 20 }}><PlanCard plan={plan ?? null} loading={plan === undefined} action={planAction} onAction={onPlanAction} onClick={onPlan} onStart={onStartPlan} /></div>
      <TodayFeed {...feed} />
      {tabBar ? <div className="dockbar"><TabBar active={activeTab} onChange={onTab} dots={["plans"]} mePhoto={me?.photo} /></div> : null}
    </main>
  );
}
