// PF21 (U1 `sources`) on the phone: drawn from the source registry, never a fixed list. A paused source
// says "Paused".
import { groupSources, groupState } from "@tonightly/contracts";
import type { U1Data } from "@tonightly/contracts/u1-fixture";
import { View } from "react-native";
import { ListGroup, ListRow, Text, space } from "@/src/ui";
import { Gutter, Say } from "./parts";

export function SourcesView({ data, onReload }: { data: U1Data; onReload: () => void }) {
  return (
    <View testID="sources-u1" style={{ gap: space[4] }}>
      <Gutter>
        <Text variant="body" color="text-2">Plansy shows going-out places, events and trends from these sources. We keep venue facts and counts, never people's names, handles or photos.</Text>
      </Gutter>
      {data.status !== "ready" ? (
        <Say alert testID="sources-error" title="Sources didn't load." body="Something went wrong on our side." action="Try again" onAction={onReload} />
      ) : (
        <ListGroup footer="A venue can ask us to fix or remove its data; we act within 24 hours.">
          {groupSources(data.registry).map((g) => (
            <ListRow key={g.name} title={g.name} subtitle={[...new Set(g.rows.map((s) => s.gives))].join("; ")} value={groupState(g).text} />
          ))}
        </ListGroup>
      )}
    </View>
  );
}
