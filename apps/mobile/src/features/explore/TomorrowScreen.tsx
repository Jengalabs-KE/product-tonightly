/**
 * Tomorrow (plan/17 T24): the events listed for tomorrow's city day, soonest first, from GET /events.
 * No distance and no reason line: the plain list says only what each listing says.
 */
import { useRouter } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAnalytics } from "@/src/shell/Shell";
import { IconButton, List, Notice, Text, space, useTheme } from "@/src/ui";
import { ItemRow } from "./components/ItemCard";
import { Empty, LoadError, RowsLoading } from "./components/Parts";
import { fromContractEvent, itemKey } from "./hub/cards";
import { BAR_NIGHTS, tomorrowWindow } from "./hub/feeds";
import { useLowData } from "./hub/lowData";
import { openItem } from "./hub/nav";
import { usePullRefresh } from "./hub/refresh";
import { saveNameOf, useSaves } from "./hub/saves";
import { useAsync, useHubSource } from "./hub/useHub";

export function TomorrowScreen({ onBack }: { onBack: () => void }) {
  const src = useHubSource();
  const router = useRouter();
  const analytics = useAnalytics();
  const saves = useSaves();
  const lowData = useLowData();
  const insets = useSafeAreaInsets();
  const c = useTheme().colors;
  const pull = usePullRefresh(insets.top + space[2]);
  const now = src.now?.() ?? new Date();
  const { from, to } = tomorrowWindow(now);
  const data = useAsync(`tomorrow:${from.toISOString()}`, async () => {
    const r = await src.api.call("listEvents", { query: { from: from.toISOString(), to: to.toISOString(), limit: 100 } });
    // A listing linked to a place may carry no venue words: send the person to the page that names it.
    // Drinks and nightlife events show when asked for, in Explore's filters.
    return r.events.filter((e) => e.status !== "cancelled" && !BAR_NIGHTS.includes(e.category)).map((e) => fromContractEvent(e, now, e.venueText ?? (e.placeId ? "Venue on the event page" : null)));
  });
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} testID="tomorrow">
      {pull.ring}
      <List
        data={data.data ?? []}
        keyOf={itemKey}
        maintainVisibleContentPosition={{ disabled: true }}
        extraData={saves.version}
        refreshControl={pull.control}
        onScroll={pull.onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: space[8] }}
        ListHeaderComponent={
          <View style={{ paddingTop: insets.top + space[2], paddingBottom: space[3], paddingHorizontal: space.gutter, gap: space[2] }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
              <IconButton icon="caret-left" label="Back" onPress={onBack} />
              <View style={{ flex: 1 }}><Text variant="title-1" heading>Events tomorrow</Text></View>
            </View>
            {saves.error ? <Notice tone="error" icon="warning-circle">{saves.error}</Notice> : null}
          </View>
        }
        renderItem={(item, index) => (
          <View style={{ marginBottom: space[3] }}>
            <ItemRow item={item} lowData={lowData} testID={`tomorrow-item-${index}`} onPress={() => openItem(router, analytics, item, null, index, "list")}
              saved={saves.isSaved({ eventId: item.id })}
              onSave={() => (saves.canSave ? void saves.toggle({ eventId: item.id }, saveNameOf(item)) : router.push("/welcome"))} />
          </View>
        )}
        ListEmptyComponent={
          data.status === "error" && !data.data ? <LoadError what="tomorrow" error={data.error} onRetry={data.reload} />
          : !data.data ? <RowsLoading label="Loading Events tomorrow" picture={!lowData} />
          : <Empty title="Nothing listed for tomorrow yet." body="Check back later, or try Explore." action="Back" onAction={onBack} />
        }
      />
    </View>
  );
}
