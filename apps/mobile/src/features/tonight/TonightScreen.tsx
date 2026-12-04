/**
 * Tonight, the home tab (screen 8): the Ask bar, your live plan, the Tonight strip (Events tonight,
 * Right now, New this week) and the For you and Seen tabs. The crew comes first (DESIGN-NOTES 1).
 */
import { Button, Chip, IconButton, PlanCard, SegmentedControl, Text, formatCountdown, useTheme } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import { AskBar } from "./AskBar";
import { ItemRow } from "../explore/components/ItemCard";
import { WhereChip } from "../explore/components/LocationParts";
import { TrendingNow } from "../explore/components/TrendingNow";
import { Empty, FollowCrew, LoadError, Loading, ModeNote, RowEmpty, SectionHead } from "../explore/components/Parts";
import { nav } from "@/src/features/me/nav";
import { FeedRow } from "../explore/ExploreScreen";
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

/** Tilly chips under the Ask bar: one tap runs the question (Ask is B15's screen). */
export const ASK_CHIPS = ["Dinner for 6 in Kilimani", "Live music under KSh 1,500", "Walk in within the hour", "Sunday brunch with kids"];

export function greeting(now: Date, name: string | null): string {
  const h = cityParts(now).hh;
  const part = h >= 5 && h < 12 ? "Good morning" : h >= 12 && h < 17 ? "Good afternoon" : "Good evening";
  return name ? `${part}, ${name}` : part;
}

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
  const session = useSession();
  const c = useTheme().colors;
  const name = session.status === "signedIn" ? session.user.firstName : null;
  const [tab, setTab] = useState<"for_you" | "seen">("for_you");
  const pull = usePullRefresh();
  return (
    <ScrollView onScroll={(e) => notifyAfterSaveScroll(e.nativeEvent.contentOffset.y)} scrollEventThrottle={16} refreshControl={pull} style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: insets.top + 6, paddingHorizontal: 20, paddingBottom: insets.bottom + 32 }} testID="tonight">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <WhereChip />
          <Text variant="title-1" heading>{greeting(new Date(), name)}</Text>
        </View>
        <IconButton icon="bell" label="Activity" onPress={() => router.push("/activity")} />
      </View>
      <View style={{ marginTop: 16 }}>
        <AskBar />
      </View>
      <View style={{ marginTop: 12, marginHorizontal: -20 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
          {ASK_CHIPS.map((t) => <Chip key={t} variant="tilly" size="sm" onPress={() => router.push(`/ask?q=${encodeURIComponent(t)}` as never)}>{t}</Chip>)}
        </ScrollView>
      </View>
      <LivePlan />
      <FeedRow link={{ feed: "events_tonight" }} testID="tonight-events" />
      <RightNow />
      <TrendingNow compact testID="tonight-trending" />
      <FeedRow link={{ feed: "new_this_week" }} testID="tonight-new" />
      <View style={{ marginTop: 28 }}>
        <SegmentedControl label="Your feed" value={tab} onChange={(v) => setTab(v as "for_you" | "seen")} options={[{ value: "for_you", label: "For you" }, { value: "seen", label: "Seen" }]} />
      </View>
      {tab === "for_you" ? <ForYou /> : <Seen />}
    </ScrollView>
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
  if (!plan) return null;
  const left = plan.deadline ? new Date(plan.deadline).getTime() - now : null;
  const status = plan.status === "voting" ? "Huddle open" : plan.status === "gathering" ? "Pitch spots and answer the time" : plan.status === "locked" ? "It's on" : plan.status === "booking" ? "Booking in progress" : "Booked";
  return (
    <View style={{ marginTop: 22 }} testID="live-plan">
      <PlanCard
        title={plan.title ?? "Your plan"}
        crew={`${plan.memberCount} in this plan`}
        when={plan.planDate ? planDay(plan.planDate) : "Date to agree"}
        deadline={left !== null && left > 0 && (plan.status === "voting" || plan.status === "gathering") ? `Closes in ${formatCountdown(left)}` : undefined}
        people={[]}
        status={status}
        actionLabel={plan.status === "voting" ? "Vote" : "Open"}
        onAction={() => router.push(`/plan/${plan.id}` as never)}
      />
    </View>
  );
}


/** Right now: three places you can walk into within the hour, then "See all". */
function RightNow() {
  const src = useHubSource();
  const loc = useHubLocation();
  const router = useRouter();
  const analytics = useAnalytics();
  const lowData = useLowData();
  const saves = useSaves();
  const ready = loc.state.kind !== "loading";
  // Feeds are personal (taste and hard limits): a list belongs to whoever asked for it.
  const who = useWho();
  const data = useAsync(ready ? `${who}:right_now:${loc.where.lat},${loc.where.lng}` : null, () => loadFeed(src, "right_now", loc.where, { pageSize: 3 }));
  const items = data.data?.items.slice(0, 3) ?? [];
  const nothing = data.status === "ready" && (data.data.mode === "none" || items.length === 0);
  return (
    <View testID="tonight-right-now">
      <SectionHead title="Right now" icon="timer" action="See all" onAction={() => router.push(feedHref({ feed: "right_now" }) as never)} />
      {data.status === "error" && !data.data ? (
        <LoadError error={data.error} onRetry={data.reload} />
      ) : !data.data ? (
        <Loading label="Loading Right now" height={200} />
      ) : nothing ? (
        <RowEmpty testID="tonight-right-now-empty" text={data.data.mode === "none" ? "Right now is coming soon." : "Nothing open near you right now."} />
      ) : (
        <View style={{ gap: 10 }}>
          {items.map((item, i) => (
            <ItemRow key={item.key} item={item} lowData={lowData} testID={`right-now-${i}`} onPress={() => openItem(router, analytics, item, "right_now", i)}
              saved={item.kind === "place" ? saves.isSaved({ placeId: item.id }) : undefined}
              onSave={item.kind === "place" ? () => (saves.canSave ? void saves.toggle({ placeId: item.id }, saveNameOf(item)) : router.push("/welcome")) : undefined}
              extra={item.kind === "place" && item.noLiveInfo ? <Text variant="caption" color="muted">No live space info yet. Call ahead if it matters.</Text> : undefined} />
          ))}
        </View>
      )}
    </View>
  );
}

function ForYou() {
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
  if (data.status === "error" && !data.data) return <View style={{ marginTop: 16 }}><LoadError error={data.error} onRetry={data.reload} /></View>;
  if (!data.data) return <Loading label="Loading For you" height={240} />;
  const items = data.data.items;
  if (!items.length) return <Empty title="Nothing for you yet." body="Save a few places or vote in a plan and this fills up." action="Explore" onAction={() => router.push("/explore")} />;
  return (
    <View style={{ gap: 12, marginTop: 16 }} testID="for-you">
      {data.data.coldStart === "new_user" ? <Text variant="caption" color="muted">Popular in Nairobi for now. Save, vote and book, and this learns what you like.</Text> : null}
      {items.map((item, i) => {
        const target = item.kind === "place" ? { placeId: item.id } : item.kind === "event" ? { eventId: item.id } : null;
        return (
          <ItemRow key={item.key} item={item} lowData={lowData} testID={`for-you-${i}`} onPress={() => openItem(router, analytics, item, "for_you", i)}
            saved={target ? saves.isSaved(target) : undefined}
            onSave={target ? () => (saves.canSave ? void saves.toggle(target, saveNameOf(item)) : router.push("/welcome")) : undefined} />
        );
      })}
      <ModeNote mode={data.data.mode} />
      {data.data.hasMore ? <Button variant="secondary" onPress={() => router.push(feedHref({ feed: "for_you" }) as never)}>See more for you</Button> : null}
    </View>
  );
}

/** Seen: friends' Takes and visits (B25 Friends feed). */
function Seen() {
  const src = useHubSource();
  const loc = useHubLocation();
  const router = useRouter();
  const analytics = useAnalytics();
  const session = useSession();
  const data = useAsync(session.status === "signedIn" ? `friends:${session.user.id}` : null, () => loadFeed(src, "friends", loc.where, { pageSize: 10 }));
  useEffect(() => {
    analytics.track("feed_viewed", { feed: "seen" });
  }, [analytics]);
  if (session.status !== "signedIn") {
    return <Empty kind="quiet-feed" title="See where friends went." body="Sign in and follow friends to see their Takes here." action="Sign in" onAction={() => router.push("/welcome")} />;
  }
  if (data.status === "error" && !data.data) return <View style={{ marginTop: 16 }}><LoadError error={data.error} onRetry={data.reload} /></View>;
  if (!data.data) return <Loading label="Loading Seen" height={240} />;
  if (data.data.mode === "none") return <Empty kind="quiet-feed" title="Seen is coming soon." body="Friends' Takes show here once our new feeds are switched on." />;
  const items = data.data.items;
  const noFollows = data.data.coldStart === "no_follows";
  return (
    <View style={{ gap: 12, marginTop: 16 }} testID="seen">
      {noFollows ? <FollowCrew onAction={() => router.push(nav.people("following") as never)} /> : null}
      {noFollows && items.length ? <Text variant="body" color="text-2">Meanwhile, here's what trusted locals say.</Text> : null}
      {items.map((item, i) => (
        <ItemRow key={item.key} item={item} onPress={() => openItem(router, analytics, item, "friends", i)} />
      ))}
      {!items.length && !noFollows ? <Empty kind="quiet-feed" title="Your feed is quiet." body="Your crew hasn't posted yet. Check back after the weekend." /> : null}
      {data.refreshError ? <Text variant="caption" color="muted">Couldn't refresh. This is the list we had.</Text> : null}
      {data.data.hasMore ? <Button variant="secondary" onPress={() => router.push(feedHref({ feed: "friends" }) as never)}>See more</Button> : null}
    </View>
  );
}
