/**
 * Fills the Today rows from `GET /today`: the chip, the picked area and where the person is. It is the page's one list
 * (M5-03): what the screen puts above, one item per row, then what it puts below, so rows off the screen are not drawn.
 */
import { Chip, ChipRow, List, TAP, space, type ListProps } from "@/src/ui";
import { useRouter } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import { useHubLocation } from "../../explore/hub/location";
import { useRefresh } from "../../explore/hub/refresh";
import { useAsync, useHubSource, useWho } from "../../explore/hub/useHub";
import { loadToday, type TodayCard, type TodayChipKey } from "./model";
import { todayBlocks, type TodayBlock } from "./TodayRowsView";

type PageProps = Pick<ListProps<TodayBlock>, "refreshControl" | "onScroll" | "scrollEventThrottle" | "contentContainerStyle"> & { above?: ReactNode; below?: ReactNode;
  /** Told when nothing of Today loaded: that is the page's one error, and what is under it adds no second one (F19). */
  onFailed?: (failed: boolean) => void };
const blockKey = (b: TodayBlock) => b.key;
const draw = (b: TodayBlock) => b.node;

export function TodayRows({ above, below, onFailed, ...page }: PageProps = {}) {
  const src = useHubSource();
  const loc = useHubLocation();
  const router = useRouter();
  const who = useWho();
  const pull = useRefresh();
  const [chip, setChip] = useState<TodayChipKey | undefined>(undefined);
  const ready = loc.state.kind !== "loading";
  const data = useAsync(ready ? `${who}:today:${chip ?? "auto"}:${loc.where.lat},${loc.where.lng}` : null, () => loadToday(src, loc.where, chip));
  const open = (c: TodayCard) => router.push((c.kind === "event" ? `/event/${c.id}` : `/place/${c.id}`) as never);
  const chips = data.data?.chips ?? [];
  // With rows on screen (a failed refresh, or a row that failed alone), try again as a pull does, which
  // keeps them. `reload` drops what is held first.
  const retry = data.data && pull ? pull.refresh : data.reload;
  const state = data.data ? "ready" : data.status === "error" ? "error" : "loading";
  const blocks = todayBlocks({ state, data: data.data, onOpen: open, onRetry: retry, error: data.status === "error" ? data.error : undefined,
    areaName: loc.state.kind === "area" ? loc.state.name : null, refreshFailed: data.refreshError !== undefined, onExplore: () => router.push("/explore"), onAsk: () => router.push("/ask") });
  const failed = state === "error" || (!!data.data?.rows.length && data.data.rows.every((r) => r.failed));
  useEffect(() => onFailed?.(failed), [failed, onFailed]);
  return (
    <List data={blocks} keyOf={blockKey} renderItem={draw}
      // One kind per row: a row's sideways place must never be handed to another row.
      getItemType={blockKey}
      // What is above fills in after the first draw; the page must stay at its top, not follow the first row down.
      maintainVisibleContentPosition={{ disabled: true }}
      ListHeaderComponent={
        <>
          {above}
          {chips.length ? (
            <View style={{ marginTop: space[3] }} testID="time-chips">
              <ChipRow scroll label="When">
                {chips.map((c) => <Chip key={c.key} selected={c.key === data.data?.chip} onPress={() => setChip(c.key)}>{c.label}</Chip>)}
              </ChipRow>
            </View>
          // The chips come with the rows: hold their height meanwhile.
          ) : state === "loading" ? <View testID="time-chips-hold" style={{ marginTop: space[3], height: TAP }} /> : null}
        </>
      }
      ListFooterComponent={<>{below}</>}
      {...page}
    />
  );
}
