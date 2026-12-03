import type { ReactNode } from "react";
import { View } from "react-native";
import { ThemeProvider, useTheme, type ThemeName } from "./theme";
import { Avatar, AvatarStack, Button, Tag, Text } from "./base";
import { CollectionTile, EventCard, FeedRow, PlaceCard, PlanCard, TakeCard, TrendingCard } from "./cards";
import { EmptyState, GroupedList, LargeTitleHeader, LoadingState, SearchField, SectionHeader, Sheet, Shelf, TabBar, TABS } from "./structure";
import { TodayFeed, TodayScreen } from "./today";
import { TillyButton, TillySheet } from "./tilly";
import { emptyFeed, loadingFeed, type TrendingItem } from "./feed";
import { SAMPLE_CREW, SAMPLE_FEED, SAMPLE_PLAN } from "./sample";
import { playStories } from "./playStories";
import { MotionStory } from "./motionStory";

export type StoryState = "default" | "empty" | "loading" | string;
export type Story = { id: string; component: string; state: StoryState; render: () => ReactNode };

/**
 * Stand-in for the buzz label in stories only. The real label and its sheet are built in their own
 * component; the trending card and the Today feed take it through the `buzz` / `renderBuzz` slot.
 */
export const storyBuzz = (item: TrendingItem) => (item.buzz ? <Tag kind="glass" icon="trend-up">{item.buzz}</Tag> : null);

const noop = () => undefined;
const BUTTON_KINDS = [["filled", "Book it"], ["tinted", "Share"], ["plain", "Not now"]] as const;
const take =SAMPLE_FEED.friends.takes[0]!;
const row = SAMPLE_FEED.friends.rows[0]!;
const trend = SAMPLE_FEED.trending.items[0]!;
const place = SAMPLE_FEED.tonight.items[0]!;
const event = SAMPLE_FEED.weekend.items[0]!;
const coll = SAMPLE_FEED.collections.items[0]!;
// Tilly on a place page: the context chip and the Place set of prompts (UI plan 2.4).
const tillyContext = { label: "About Lantern House" };
const tillyPrompts = ["Is it good for a group of 6?", "What's near it for after?", "Book for Friday 20:00"];

const s = (component: string, state: StoryState, render: () => ReactNode): Story => ({ id: `${component}-${state}`, component, state, render });

export const stories: Story[] = [
  // tab bar: decision 41's five tabs
  ...TABS.map((t) => s("TabBar", `active-${t.key}`, () => <TabBar active={t.key} dots={["plans"]} />)),
  s("TabBar", "default", () => <TabBar active="today" dots={["plans"]} />),
  s("TabBar", "no-photo", () => <TabBar active="me" mePhoto={null} />),

  s("LargeTitleHeader", "default", () => <LargeTitleHeader title="Today" subtitle="Westlands" right={<Avatar person={{ name: "Amani" }} size={36} />} />),
  s("LargeTitleHeader", "collapsed", () => <LargeTitleHeader title="Today" collapsed right={<Avatar person={{ name: "Amani" }} size={36} />} />),
  s("LargeTitleHeader", "empty", () => <LargeTitleHeader title="Activity" />),
  s("LargeTitleHeader", "loading", () => <LargeTitleHeader title="Today" loading />),

  s("Sheet", "default", () => (
    <Sheet inline open title="New plan" onClose={noop} grouped>
      <GroupedList inset={16}><FeedRow person={{ name: "Amani" }} action="and 4 friends" sub="Amani's crew" /></GroupedList>
    </Sheet>
  )),
  s("Sheet", "empty", () => <Sheet inline open title="Saved places" onClose={noop} emptyText="No saved places yet." />),
  s("Sheet", "loading", () => <Sheet inline open title="Booking details" onClose={noop} loading />),

  s("PlaceCard", "default", () => <PlaceCard title={place.title} meta={place.meta} photo={place.photo} tag={place.tag} tagKind={place.tagKind} />),
  s("PlaceCard", "empty", () => <PlaceCard title="Kiko's Kitchen" meta="Walk in now · 8 min" photo={null} />),
  s("PlaceCard", "loading", () => <PlaceCard title="" meta="" loading />),

  s("EventCard", "default", () => <EventCard title={event.title} meta={event.meta} photo={event.photo} date={event.date} />),
  s("EventCard", "empty", () => <EventCard title="Laugh Lab Open Mic" meta="Fri 8pm · Free" photo={null} />),
  s("EventCard", "loading", () => <EventCard title="" meta="" loading />),

  s("TrendingCard", "default", () => <TrendingCard title={trend.title} meta={trend.meta} photo={trend.photo} why={trend.why} buzz={storyBuzz(trend)} />),
  s("TrendingCard", "empty", () => <TrendingCard title="Ember & Ash" meta="Grill · Kilimani" photo={null} />),
  s("TrendingCard", "loading", () => <TrendingCard title="" meta="" loading />),

  s("TakeCard", "default", () => <TakeCard {...take} onWantToGo={noop} />),
  s("TakeCard", "empty", () => <TakeCard author={{ name: "Zara" }} place="Bean & Bloom" when="Yesterday" />),
  s("TakeCard", "loading", () => <TakeCard author={{ name: "" }} place="" when="" loading />),

  s("PlanCard", "default", () => <PlanCard plan={SAMPLE_PLAN} action="Pick your spot" />),
  s("PlanCard", "empty", () => <PlanCard plan={null} onStart={noop} />),
  s("PlanCard", "loading", () => <PlanCard plan={null} loading />),

  s("FeedRow", "default", () => <GroupedList><FeedRow {...row} /></GroupedList>),
  s("FeedRow", "empty", () => <GroupedList><FeedRow person={{ name: "Kamau" }} action="saved a place" /></GroupedList>),
  s("FeedRow", "loading", () => <GroupedList><FeedRow person={{ name: "" }} action="" loading /></GroupedList>),

  s("CollectionTile", "default", () => <View style={{ flexDirection: "row" }}><CollectionTile {...coll} /></View>),
  s("CollectionTile", "empty", () => <View style={{ flexDirection: "row" }}><CollectionTile title="Rooftops" count={0} photo={null} /></View>),
  s("CollectionTile", "loading", () => <View style={{ flexDirection: "row" }}><CollectionTile title="" count={0} loading /></View>),

  s("SectionHeader", "default", () => <SectionHeader title="Tonight near you" onSeeAll={noop} />),
  s("SectionHeader", "empty", () => <SectionHeader title="Collections" />),
  s("Shelf", "default", () => (
    <Shelf title="Tonight near you" onSeeAll={noop}>{SAMPLE_FEED.tonight.items.map((p) => <PlaceCard key={p.id} {...p} />)}</Shelf>
  )),
  s("Shelf", "empty", () => <Shelf title="This weekend" emptyText="Nothing listed for this weekend yet." />),
  s("Shelf", "loading", () => <Shelf title="This weekend" loading />),

  s("EmptyState", "default", () => <EmptyState title="Nothing on tonight. Yet." body="Start a plan and your friends can vote." action="Start a plan" onAction={noop} />),
  s("LoadingState", "default", () => <LoadingState label="Loading plans" />),
  s("SearchField", "default", () => <SearchField onPress={noop} onMic={noop} />),
  s("Button", "default", () => <View style={{ gap: 8 }}><Button full>Pick your spot</Button><Button kind="tinted">Share</Button><Button kind="plain">Book a table for me</Button><Button size="sm" icon="plus">New plan</Button></View>),
  // Every kind unpressed, held down (the press values: scale 0.97, opacity 0.85) and disabled.
  s("Button", "pressed", () => <View style={{ gap: 8 }}>{BUTTON_KINDS.map(([kind, label]) => <View key={kind} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}><Button kind={kind}>{label}</Button><View style={{ transform: [{ scale: 0.97 }], opacity: 0.85 }}><Button kind={kind}>{label}</Button></View></View>)}</View>),
  s("Button", "disabled", () => <View style={{ gap: 8 }}>{BUTTON_KINDS.map(([kind, label]) => <Button key={kind} kind={kind} disabled>{label}</Button>)}<Button size="sm" icon="plus" disabled>New plan</Button></View>),
  s("Button", "loading", () => <View style={{ gap: 8 }}><Button loading>Sending</Button><Button kind="tinted" loading>Paying</Button></View>),
  s("Motion", "default", () => <MotionStory reduceMotion={false} />),
  s("Motion", "reduced-motion", () => <MotionStory reduceMotion />),
  s("Tag", "default", () => <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}><Tag kind="live">Live</Tag><Tag kind="new">New</Tag><Tag kind="tilly">Tilly's pick</Tag><Tag>Sat 6 Dec</Tag></View>),
  s("AvatarStack", "default", () => <AvatarStack people={[...SAMPLE_CREW, { name: "Otieno" }, { name: "Zara" }]} />),

  s("TodayFeed", "default", () => <TodayFeed data={SAMPLE_FEED} renderBuzz={storyBuzz} onSeeAll={noop} onWantToGo={noop} />),
  s("TodayFeed", "empty", () => <TodayFeed data={emptyFeed()} />),
  s("TodayFeed", "loading", () => <TodayFeed data={loadingFeed()} />),
  s("TodayScreen", "default", () => <TodayScreen area="Westlands" plan={SAMPLE_PLAN} me={{ name: "Amani" }} data={SAMPLE_FEED} renderBuzz={storyBuzz} onVoice={noop} />),
  s("TodayScreen", "empty", () => <TodayScreen area="Westlands" plan={null} data={emptyFeed()} onStartPlan={noop} />),
  s("TodayScreen", "loading", () => <TodayScreen areaLoading plan={undefined} data={loadingFeed()} />),

  // Tilly anywhere: the nav bar button and the sheet it opens
  s("TillyButton", "default", () => <View style={{ flexDirection: "row", justifyContent: "flex-end" }}><TillyButton onPress={noop} /></View>),
  s("TillySheet", "closed", () => <TillySheet inline open={false} onClose={noop} context={tillyContext} prompts={tillyPrompts} voice="available" />),
  s("TillySheet", "context", () => <TillySheet inline open onClose={noop} context={tillyContext} onClearContext={noop} value="" voice="available" />),
  s("TillySheet", "tray", () => <TillySheet inline open onClose={noop} prompts={tillyPrompts} onPrompt={noop} value="" voice="available" />),
  s("TillySheet", "typing", () => <TillySheet inline open onClose={noop} context={tillyContext} onClearContext={noop} prompts={tillyPrompts} value="Is there parking?" voice="available" />),
  s("TillySheet", "listening", () => <TillySheet inline open onClose={noop} context={tillyContext} onClearContext={noop} prompts={tillyPrompts} value="" voice="listening" />),
  s("TillySheet", "no-voice", () => <TillySheet inline open onClose={noop} context={tillyContext} onClearContext={noop} prompts={tillyPrompts} value="" voice="unavailable" />),
  // play and rewards (decision 43)
  ...playStories,
];

function Frame({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <View style={{ backgroundColor: theme.colors.bg, padding: 16 }}>{children}</View>;
}

/** One story in one theme (snapshots, previews). */
export function StoryFrame({ story, theme }: { story: Story; theme: ThemeName }) {
  return (
    <ThemeProvider theme={theme}>
      <Frame>
        <Text variant="footnote" color="text-muted">{story.component} · {story.state}</Text>
        {story.render()}
      </Frame>
    </ThemeProvider>
  );
}
