/**
 * A thing to do (docs/product/20-explore-and-things-to-do.md): facts, sources, booking, Plan this.
 * The API returns listed ones only, so one that was hidden or taken down shows as not listed.
 */
import { ApiCallError, ageLabel, isMadeUpVenueName, MADE_UP_VENUE, type Activity } from "@tonightly/contracts";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApi, useSession } from "@/src/shell/Shell";
import { Appear, Button, IconButton, Notice, Skeleton, Surface, Text, radius, space, useTheme } from "@/src/ui";
import { LoadError } from "../explore/components/Parts";
import { useSaves } from "../explore/hub/saves";
import { useAsync } from "../explore/hub/useHub";
import { safeTicketUrl } from "../event/EventScreen";
import { openOut, pitchablePlans, PitchSheet } from "../place/sheets";
import { checkedLine, DAY_PART_WORDS, thingPrice } from "./words";

export function ThingScreen() {
  const p = useLocalSearchParams<{ activityId: string }>();
  const activityId = typeof p.activityId === "string" ? p.activityId : "";
  const api = useApi();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = useTheme().colors;
  const data = useAsync(`thing:${activityId}`, () => api.call("getActivity", { params: { activityId } }));
  if (data.data && data.status !== "error") return <Appear rise={0} style={{ flex: 1 }}><ThingBody thing={data.data.activity} /></Appear>;
  const gone = data.status === "error" && data.error instanceof ApiCallError && data.error.status === 404;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + space[2], paddingHorizontal: space.gutter, gap: space[4] }}>
      <IconButton icon="caret-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/explore"))} />
      {data.status !== "error" ? <ThingSkeleton /> : gone ? <Notice tone="plain" icon="info">That thing to do isn't listed.</Notice> : <LoadError error={data.error} onRetry={data.reload} />}
    </View>
  );
}

/** The page's shape while it loads, under the Back button: kind, name, where, Save and the facts card. */
function ThingSkeleton() {
  return (
    <View role="progressbar" aria-label="Loading" aria-busy style={{ gap: space[3] }}>
      <Skeleton width={96} height={14} radius={4} />
      <Skeleton width="70%" height={28} radius={8} />
      <Skeleton width="50%" height={16} radius={4} />
      <Skeleton width={96} height={36} radius={radius.pill} />
      <Skeleton height={112} radius={radius.lg} />
      <Skeleton width="65%" height={14} radius={4} />
    </View>
  );
}

function ThingBody({ thing }: { thing: Activity }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = useTheme().colors;
  const [failed, setFailed] = useState(false);
  const [pitching, setPitching] = useState(false);
  const api = useApi();
  const signedIn = useSession().status === "signedIn";
  const saves = useSaves();
  const target = { activityId: thing.id };
  const saved = saves.isSaved(target);
  const plans = useAsync(`plans:${signedIn}`, () => (signedIn ? api.call("listPlans") : Promise.resolve({ plans: [] })));
  const open = pitchablePlans(plans.data?.plans ?? []);
  const booking = safeTicketUrl(thing.bookingUrl);
  const checked = checkedLine(thing.checkedAt);
  const facts: Array<[string, string]> = [
    ["Price", thingPrice(thing)],
    ...(thing.dayParts.length ? [["Good for", thing.dayParts.map((d) => DAY_PART_WORDS[d]).join(", ")] as [string, string]] : []),
    ...(thing.ageLimit ? [["Age", ageLabel(thing.ageLimit)!] as [string, string]] : []),
    ...(thing.bookingMethod === "walk_in" ? [["Booking", "Just turn up"] as [string, string]] : []),
    ...(thing.bookingMethod === "call" ? [["Booking", "Book by phone"] as [string, string]] : []),
  ];
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} testID="thing">
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + space[2], paddingHorizontal: space.gutter, paddingBottom: space[6], gap: space[3] }}>
        <IconButton icon="caret-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/explore"))} />
        <Text variant="footnote" color="accent-text" weight={600}>{thing.kindName}</Text>
        <Text variant="title-1" heading>{thing.title}</Text>
        {thing.placeName || thing.areaName ? <Text variant="body" color="text-2">{[thing.placeName, thing.areaName].filter(Boolean).join(" · ")}</Text> : null}
        <View style={{ flexDirection: "row" }}>
          <Button size="sm" kind="tinted" icon="heart" testID="save-thing" selected={saved} label={saved ? `Saved: ${thing.title}. Tap to unsave` : `Save ${thing.title}`}
            onPress={() => (saves.canSave ? void saves.toggle(target, thing.title) : router.push("/welcome"))}>{saved ? "Saved" : "Save"}</Button>
        </View>
        {isMadeUpVenueName(thing.placeName) ? <Text variant="headline">{MADE_UP_VENUE}</Text> : null}
        {thing.bookingNote ? <Notice tone="plain" icon="info">{thing.bookingNote}</Notice> : null}
        {saves.error ? <Notice tone="error" icon="warning-circle">{saves.error}</Notice> : null}
        <Surface flat style={{ padding: space[4], gap: space[2] }}>
          {facts.map(([label, value]) => (
            <View key={label} style={{ flexDirection: "row", justifyContent: "space-between", gap: space[3] }}>
              <Text variant="headline">{label}</Text>
              <Text variant="body" style={{ flexShrink: 1, textAlign: "right" }}>{value}</Text>
            </View>
          ))}
        </Surface>
        {thing.sources.length ? <Text variant="footnote" color="text-muted">{`Found on ${thing.sources.map((s) => s.name).join(", ")}. Check details before you go.`}</Text> : null}
        {checked ? <Text variant="footnote" color="text-muted">{checked}</Text> : null}
        {thing.placeId ? <Button kind="tinted" icon="storefront" onPress={() => router.push(`/place/${thing.placeId}?from=link` as never)}>{`About the venue${thing.placeName ? `: ${thing.placeName}` : ""}`}</Button> : null}
        {booking ? <Button kind="tinted" icon="ticket" onPress={() => void openOut(booking, "ticket", () => {}).then((ok) => setFailed(!ok))}>Book on their page</Button> : null}
        {failed ? <Notice tone="error" icon="warning-circle">That link didn't open on this phone.</Notice> : null}
      </ScrollView>
      <View style={{ flexDirection: "row", gap: space[3], paddingHorizontal: space.gutter, paddingTop: space[3], paddingBottom: insets.bottom + space[3], borderTopWidth: 0.5, borderTopColor: c.hair }}>
        {open.length ? <Button kind="plain" icon="paper-plane-tilt" label={`Pitch ${thing.title} to a plan, or start a new plan`} onPress={() => setPitching(true)} testID="pitch">Pitch</Button> : null}
        <View style={{ flex: 1 }}>
          <Button full icon="users-three" onPress={() => router.push(`/crew/pick/new-plan?activityId=${thing.id}` as never)} testID="plan-this">Plan this</Button>
        </View>
      </View>
      <PitchSheet open={pitching} onClose={() => setPitching(false)} plans={open} target={{ activityId: thing.id }} name={thing.title} source="search" />
    </View>
  );
}
