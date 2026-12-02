/**
 * Trending now on Tonight and Explore: events or places people here are saving, booking and talking
 * about right now, ranked from real counts and published by a person at Plansy. Loading, error and
 * empty states are shown; on Tonight the strip hides when there is nothing to show.
 */
import { SegmentedControl, Text } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useAnalytics, useApi } from "@/src/shell/Shell";
import { isMissingRoute } from "../hub/call";
import { useLowData } from "../hub/lowData";
import { openItem } from "../hub/nav";
import { useSaves } from "../hub/saves";
import { loadTrending, type TrendingKind } from "../hub/trending";
import { useAsync } from "../hub/useHub";
import { ItemRow } from "./ItemCard";
import { Empty, LoadError, Loading, SectionHead } from "./Parts";

export function TrendingNow({ compact = false, testID = "trending-now" }: { compact?: boolean; testID?: string }) {
  const api = useApi();
  const router = useRouter();
  const analytics = useAnalytics();
  const saves = useSaves();
  const lowData = useLowData();
  const [kind, setKind] = useState<TrendingKind>("event");
  const data = useAsync(`trending-now:${kind}`, () => loadTrending(api, kind));
  // The route is not on this API yet: say nothing rather than show an error.
  if (data.status === "error" && !data.data && isMissingRoute(data.error)) return null;
  const rows = (data.data ?? []).slice(0, compact ? 3 : 10);
  if (compact && data.status === "ready" && rows.length === 0) return null;
  return (
    <View testID={testID}>
      <SectionHead title="Trending now" icon="sparkle" sub="From real saves, plans and buzz in Nairobi" />
      <SegmentedControl label="Trending" value={kind} onChange={(v) => setKind(v as TrendingKind)}
        options={[{ value: "event", label: "Events" }, { value: "place", label: "Places" }]} />
      <View style={{ marginTop: 12 }}>
        {data.status === "error" && !data.data ? (
          <LoadError error={data.error} onRetry={data.reload} />
        ) : !data.data ? (
          <Loading label="Loading Trending now" height={200} />
        ) : rows.length === 0 ? (
          <Empty kind="quiet-feed" title={kind === "event" ? "No events are trending yet." : "No places are trending yet."}
            body="When people here start saving, planning and talking about somewhere, it shows up here. We never fill this with made-up picks." />
        ) : (
          <View style={{ gap: 10 }} testID={`${testID}-${kind}`}>
            {rows.map((r, i) => {
              const target = r.item.kind === "place" ? { placeId: r.item.id } : { eventId: r.item.id };
              return (
                <ItemRow key={r.item.key} item={r.item} lowData={lowData} testID={`${testID}-${i}`}
                  onPress={() => openItem(router, analytics, r.item, "trending", i)}
                  saved={saves.isSaved(target)}
                  onSave={() => (saves.canSave ? void saves.toggle(target) : router.push("/welcome"))}
                  extra={<Text variant="caption" color="muted">{`#${r.rank}${r.isNew ? " · New" : ""}${r.words ? ` · ${r.words}` : ""}`}</Text>} />
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}
