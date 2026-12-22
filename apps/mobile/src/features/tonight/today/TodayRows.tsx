/** Fills the Today rows from `GET /today`: the chip, the picked area and where the person is. */
import { Chip, ChipRow } from "@/src/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { space } from "@/src/ui";
import { useHubLocation } from "../../explore/hub/location";
import { useAsync, useHubSource, useWho } from "../../explore/hub/useHub";
import { loadToday, type TodayCard, type TodayChipKey } from "./model";
import { TodayRowsView } from "./TodayRowsView";

export function TodayRows() {
  const src = useHubSource();
  const loc = useHubLocation();
  const router = useRouter();
  const who = useWho();
  const [chip, setChip] = useState<TodayChipKey | undefined>(undefined);
  const ready = loc.state.kind !== "loading";
  const data = useAsync(ready ? `${who}:today:${chip ?? "auto"}:${loc.where.lat},${loc.where.lng}` : null, () => loadToday(src, loc.where, chip));
  const open = (c: TodayCard) => router.push((c.kind === "event" ? `/event/${c.id}` : `/place/${c.id}`) as never);
  const chips = data.data?.chips ?? [];
  return (
    <>
      {chips.length ? (
        <View style={{ marginTop: space[3] }} testID="time-chips">
          <ChipRow scroll label="When">
            {chips.map((c) => <Chip key={c.key} selected={c.key === data.data?.chip} onPress={() => setChip(c.key)}>{c.label}</Chip>)}
          </ChipRow>
        </View>
      ) : null}
      <TodayRowsView state={data.data ? "ready" : data.status === "error" ? "error" : "loading"} data={data.data} onOpen={open} onRetry={data.reload}
        areaName={loc.state.kind === "area" ? loc.state.name : null} refreshFailed={data.refreshError !== undefined} onExplore={() => router.push("/explore")} />
    </>
  );
}
