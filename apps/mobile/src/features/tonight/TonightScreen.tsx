/**
 * Today, the home tab (prototype v2 `tonight`): a large title with the area under it, the Ask Plansy field, your live
 * plan as one photo card, time chips, the shelves (Events tonight, Right now, New this week) and the For you and Seen feed.
 * The crew comes first (DESIGN-NOTES 1). The data and the rules are unchanged; only the layout is the kit's.
 */
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAnalytics, useApi, useSession, useShell } from "@/src/shell/Shell";
import {
  Button, Chip, ChipRow, IconButton, LargeTitleHeader, PlanCard, Segmented, Text, formatCountdown, space, useCollapsingTitle, useTheme,
  type PlanSummary,
} from "@/src/ui";
import { AskBar } from "./AskBar";
import { todayPlanKey } from "./planHeld";
import { TillyPicks } from "./TillyPicks";
import { TodayRows } from "./today/TodayRows";
import { ItemRow } from "../explore/components/ItemCard";
import { WhereChip } from "../explore/components/LocationParts";
import { Empty, FollowCrew, LoadError, ModeNote, RowsLoading } from "../explore/components/Parts";
import { LostOnTab } from "@/src/features/me/Lost";
import { onRemoved } from "@/src/features/me/data/memory";
import { nav } from "@/src/features/me/nav";
import { loadFeed } from "../explore/hub/feeds";
import { HubLocationProvider, useHubLocation } from "../explore/hub/location";
import { useLowData } from "../explore/hub/lowData";
import { RefreshProvider, usePullRefresh } from "../explore/hub/refresh";
import { feedHref, openItem } from "../explore/hub/nav";
import { saveNameOf, useSaves } from "../explore/hub/saves";
import { notifyAfterSaveScroll } from "../suggest/afterSave";
import { cityParts, planDay } from "../explore/hub/time";

export { planDay };
import { useAsync, useHubSource, useWho } from "../explore/hub/useHub";

/** Tilly chips under the Ask field: one tap runs the question (Ask is B15's screen). */
export const ASK_CHIPS = ["Dinner for 6 in Kilimani", "Live music under KSh 1,500", "Walk in within the hour", "Sunday brunch with kids"];

export function greeting(now: Date, name: string | null): string {
  const h = cityParts(now).hh;
  const part = h >= 5 && h < 12 ? "Good morning" : h >= 12 && h < 17 ? "Good afternoon" : "Good evening";
  return name ? `${part}, ${name}` : part;
}

/** The plan card on a screen with no photo for it: tall enough for its words and the one button. */
const PLAN_CARD_HEIGHT = 280;

export function TonightScreen() {
  return (
    <HubLocationProvider>
      <RefreshProvider>
        <Tonight />
      </RefreshProvider>
    </HubLocationProvider>
  );
}

function Tonight() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const c = useTheme().colors;
  const { collapsed, onScroll } = useCollapsingTitle();
  const [tab, setTab] = useState<"for_you" | "seen">("for_you");
  const [failed, setFailed] = useState(false);
  const pull = usePullRefresh(insets.top + space[12]);
  const above = (
    <>
      <LargeTitleHeader title="Today" part="title" />
      <View style={{ paddingHorizontal: space.gutter }}><WhereChip /></View>
      <View style={{ paddingHorizontal: space.gutter, marginTop: space[3] }}>
        <AskBar />
      </View>
      <View style={{ marginTop: space[3] }}>
        <ChipRow scroll label="Ask Plansy">
          {ASK_CHIPS.map((t) => <Chip key={t} tilly icon="sparkle" onPress={() => router.push(`/ask?q=${encodeURIComponent(t)}` as never)}>{t}</Chip>)}
        </ChipRow>
      </View>
      <LivePlan />
      <TillyPicks />
    </>
  );
  const below = (
    <>
      <View style={{ marginTop: space[8], paddingHorizontal: space.gutter }}>
        <Segmented label="Your feed" value={tab} onChange={setTab} options={[{ value: "for_you", label: "For you" }, { value: "seen", label: "Seen" }]} />
      </View>
      {tab === "for_you" ? <ForYou said={failed} /> : <Seen said={failed} />}
    </>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} testID="tonight">
      {pull.ring}
      <TodayRows above={above} below={below} onFailed={setFailed} refreshControl={pull.control} onScroll={(e) => { pull.onScroll(e); onScroll(e); notifyAfterSaveScroll(e.nativeEvent.contentOffset.y); }} scrollEventThrottle={16} contentContainerStyle={{ paddingTop: insets.top + space[12] + space[1], paddingBottom: space[8] }} />
      <View style={{ position: "absolute", top: 0, left: 0, right: 0 }}>
        <LargeTitleHeader title="Today" part="bar" collapsed={collapsed} topInset={insets.top} right={<View style={{ flexDirection: "row", gap: space[2] }}><IconButton icon="link" label="Paste a link" onPress={() => router.push("/save-link" as never)} testID="tonight-paste-link" /><IconButton icon="bell" label="Activity" onPress={() => router.push("/activity")} /></View>} />
      </View>
      <LostOnTab />
    </View>
  );
}

const LIVE = new Set(["gathering", "voting", "locked", "booking", "booked"]);

/** Your plan in progress, first (DESIGN-NOTES principle 1). Nothing shows when you have none. */
function LivePlan() {
  const api = useApi();
  const router = useRouter();
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const plans = useAsync(`plans:${signedIn}`, () => (signedIn ? api.call("listPlans") : Promise.resolve({ plans: [] })));
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const plan = useMemo(() => {
    const live = (plans.data?.plans ?? []).filter((p) => LIVE.has(p.status) && p.myState !== "out");
    // The one that needs you soonest: open votes first, then by deadline.
    return live.sort((a, b) => Number(b.status === "voting") - Number(a.status === "voting") || (a.deadline ?? "9").localeCompare(b.deadline ?? "9"))[0];
  }, [plans.data]);
  const { kv } = useShell();
  const heldKey = signedIn ? todayPlanKey(session.user.id) : null;
  const [held, setHeld] = useState(false);
  // Whether this person had a plan here the last time: then its card's room is kept while it loads (F20).
  useEffect(() => {
    if (heldKey) void kv.get(heldKey).then((v) => setHeld(v === "1"), () => undefined);
  }, [heldKey, kv]);
  const known = plans.status === "ready" ? !!plan : null;
  useEffect(() => {
    if (heldKey && known !== null) void (known ? kv.set(heldKey, "1") : kv.remove(heldKey)).catch(() => undefined);
  }, [heldKey, known, kv]);
  if (!plan) return held && signedIn && plans.status === "loading" ? <View style={{ marginTop: space[5] }} testID="live-plan-hold"><PlanCard plan={null} loading height={PLAN_CARD_HEIGHT} /></View> : null;
  const left = plan.deadline ? new Date(plan.deadline).getTime() - now : null;
  const status = plan.status === "voting" ? "Huddle open" : plan.status === "gathering" ? "Pitch spots and answer the time" : plan.status === "locked" ? "It's on" : plan.status === "booking" ? "Booking in progress" : "Booked";
  const closes = left !== null && left > 0 && (plan.status === "voting" || plan.status === "gathering") ? `Closes in ${formatCountdown(left)}` : undefined;
  const summary: PlanSummary = {
    context: plan.planDate ? planDay(plan.planDate) : "Date to agree",
    title: plan.title ?? "Your plan",
    status,
    people: [],
    count: [`${plan.memberCount} in this plan`, closes].filter(Boolean).join(" · "),
  };
  return (
    <View style={{ marginTop: space[5] }} testID="live-plan">
      <PlanCard plan={summary} height={PLAN_CARD_HEIGHT} action={plan.status === "voting" ? "Vote" : "Open"} onAction={() => router.push(`/plan/${plan.id}` as never)} onPress={() => router.push(`/plan/${plan.id}` as never)} />
    </View>
  );
}

/** The feed did not load. When Today already says so above, this is one quiet line, not a second error with a second cause (F19). */
function FeedError({ what, said, error, onRetry }: { what: string; said: boolean; error: unknown; onRetry: () => void }) {
  return (
    <View style={{ marginTop: space[4] }}>
      {said ? <Text variant="footnote" color="text-muted" style={{ paddingHorizontal: space.gutter }}>{`${what} didn't load either.`}</Text> : <LoadError what={what} error={error} onRetry={onRetry} />}
    </View>
  );
}

function ForYou({ said }: { said: boolean }) {
  const src = useHubSource();
  const loc = useHubLocation();
  const router = useRouter();
  const analytics = useAnalytics();
  const saves = useSaves();
  const lowData = useLowData();
  const ready = loc.state.kind !== "loading";
  // Feeds are personal (taste and hard limits): a list belongs to whoever asked for it.
  const who = useWho();
  const data = useAsync(ready ? `${who}:for_you:${loc.where.lat},${loc.where.lng}` : null, () => loadFeed(src, "for_you", loc.where, { pageSize: 10 }));
  useEffect(() => {
    analytics.track("feed_viewed", { feed: "for_you" });
  }, [analytics]);
  if (data.status === "error" && !data.data) return <FeedError what="For you" said={said} error={data.error} onRetry={data.reload} />;
  if (!data.data) return <View style={{ marginTop: space[4] }}><RowsLoading label="Loading For you" rows={3} picture={!lowData} /></View>;
  const items = data.data.items;
  if (!items.length) return <Empty title="Nothing for you yet." body="Save a few places or vote in a plan and this fills up." action="Explore" onAction={() => router.push("/explore")} />;
  return (
    <View style={{ gap: space[3], marginTop: space[4] }} testID="for-you">
      {data.data.coldStart === "new_user" ? <Text variant="footnote" color="text-muted" style={{ paddingHorizontal: space.gutter }}>Popular in Nairobi for now. Save, vote and book, and this learns what you like.</Text> : null}
      {items.map((item, i) => {
        const target = item.kind === "place" ? { placeId: item.id } : item.kind === "event" ? { eventId: item.id } : null;
        return (
          <ItemRow key={item.key} item={item} lowData={lowData} testID={`for-you-${i}`} onPress={() => openItem(router, analytics, item, "for_you", i)}
            saved={target ? saves.isSaved(target) : undefined}
            onSave={target ? () => (saves.canSave ? void saves.toggle(target, saveNameOf(item)) : router.push("/welcome")) : undefined} />
        );
      })}
      <View style={{ paddingHorizontal: space.gutter }}><ModeNote mode={data.data.mode} /></View>
      {data.data.hasMore ? <View style={{ paddingHorizontal: space.gutter }}><Button kind="tinted" full onPress={() => router.push(feedHref({ feed: "for_you" }) as never)}>See more for you</Button></View> : null}
    </View>
  );
}

/** Seen: friends' Takes and visits (B25 Friends feed). */
function Seen({ said }: { said: boolean }) {
  const src = useHubSource();
  const loc = useHubLocation();
  const router = useRouter();
  const analytics = useAnalytics();
  const session = useSession();
  const data = useAsync(session.status === "signedIn" ? `friends:${session.user.id}` : null, () => loadFeed(src, "friends", loc.where, { pageSize: 10 }));
  // A block or a deleted Take: what is on screen may hold it.
  const { reload } = data;
  useEffect(() => onRemoved(reload), [reload]);
  useEffect(() => {
    analytics.track("feed_viewed", { feed: "seen" });
  }, [analytics]);
  if (session.status !== "signedIn") {
    return <Empty kind="quiet-feed" title="See where friends went." body="Sign in and follow friends to see their Takes here." action="Sign in" onAction={() => router.push("/welcome")} />;
  }
  if (data.status === "error" && !data.data) return <FeedError what="Seen" said={said} error={data.error} onRetry={data.reload} />;
  if (!data.data) return <View style={{ marginTop: space[4] }}><RowsLoading label="Loading Seen" rows={3} picture={false} /></View>;
  if (data.data.mode === "none") return <Empty kind="quiet-feed" title="Seen is coming soon." body="Friends' Takes show here once our new feeds are switched on." />;
  const items = data.data.items;
  const noFollows = data.data.coldStart === "no_follows";
  return (
    <View style={{ gap: space[3], marginTop: space[4] }} testID="seen">
      {noFollows ? <FollowCrew onAction={() => router.push(nav.people("following") as never)} /> : null}
      {noFollows && items.length ? <Text variant="body" color="text-2" style={{ paddingHorizontal: space.gutter }}>Meanwhile, here's what trusted locals say.</Text> : null}
      {items.map((item, i) => (
        <ItemRow key={item.key} item={item} onPress={() => openItem(router, analytics, item, "friends", i)} />
      ))}
      {!items.length && !noFollows ? <Empty kind="quiet-feed" title="Your feed is quiet." body="Your crew hasn't posted yet. Check back after the weekend." /> : null}
      {data.refreshError ? <Text variant="caption" color="text-muted" style={{ paddingHorizontal: space.gutter }}>Couldn't refresh. This is the list we had.</Text> : null}
      {data.data.hasMore ? <View style={{ paddingHorizontal: space.gutter }}><Button kind="tinted" full onPress={() => router.push(feedHref({ feed: "friends" }) as never)}>See more</Button></View> : null}
    </View>
  );
}
