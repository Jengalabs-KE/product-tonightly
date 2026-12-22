/**
 * The Today rows, drawn from props (plan/17 F7, T22, T24). Every state is here: loading, error, the rows,
 * and a row's own empty line. Kit parts only.
 */
import { EmptyState, ExploreCard, SectionHeader, Text, tokens } from "@tonightly/ui-native/v2";
import { ScrollView, View } from "react-native";
import { careLine, matchLine, metaOf, type TodayCard, type TodayData } from "./model";

export const TODAY_CARD_WIDTH = 272;

export type TodayRowsViewProps = {
  state: "loading" | "ready" | "error";
  data?: TodayData;
  onOpen?: (card: TodayCard) => void;
  onRetry?: () => void;
};

export function TodayRowsView({ state, data, onOpen, onRetry }: TodayRowsViewProps) {
  if (state === "loading") {
    return (
      <View testID="today-loading" accessibilityRole="progressbar" aria-label="Loading Today" style={{ flexDirection: "row", gap: tokens.space[3], paddingHorizontal: tokens.space.gutter, overflow: "hidden" }}>
        {[0, 1].map((i) => <View key={i} style={{ width: TODAY_CARD_WIDTH }}><ExploreCard kind="place" title="" meta="" loading /></View>)}
      </View>
    );
  }
  if (state === "error" || !data) {
    return <View testID="today-error"><EmptyState compact title="We can't load Today right now." body="Check your connection and try again." action={onRetry ? "Try again" : undefined} onAction={onRetry} /></View>;
  }
  return (
    <View testID="today-rows">
      {data.rows.map((row) => (
        <View key={row.key} testID={`today-row-${row.key}`} style={{ marginTop: tokens.space[6] }}>
          <SectionHeader title={row.title} />
          {row.failed ? (
            <View style={{ paddingHorizontal: tokens.space.gutter }}><Text variant="body" color="text-2">We can&apos;t load this row right now.</Text></View>
          ) : row.cards.length === 0 ? (
            <View style={{ paddingHorizontal: tokens.space.gutter }}><Text variant="body" color="text-2">{row.empty}</Text></View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: tokens.space[3], paddingHorizontal: tokens.space.gutter }}>
              {row.cards.map((c) => (
                <View key={`${c.kind}-${c.id}`} style={{ width: TODAY_CARD_WIDTH, gap: tokens.space[1] }}>
                  <ExploreCard kind={c.kind} title={c.name} meta={metaOf(c)} photo={null} warning={undefined} personalised={data.personal} locationOn={data.usedPosition}
                    onPress={onOpen ? () => onOpen(c) : undefined} />
                  <Text variant="footnote" color="text-2">{careLine(c, new Date(data.at))}</Text>
                  {matchLine(c) ? <Text variant="footnote" color="text-2">{matchLine(c)}</Text> : null}
                  {c.facts.length ? <Text variant="footnote" color="text-muted">{c.facts.join(" · ")}</Text> : null}
                </View>
              ))}
            </ScrollView>
          )}
        </View>
      ))}
    </View>
  );
}
