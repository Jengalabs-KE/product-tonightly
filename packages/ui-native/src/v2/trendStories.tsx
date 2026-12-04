import { useState, type ComponentProps, type ReactNode } from "react";
import { View } from "react-native";
import { Text } from "./base";
import { GoodForPicker, GoodForWhySheet, TrendWhySheet, type GoodForEvidenceLine, type TrendWhyReason } from "./goodForSheets";
import { OnePillTag, TrendLine, TrendList, TrendPill, TrendRow, TrendWindowSwitch, type TrendListItem } from "./trend";
import { onePill, type GoodForTagKey, type TrendWindow } from "./trendRules";
import { tokens } from "./tokens";

/* Stories for the Trending and good-for parts (build-plan row pbp54): one per part per state in plan section 4c.
 * Fixtures only: made-up places, counts and sources. Kept in their own file, like the other part stories. */

/** The same shape as `Story` in stories.tsx, written here so this file stands alone. */
type Story = { id: string; component: string; state: string; render: () => ReactNode };

const s = (component: string, state: string, render: () => ReactNode): Story => ({ id: `${component}-${state}`, component, state, render });
const noop = () => undefined;

const FRIENDS = { code: "friends.going", text: "3 friends are going" };
const SOURCE = { source: "Plansy bookings", href: "https://plansy.example.test/trending/lantern-house", checked: "40 minutes ago" };

/** Five made-up rows, one for each look of the one-tag rule. */
export const TREND_SAMPLE_ROWS: TrendListItem[] = [
  { id: "lantern", title: "Lantern House", meta: "Rooftop grill · Westlands", goodFor: { text: "Big groups" },
    reasons: [FRIENDS, { code: "trend.booked", text: "6 crews booked here this week" }, { code: "goodfor.tag", text: "Good for big groups" }] },
  { id: "moonrise", title: "Moonrise Terrace", meta: "Cocktail bar · Kilimani", buzz: { pill: "120+ this week", spoken: "120 plus mentions this week." },
    reasons: [{ code: "trend.going", text: "40+ people are in on plans here this week" }, { code: "trend.saved", text: "Saved by 60+ people this week" }] },
  { id: "kijani", title: "Kijani Social Club", meta: "Live music · Lavington", warning: "sold-out",
    reasons: [{ code: "trend.booked", text: "9 crews booked here this week" }, { code: "goodfor.tag", text: "Good for live music" }] },
  { id: "soko", title: "Soko Night Market", meta: "Food market · Karen", buzz: { pill: "Selling fast", spoken: "Selling fast: Tickets (test) shows few tickets left." },
    reasons: [{ code: "trend.sold_out_last", text: "Sold out last Saturday. Get tickets early." }] },
  { id: "tamarind", title: "Tamarind Yard", meta: "Garden restaurant · Karen",
    reasons: [{ code: "trend.press", text: "In 3 city guides this week" }] },
];

const WHY_REASONS: TrendWhyReason[] = [
  { code: "trend.booked_out", text: "Booked out last Friday. Book ahead.", source: "Plansy booking requests, Fri 27 Nov", checked: "2 hours ago" },
  { code: "trend.booked", text: "6 crews booked here this week", ...SOURCE },
  { code: "friends.going", text: "3 friends are going" },
  { code: "trend.saved", text: "Saved by 60+ people this week", source: "Plansy saves", checked: "40 minutes ago" },
  { code: "trend.press", text: "In 3 city guides this week", source: "City guide (test)", href: "https://cityguide.example.test/best", checked: "3 hours ago" },
];

const EVIDENCE: GoodForEvidenceLine[] = [
  { text: "14 Takes say so", source: "Plansy Takes", when: "2 Dec" },
  { text: "6 groups of 8 or more went", source: "Plansy plans", when: "2 Dec" },
  { text: "Takes groups of up to 20", source: "Open map data", href: "https://maps.example.test/place/lantern-house", when: "1 Dec" },
  { text: "Our team checked the venue's page, 2 Dec", source: "Lantern House website", href: "https://lanternhouse.example.test", when: "2 Dec" },
];

const frame = (children: ReactNode) => <View style={{ gap: tokens.space[3] }}>{children}</View>;

function Switch3({ start }: { start: TrendWindow }) {
  const [w, setW] = useState<TrendWindow>(start);
  return <TrendWindowSwitch value={w} onChange={setW} />;
}

type PickerStart = { value?: GoodForTagKey[]; includeLikely?: boolean; matchCount?: number | null; countError?: boolean; askTilly?: boolean };
/** A picker that keeps its own choice, so a story can be tapped in a preview. */
function Picker({ value = [], includeLikely = false, matchCount, countError, askTilly }: PickerStart) {
  const [keys, setKeys] = useState<GoodForTagKey[]>(value);
  const [likely, setLikely] = useState(includeLikely);
  return (
    <GoodForPicker open inline value={keys} onChange={setKeys} includeLikely={likely} onIncludeLikely={setLikely} matchCount={matchCount}
      countError={countError} onRetryCount={noop} onApply={noop} onClose={noop} onAskTilly={askTilly ? noop : undefined} />
  );
}

const row = (id: string, rank: number, extra: Partial<ComponentProps<typeof TrendRow>> = {}) => {
  const item = TREND_SAMPLE_ROWS.find((r) => r.id === id)!;
  return <TrendRow title={item.title} meta={item.meta} photo={item.photo} warning={item.warning} unconfirmed={item.unconfirmed} buzz={item.buzz} goodFor={item.goodFor}
    reasons={item.reasons} rank={rank} onPress={noop} onWhy={noop} {...extra} />;
};

const list = (state: "loading" | "full" | "thin" | "empty" | "error", extra: Partial<ComponentProps<typeof TrendList>> = {}) => (
  <TrendList state={state} window="tonight" items={state === "full" ? TREND_SAMPLE_ROWS : state === "thin" ? TREND_SAMPLE_ROWS.slice(0, 2) : []}
    city="Testville" onOpen={noop} onWhy={noop} onRetry={noop} personalised shared={false} {...extra} />
);

const MORE = <View style={{ paddingHorizontal: tokens.space.gutter }}><Text variant="body" color="text-2">Made-up list drawn by the screen.</Text></View>;

export const trendStories: Story[] = [
  s("TrendPill", "now", () => <TrendPill window="now" />),
  s("TrendPill", "tonight", () => <TrendPill window="tonight" />),
  s("TrendPill", "weekend", () => <TrendPill window="weekend" />),
  s("TrendLine", "default", () => <TrendLine text="Trending tonight · 6 crews booked here this week" onOpen={noop} />),

  s("TrendWindowSwitch", "now", () => <Switch3 start="now" />),
  s("TrendWindowSwitch", "tonight", () => <Switch3 start="tonight" />),
  s("TrendWindowSwitch", "weekend", () => <Switch3 start="weekend" />),

  s("OnePill", "warning", () => <OnePillTag pill={onePill({ warning: "sold-out", buzz: { pill: "Selling fast", spoken: "Selling fast." }, goodFor: { text: "Big groups" }, trend: "tonight" })} />),
  s("OnePill", "unconfirmed", () => <OnePillTag pill={onePill({ unconfirmed: true, goodFor: { text: "Big groups" }, trend: "tonight" })} />),
  s("OnePill", "selling-fast", () => <OnePillTag pill={onePill({ buzz: { pill: "Selling fast", spoken: "Selling fast." }, goodFor: { text: "Big groups" }, trend: "tonight" })} />),
  s("OnePill", "good-for", () => <OnePillTag pill={onePill({ goodFor: { text: "Big groups" }, trend: "tonight", buzz: { pill: "120+ this week", spoken: "120 plus mentions." } })} />),
  s("OnePill", "trend", () => <OnePillTag pill={onePill({ trend: "tonight", buzz: { pill: "120+ this week", spoken: "120 plus mentions." } })} />),
  s("OnePill", "buzz", () => <OnePillTag pill={onePill({ buzz: { pill: "120+ this week", spoken: "120 plus mentions." } })} />),
  s("OnePill", "none", () => <View testID="one-pill-none"><OnePillTag pill={onePill({})} /><Text variant="footnote" color="text-muted">No pill</Text></View>),

  s("TrendRow", "signed-in", () => row("lantern", 1, { personalised: true, shared: false })),
  s("TrendRow", "signed-out", () => row("lantern", 1)),
  s("TrendRow", "buzz", () => row("moonrise", 2)),
  s("TrendRow", "warning", () => row("kijani", 3, { personalised: true, shared: false })),
  s("TrendRow", "selling-fast", () => row("soko", 4)),
  s("TrendRow", "no-pill", () => row("tamarind", 5, { photo: null })),

  s("TrendList", "loading", () => list("loading")),
  s("TrendList", "full", () => list("full")),
  s("TrendList", "signed-out", () => list("full", { personalised: false, shared: true })),
  s("TrendList", "thin", () => list("thin", { more: MORE })),
  s("TrendList", "empty", () => list("empty", { more: MORE })),
  s("TrendList", "error", () => list("error")),
  s("TrendList", "offline", () => list("full", { offlineAt: "6:12pm" })),

  s("TrendWhySheet", "ready", () => <TrendWhySheet open inline reasons={WHY_REASONS} personalised shared={false} onClose={noop} />),
  s("TrendWhySheet", "signed-out", () => <TrendWhySheet open inline reasons={WHY_REASONS} onClose={noop} />),
  s("TrendWhySheet", "loading", () => <TrendWhySheet open inline state="loading" onClose={noop} />),
  s("TrendWhySheet", "empty", () => <TrendWhySheet open inline reasons={[]} onClose={noop} />),
  s("TrendWhySheet", "error", () => <TrendWhySheet open inline state="error" onRetry={noop} onClose={noop} />),
  s("TrendWhySheet", "offline", () => <TrendWhySheet open inline reasons={WHY_REASONS} offlineAt="6:12pm" onRetry={noop} onClose={noop} />),

  s("GoodForPicker", "none", () => frame(<Picker matchCount={212} />)),
  s("GoodForPicker", "one", () => frame(<Picker value={["date_night"]} matchCount={38} />)),
  s("GoodForPicker", "two", () => frame(<Picker value={["date_night", "outdoor"]} matchCount={9} />)),
  s("GoodForPicker", "one-match", () => frame(<Picker value={["live_music", "late_night"]} matchCount={1} />)),
  s("GoodForPicker", "include-likely", () => frame(<Picker value={["families"]} includeLikely matchCount={54} />)),
  s("GoodForPicker", "counting", () => frame(<Picker value={["big_groups"]} matchCount={null} />)),
  s("GoodForPicker", "no-match", () => frame(<Picker value={["quiet_talk", "live_music"]} matchCount={0} askTilly />)),
  s("GoodForPicker", "error", () => frame(<Picker value={["big_groups"]} countError />)),

  s("GoodForWhySheet", "strong", () => <GoodForWhySheet open inline tag="big_groups" level="strong" lines={EVIDENCE} onNotRight={noop} onClose={noop} />),
  s("GoodForWhySheet", "fact", () => <GoodForWhySheet open inline tag="late_night" level="fact" lines={EVIDENCE.slice(2, 3)} onNotRight={noop} onClose={noop} />),
  s("GoodForWhySheet", "likely", () => <GoodForWhySheet open inline tag="date_night" level="likely" lines={EVIDENCE.slice(0, 1)} onNotRight={noop} onClose={noop} />),
  s("GoodForWhySheet", "reported", () => <GoodForWhySheet open inline tag="big_groups" level="strong" lines={EVIDENCE} reported onNotRight={noop} onClose={noop} />),
  s("GoodForWhySheet", "send-failed", () => <GoodForWhySheet open inline tag="big_groups" level="strong" lines={EVIDENCE} reportState="failed" onNotRight={noop} onClose={noop} />),
  s("GoodForWhySheet", "loading", () => <GoodForWhySheet open inline tag="big_groups" state="loading" onNotRight={noop} onClose={noop} />),
  s("GoodForWhySheet", "empty", () => <GoodForWhySheet open inline tag="big_groups" lines={[]} onNotRight={noop} onClose={noop} />),
  s("GoodForWhySheet", "error", () => <GoodForWhySheet open inline tag="big_groups" state="error" onRetry={noop} onClose={noop} />),
  s("GoodForWhySheet", "offline", () => <GoodForWhySheet open inline tag="big_groups" level="strong" lines={EVIDENCE} offlineAt="6:12pm" onNotRight={noop} onClose={noop} />),
];
