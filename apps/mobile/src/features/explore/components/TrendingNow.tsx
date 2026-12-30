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
import { useOneError } from "../hub/oneError";
import { useAsync } from "../hub/useHub";
import { ItemRow } from "./ItemCard";
import { LoadError, ROW_FAILED, RowEmpty, RowsLoading, SectionHead } from "./Parts";

/** Nothing trends: nothing is drawn (F9). One kind trends: the strip opens on it, and the switch says the other has none. */
export function TrendingNow({ compact = false, testID = "trending-now" }: { compact?: boolean; testID?: string }) {
  const api = useApi();
  const router = useRouter();
  const analytics = useAnalytics();
  const saves = useSaves();
  const lowData = useLowData();
  // What the person tapped; until they tap, Events (Places when only places trend).
  const [picked, setPicked] = useState<TrendingKind | null>(null);
  // Both kinds load, so it is known when both are empty.
  const events = useAsync("trending-now:event", () => loadTrending(api, "event"));
  const places = useAsync("trending-now:place", () => loadTrending(api, "place"));
  const none = (d: typeof events) => d.status === "ready" && d.data.rows.length === 0;
  const kind: TrendingKind = picked ?? (none(events) && places.status === "ready" && places.data.rows.length > 0 ? "place" : "event");
  const data = kind === "event" ? events : places;
  const other = kind === "event" ? places : events;
  const missing = data.status === "error" && !data.data && isMissingRoute(data.error);
  const failure = useOneError("trending", missing ? null : data);
  // The route is not on this API yet: say nothing rather than show an error.
  if (missing || failure?.show === "nothing") return null;
  const again = () => {
    failure?.retry();
    if (other.status === "error") other.reload();
  };
  const rows = (data.data?.rows ?? []).slice(0, compact ? 3 : 10);
  const head = trendingHead(data.data?.countedAt, new Date());
  // Hidden only when nothing trends at all: no events and no places. If one kind is empty and the other is not,
  // the strip and its switch stay, so the person can always get back.
  if (none(events) && none(places)) return null;
  // Before the first tap: wait for the other kind rather than flash an empty note.
  const waiting = picked === null && none(data) && other.status === "loading";
  if (data.status === "error" && failure?.page) return <View testID={testID}><LoadError what="Explore" error={data.error} onRetry={again} /></View>;
  if (failure?.show === "line" && other.status !== "ready") return <View testID={testID}><SectionHead title={head.title} /><RowEmpty text={ROW_FAILED} /></View>;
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
          <LoadError what="what is trending" error={data.error} onRetry={again} />
        ) : !data.data || waiting ? (
          <RowsLoading label="Loading Trending now" rows={3} picture={!lowData} />
        ) : rows.length === 0 ? (
          <View testID={`${testID}-none`} style={{ paddingHorizontal: space.gutter }}>
            <Text variant="footnote" color="text-muted">
              {`${kind === "event" ? "No events are trending yet." : "No places are trending yet."}${(other.data?.rows.length ?? 0) > 0 ? (kind === "event" ? " Places are." : " Events are.") : ""}`}
            </Text>
          </View>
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
