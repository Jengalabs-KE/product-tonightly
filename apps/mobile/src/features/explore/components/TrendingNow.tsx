/**
 * Trending now on Tonight and Explore: events or places people here are saving, booking and talking
 * about right now, ranked from real counts and published by a person at Plansy. Loading, error and
 * empty states are shown; on Tonight the strip hides when there is nothing to show.
 */
import { Segmented, Text, space } from "@/src/ui";
import { trendingHead } from "@tonightly/contracts";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useAnalytics, useApi } from "@/src/shell/Shell";
import { isMissingRoute } from "../hub/call";
import { useLowData } from "../hub/lowData";
import { openItem } from "../hub/nav";
import { saveNameOf, useSaves } from "../hub/saves";
import { loadTrending, type TrendingKind } from "../hub/trending";
import { useAsync } from "../hub/useHub";
import { ItemRow } from "./ItemCard";
import { Empty, LoadError, RowsLoading, SectionHead } from "./Parts";

export function TrendingNow({ compact = false, testID = "trending-now" }: { compact?: boolean; testID?: string }) {
  const api = useApi();
  const router = useRouter();
  const analytics = useAnalytics();
  const saves = useSaves();
  const lowData = useLowData();
  // What the person tapped; until they tap, Events (on Tonight: Places when only places trend).
  const [picked, setPicked] = useState<TrendingKind | null>(null);
  // Explore loads the kind on show. Tonight (compact) loads both, so it knows when both are empty.
  const wants = (k: TrendingKind) => compact || (picked ?? "event") === k;
  const events = useAsync(wants("event") ? "trending-now:event" : null, () => loadTrending(api, "event"));
  const places = useAsync(wants("place") ? "trending-now:place" : null, () => loadTrending(api, "place"));
  const none = (d: typeof events) => d.status === "ready" && d.data.rows.length === 0;
  const kind: TrendingKind = picked ?? (compact && none(events) && places.status === "ready" && places.data.rows.length > 0 ? "place" : "event");
  const data = kind === "event" ? events : places;
  const other = kind === "event" ? places : events;
  // The route is not on this API yet: say nothing rather than show an error.
  if (data.status === "error" && !data.data && isMissingRoute(data.error)) return null;
  const rows = (data.data?.rows ?? []).slice(0, compact ? 3 : 10);
  const head = trendingHead(data.data?.countedAt, new Date());
  // Tonight hides the strip only when nothing trends at all: no events and no places. If one kind
  // is empty and the other is not, the strip and its switch stay, so the person can always get back.
  if (compact && none(events) && none(places)) return null;
  // Tonight, before the first tap: wait for the other kind rather than flash an empty note.
  const waiting = compact && picked === null && none(data) && other.status === "loading";
  return (
    <View testID={testID}>
      <SectionHead title={head.title} sub={["From real saves, plans and buzz in Nairobi.", head.line].filter(Boolean).join(" ")} />
      {/* Only the switch is padded here: the header, rows and error notice add the gutter themselves. */}
      <View style={{ paddingHorizontal: space.gutter }} testID={`${testID}-switch`}>
        <Segmented label="Trending" value={kind} onChange={(v) => setPicked(v)}
          options={[{ value: "event" as TrendingKind, label: "Events" }, { value: "place" as TrendingKind, label: "Places" }]} />
      </View>
      <View style={{ marginTop: space[3] }}>
        {data.status === "error" && !data.data ? (
          <LoadError error={data.error} onRetry={data.reload} />
        ) : !data.data || waiting ? (
          <RowsLoading label="Loading Trending now" rows={compact ? 3 : 5} picture={!lowData} />
        ) : rows.length === 0 && compact ? (
          <View testID={`${testID}-none`} style={{ paddingHorizontal: space.gutter }}>
            <Text variant="footnote" color="text-muted">
              {`${kind === "event" ? "No events are trending yet." : "No places are trending yet."}${(other.data?.rows.length ?? 0) > 0 ? (kind === "event" ? " Places are." : " Events are.") : ""}`}
            </Text>
          </View>
        ) : rows.length === 0 ? (
          <Empty kind="quiet-feed" title={kind === "event" ? "No events are trending yet." : "No places are trending yet."}
            body="When people here start saving, planning and talking about somewhere, it shows up here. We never fill this with made-up picks." />
        ) : (
          <View style={{ gap: space[3] }} testID={`${testID}-${kind}`}>
            {rows.map((r, i) => {
              const target = r.item.kind === "place" ? { placeId: r.item.id } : { eventId: r.item.id };
              return (
                <ItemRow key={r.item.key} item={r.item} lowData={lowData} testID={`${testID}-${i}`}
                  onPress={() => openItem(router, analytics, r.item, "trending", i)}
                  saved={saves.isSaved(target)}
                  onSave={() => (saves.canSave ? void saves.toggle(target, saveNameOf(r.item)) : router.push("/welcome"))}
                  extra={<Text variant="footnote" color="text-muted">{`#${r.rank}${r.isNew ? " · New" : ""}${r.words ? ` · ${r.words}` : ""}`}</Text>} />
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}
