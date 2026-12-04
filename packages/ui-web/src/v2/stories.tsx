import { useState, type ReactNode } from "react";
import { ThemeProvider, type ThemeName } from "./theme";
import { Avatar, AvatarStack, Button, Tag, Text } from "./base";
import { CollectionTile, EventCard, FeedRow, PlaceCard, PlanCard, TakeCard, TrendingCard } from "./cards";
import { EmptyState, GroupedList, LargeTitleHeader, LoadingState, SearchField, SectionHeader, Sheet, Shelf, TabBar, TABS } from "./structure";
import { TodayFeed, TodayScreen } from "./today";
import { TillyLayout, TillyLine, TillyPanel, type TillyPanelProps } from "./tilly";
import { emptyFeed, loadingFeed, type TrendingItem } from "./feed";
import { SAMPLE_CREW, SAMPLE_FEED, SAMPLE_PLAN } from "./sample";
import { playStories } from "./playStories";
import { AreaPickerSheet, DayPickerSheet, type AreaChoice, type LocationPermission, type PickerArea, type PickerDay } from "./pickers";

export type StoryState = "default" | "empty" | "loading" | string;
export type Story = { id: string; component: string; state: StoryState; render: () => ReactNode };

/**
 * Stand-in for the buzz label in stories only. The real label and its sheet are built in their own
 * component; the trending card and the Today feed take it through the `buzz` / `renderBuzz` slot.
 */
export const storyBuzz = (item: TrendingItem) => (item.buzz ? <Tag kind="glass" icon="trend-up">{item.buzz}</Tag> : null);

const noop = () => undefined;
const take = SAMPLE_FEED.friends.takes[0]!;
const row = SAMPLE_FEED.friends.rows[0]!;
const trend = SAMPLE_FEED.trending.items[0]!;
const place = SAMPLE_FEED.tonight.items[0]!;
const event = SAMPLE_FEED.weekend.items[0]!;
const coll = SAMPLE_FEED.collections.items[0]!;

const s = (component: string, state: StoryState, render: () => ReactNode): Story => ({ id: `${component}-${state}`, component, state, render });

/* Tilly panel (row pui06): every state as the side panel at 1440 and as the sheet at 390. The place is made up. */
export const TILLY_STORY_PROMPTS = ["Is it good for a group of 6?", "What's near it for after?", "Book for Friday 20:00"];
const tillyPage = (
  <div style={{ padding: "24px 0" }}>
    <div style={{ padding: "0 16px" }}>
      <Text variant="large-title" as="h1">Lantern House</Text>
      <Text variant="body" color="muted" as="p">Rooftop grill · Westlands · Open till 11pm</Text>
      <div style={{ marginTop: 16 }}><Button kind="tinted" onClick={noop}>Ask Tilly</Button></div>
    </div>
    <SectionHeader title="From your friends" />
    <GroupedList>{SAMPLE_FEED.friends.rows.map((r) => <FeedRow key={r.id} person={r.person} action={r.action} sub={r.sub} />)}</GroupedList>
  </div>
);
const TILLY_STATES: Array<[state: string, props: Partial<TillyPanelProps>]> = [
  ["closed", { open: false }],
  ["context", { context: "Lantern House" }],
  ["no-context", { context: null }],
  ["tray", { context: "Lantern House", prompts: TILLY_STORY_PROMPTS }],
  ["typing", { context: "Lantern House", prompts: TILLY_STORY_PROMPTS, state: "typing", value: "Is there parking nearby?", children: <TillyLine>Lantern House has a table for 6 on Friday at 20:00.</TillyLine> }],
  ["listening", { context: "Lantern House", prompts: TILLY_STORY_PROMPTS, state: "listening" }],
  ["no-voice", { context: "Lantern House", prompts: TILLY_STORY_PROMPTS, onMic: undefined }],
  ["offline", { context: "Lantern House", prompts: TILLY_STORY_PROMPTS, state: "offline" }],
];
const tillyStories: Story[] = ([1440, 390] as const).flatMap((width) =>
  TILLY_STATES.map(([state, props]) =>
    s("TillyPanel", `${width}-${state}`, () => (
      <div style={{ maxWidth: width }}>
        <TillyLayout
          height={width === 1440 ? 720 : 844}
          panel={
            <TillyPanel open onClose={noop} onClearContext={noop} onPrompt={noop} value="" onChange={noop} onSend={noop} onMic={noop} onPhoto={noop}
              layout={width === 1440 ? "panel" : "sheet"} inline {...props} />
          }
        >
          {tillyPage}
        </TillyLayout>
      </div>
    )),
  ),
);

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

  s("CollectionTile", "default", () => <div className="coll"><CollectionTile {...coll} /></div>),
  s("CollectionTile", "empty", () => <div className="coll"><CollectionTile title="Rooftops" count={0} photo={null} /></div>),
  s("CollectionTile", "loading", () => <div className="coll"><CollectionTile title="" count={0} loading /></div>),

  s("SectionHeader", "default", () => <SectionHeader title="Tonight near you" onSeeAll={noop} />),
  s("SectionHeader", "empty", () => <SectionHeader title="Collections" />),
  s("Shelf", "default", () => (
    <Shelf title="Tonight near you" onSeeAll={noop}>{SAMPLE_FEED.tonight.items.map((p) => <PlaceCard key={p.id} {...p} />)}</Shelf>
  )),
  s("Shelf", "empty", () => <Shelf title="This weekend" emptyText="Nothing listed for this weekend yet." />),
  s("Shelf", "loading", () => <Shelf title="This weekend" loading />),

  s("EmptyState", "default", () => <EmptyState title="Nothing on tonight. Yet." action="Start a plan" onAction={noop} />),
  s("LoadingState", "default", () => <LoadingState label="Loading plans" />),
  s("SearchField", "default", () => <SearchField onClick={noop} onMic={noop} />),
  s("Button", "default", () => <div style={{ display: "grid", gap: 8 }}><Button full>Pick your spot</Button><Button kind="tinted">Share</Button><Button kind="plain">Book a table for me</Button><Button size="sm" icon="plus">New plan</Button></div>),
  s("Tag", "default", () => <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><Tag kind="live">Live</Tag><Tag kind="new">New</Tag><Tag kind="tilly">Tilly's pick</Tag><Tag>Sat 6 Dec</Tag></div>),
  s("AvatarStack", "default", () => <AvatarStack people={[...SAMPLE_CREW, { name: "Otieno" }, { name: "Zara" }]} />),

  s("TodayFeed", "default", () => <TodayFeed data={SAMPLE_FEED} renderBuzz={storyBuzz} onSeeAll={noop} onWantToGo={noop} />),
  s("TodayFeed", "empty", () => <TodayFeed data={emptyFeed()} />),
  s("TodayFeed", "loading", () => <TodayFeed data={loadingFeed()} />),
  s("TodayScreen", "default", () => <TodayScreen area="Westlands" plan={SAMPLE_PLAN} me={{ name: "Amani" }} data={SAMPLE_FEED} renderBuzz={storyBuzz} onVoice={noop} />),
  s("TodayScreen", "empty", () => <TodayScreen area="Westlands" plan={null} data={emptyFeed()} onStartPlan={noop} />),
  s("TodayScreen", "loading", () => <TodayScreen areaLoading plan={undefined} data={loadingFeed()} />),
  // play and rewards (decision 43)
  ...playStories,
  // Tilly panel (row pui06)
  ...tillyStories,
];

/* Day and area pickers (row pui36). Made-up days (today is Fri 4 Dec 2026) and real Nairobi areas; no person or contact.
 * Kept out of `stories` above on purpose: that list is snapshotted as a whole, and these have their own tests. */
export const PICKER_DAYS: readonly PickerDay[] = [
  { date: "2026-12-02", label: "Wed 2 Dec", past: true },
  { date: "2026-12-03", label: "Thu 3 Dec", past: true },
  { date: "2026-12-04", label: "Fri 4 Dec", hint: "Today" },
  { date: "2026-12-05", label: "Sat 5 Dec", hint: "Tomorrow" },
  { date: "2026-12-06", label: "Sun 6 Dec" },
  { date: "2026-12-07", label: "Mon 7 Dec" },
  { date: "2026-12-08", label: "Tue 8 Dec" },
  { date: "2026-12-09", label: "Wed 9 Dec" },
  { date: "2026-12-10", label: "Thu 10 Dec" },
  { date: "2026-12-11", label: "Fri 11 Dec" },
  { date: "2026-12-12", label: "Sat 12 Dec" },
  { date: "2026-12-13", label: "Sun 13 Dec" },
];

export const PICKER_AREAS: readonly PickerArea[] = [
  { id: "westlands", name: "Westlands", hint: "14 things on tonight" },
  { id: "kilimani", name: "Kilimani", hint: "11 things on tonight" },
  { id: "lavington", name: "Lavington", hint: "6 things on tonight" },
  { id: "karen", name: "Karen", hint: "9 things on tonight" },
  { id: "kileleshwa", name: "Kileleshwa" },
  { id: "parklands", name: "Parklands" },
  { id: "gigiri", name: "Gigiri" },
  { id: "runda", name: "Runda" },
  { id: "langata", name: "Lang'ata" },
  { id: "cbd", name: "Nairobi CBD" },
];

/** A day picker that keeps its own choice, as a screen would, so a preview can be clicked. */
function DayPicker({ value = null, refused = null, empty }: { value?: string | null; refused?: string | null; empty?: boolean }) {
  const [day, setDay] = useState<string | null>(value);
  return <DayPickerSheet inline open onClose={noop} days={empty ? [] : PICKER_DAYS} value={day} onPick={setDay} initialRefused={refused} />;
}

/** An area picker that keeps its own choice. `location` is the permission state the screen passes in. */
function AreaPicker({ value = null, location = "on", query = "", few }: { value?: AreaChoice | null; location?: LocationPermission; query?: string; few?: boolean }) {
  const [choice, setChoice] = useState<AreaChoice | null>(value);
  return (
    <AreaPickerSheet inline open onClose={noop} areas={few ? PICKER_AREAS.slice(0, 4) : PICKER_AREAS} value={choice} onPick={setChoice} location={location} onTurnOn={noop} city="Nairobi" initialQuery={query} />
  );
}

export const pickerStories: Story[] = [
  s("DayPicker", "today", () => <DayPicker value="2026-12-04" />),
  s("DayPicker", "picked", () => <DayPicker value="2026-12-12" />),
  s("DayPicker", "past-refused", () => <DayPicker refused="2026-12-03" />),
  s("DayPicker", "empty", () => <DayPicker empty />),
  s("AreaPicker", "near-me", () => <AreaPicker value={{ kind: "near" }} />),
  s("AreaPicker", "area", () => <AreaPicker value={{ kind: "area", id: "westlands" }} />),
  s("AreaPicker", "all-of-the-city", () => <AreaPicker value={{ kind: "city" }} />),
  s("AreaPicker", "location-off", () => <AreaPicker location="off" value={{ kind: "area", id: "westlands" }} />),
  s("AreaPicker", "location-ask", () => <AreaPicker location="ask" />),
  s("AreaPicker", "search", () => <AreaPicker query="la" />),
  s("AreaPicker", "few-areas", () => <AreaPicker few />),
];

/** One story in one theme (snapshots, the gallery). */
export function StoryFrame({ story, theme }: { story: Story; theme: ThemeName }) {
  return (
    <ThemeProvider theme={theme}>
      <div style={{ padding: 16 }}>
        <Text variant="footnote" color="muted" as="p">{story.component} · {story.state}</Text>
        {story.render()}
      </div>
    </ThemeProvider>
  );
}
