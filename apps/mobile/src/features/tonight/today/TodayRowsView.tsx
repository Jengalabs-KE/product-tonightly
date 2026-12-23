/**
 * The Today rows, drawn from props (plan/17 F7, T22, T24). Every state is here: loading, error, the rows,
 * a row's own empty line, and PF21's stale, paused, error and quiet states (buildTodayStates). Kit parts only.
 */
import { buildTodayStates, failedRowTitle } from "@tonightly/contracts";
import { Button, EmptyState, ExploreCard, SectionHeader, Tag, Text, tokens } from "@tonightly/ui-native/v2";
import { ScrollView, View } from "react-native";
import { Notice, Surface } from "@/src/ui";
import { careLine, matchLine, metaOf, type TodayCard, type TodayData } from "./model";

export const TODAY_CARD_WIDTH = 272;

export type TodayRowsViewProps = {
  state: "loading" | "ready" | "error";
  data?: TodayData;
  onOpen?: (card: TodayCard) => void;
  onRetry?: () => void;
  now?: Date;
  /** The area picked on this phone, if any. */
  areaName?: string | null;
  /** A refresh failed and these rows are the ones already on screen. */
  refreshFailed?: boolean;
  /** "See places instead" and the quiet area's way out. */
  onExplore?: () => void;
};

const GUTTER = { paddingHorizontal: tokens.space.gutter } as const;

/** A card that says one thing and offers one way on (paused trends, a quiet area). */
function SayCard({ testID, title, body, action, onAction }: { testID: string; title: string; body: string; action: string; onAction?: () => void }) {
  return (
    <View testID={testID} style={{ ...GUTTER, marginTop: tokens.space[2] }}>
      <Surface style={{ padding: tokens.space[4], gap: tokens.space[2] }}>
        <Text variant="title-3" heading>{title}</Text>
        <Text variant="body" color="text-2">{body}</Text>
        {onAction ? <Button kind="tinted" size="sm" onPress={onAction}>{action}</Button> : null}
      </Surface>
    </View>
  );
}

export function TodayRowsView({ state, data, onOpen, onRetry, now = new Date(), areaName, refreshFailed, onExplore }: TodayRowsViewProps) {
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
  const states = buildTodayStates({ data, now, areaName, near: true, refreshFailed });
  const { trends, quiet } = states;
  return (
    <View testID="today-rows">
      {states.errorBanner ? (
        <View testID="today-error-banner" style={{ ...GUTTER, marginTop: tokens.space[4], gap: tokens.space[2] }}>
          <Notice tone="error">{states.errorBanner}</Notice>
          {onRetry ? <Button kind="plain" size="sm" onPress={onRetry}>Try again</Button> : null}
        </View>
      ) : null}
      {data.rows.map((row) => {
        if (trends.state === "paused" && trends.rowKey === row.key) {
          return (
            <View key={row.key} testID={`today-row-${row.key}`} style={{ marginTop: tokens.space[6] }}>
              <SectionHeader title={row.title} />
              <SayCard testID="today-paused" title={trends.title} body={trends.body} action={trends.action} onAction={onExplore} />
            </View>
          );
        }
        if (!states.rows.includes(row)) return null;
        const fullLine = (trends.state === "fresh" || trends.state === "stale") && trends.rowKey === row.key;
        const tagOnly = !fullLine && trends.state === "stale" && trends.tagRowKeys.includes(row.key);
        return (
          <View key={row.key} testID={`today-row-${row.key}`} style={{ marginTop: tokens.space[6] }}>
            <SectionHeader title={row.title} />
            {tagOnly && trends.state === "stale" ? <View style={{ ...GUTTER, marginBottom: tokens.space[3], alignItems: "flex-start" }}><Tag kind="warning">{trends.tag}</Tag></View> : null}
            {fullLine && (trends.state === "fresh" || trends.state === "stale") ? (
              <View testID={trends.state === "stale" ? "today-stale" : "today-counted"} style={{ ...GUTTER, marginBottom: tokens.space[3], gap: tokens.space[1], alignItems: "flex-start" }}>
                {trends.state === "stale" ? <Tag kind="warning">{trends.tag}</Tag> : null}
                <Text variant="footnote" color={trends.state === "stale" ? "warning" : "text-muted"}>{trends.line}</Text>
              </View>
            ) : null}
            {row.failed ? (
              <View style={{ ...GUTTER, gap: tokens.space[2], alignItems: "flex-start" }}>
                <Text variant="headline">{failedRowTitle(row)}</Text>
                <Text variant="body" color="text-2">We can&apos;t load this row right now.</Text>
                {onRetry ? <Button kind="tinted" size="sm" onPress={onRetry}>Try again</Button> : null}
              </View>
            ) : row.cards.length === 0 ? (
              <View style={GUTTER}><Text variant="body" color="text-2">{row.empty}</Text></View>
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
        );
      })}
      {quiet ? <View style={{ marginTop: tokens.space[6] }}><SayCard testID="today-empty" title={quiet.title} body={quiet.body} action={quiet.action} onAction={onExplore} /></View> : null}
    </View>
  );
}
