/**
 * The Today rows, drawn from props (plan/17 F7, T22, T24). Every state is here: loading, error, the rows,
 * a row's own empty line, and PF21's stale, paused, error and quiet states (buildTodayStates). Kit parts only.
 * `todayBlocks` gives the same page as separate blocks, one per row, so the screen can draw it as a list (M5-03).
 */
import { buildTodayStates, failedRowTitle, isMadeUpVenueName, MADE_UP_VENUE } from "@tonightly/contracts";
import { Button, CardRow, CardRowSkeleton, EmptyState, ExploreCard, Photo, SectionHeader, Tag, Text, tokens } from "@tonightly/ui-native/v2";
import { useCallback, type ReactElement } from "react";
import { View } from "react-native";
import { Notice, Surface } from "@/src/ui";
import { CardPhoto, useCardPhoto } from "../../explore/components/CardPhoto";
import { careLine, expectedRows, matchLine, metaOf, type TodayCard, type TodayData } from "./model";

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
  /** While loading: how many rows to hold a place for. Left out: what the server sends for the time now. */
  rows?: number;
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

/**
 * One card with its lines. The kit card draws its own photo and has no slot around it, so while the card is touched the
 * same photo is laid over it to carry the tag that grows into the page's photo (M6-03).
 */
function CardCell({ c, data, onOpen }: { c: TodayCard; data: TodayData; onOpen?: (card: TodayCard) => void }) {
  const photo = useCardPhoto(c.kind === "event" ? "event" : "place", c.id);
  return (
    <View style={{ width: TODAY_CARD_WIDTH, gap: tokens.space[1] }} onTouchStart={photo.claim}>
      <View>
        <ExploreCard kind={c.kind} title={c.name} meta={metaOf(c)} photo={null} warning={undefined} personalised={data.personal} locationOn={data.usedPosition}
          onPress={onOpen ? () => onOpen(c) : undefined} />
        {photo.claimed ? (
          <View pointerEvents="none" aria-hidden style={{ position: "absolute", top: 0, left: 0, right: 0 }}>
            <CardPhoto photo={photo}><Photo uri={null} height={(TODAY_CARD_WIDTH * 3) / 4} /></CardPhoto>
          </View>
        ) : null}
      </View>
      {isMadeUpVenueName(c.name) ? <Text variant="footnote" color="text-2">{MADE_UP_VENUE}</Text> : null}
      <Text variant="footnote" color="text-2">{careLine(c, new Date(data.at))}</Text>
      {matchLine(c) ? <Text variant="footnote" color="text-2">{matchLine(c)}</Text> : null}
      {c.facts.length ? <Text variant="footnote" color="text-muted">{c.facts.join(" · ")}</Text> : null}
    </View>
  );
}

/** One row's cards, side by side in the kit's recycling row. */
function Cards({ cards, data, onOpen }: { cards: TodayCard[]; data: TodayData; onOpen?: (card: TodayCard) => void }) {
  const draw = useCallback((c: TodayCard) => <CardCell c={c} data={data} onOpen={onOpen} />, [data, onOpen]);
  return <CardRow data={cards} keyOf={cardKey} renderItem={draw} />;
}
const cardKey = (c: TodayCard) => `${c.kind}-${c.id}`;

/** One block of the Today page: a row, or a message that stands where rows would. */
export type TodayBlock = { key: string; node: ReactElement };

export function todayBlocks({ state, data, onOpen, onRetry, now = new Date(), areaName, refreshFailed, onExplore, rows }: TodayRowsViewProps): TodayBlock[] {
  if (state === "loading") {
    // One row-shaped place per row to come, so the rows land where they were held (M9-02). Said aloud once.
    return Array.from({ length: rows ?? expectedRows(undefined, now) }, (_, i) => ({ key: `loading-${i}`, node: (
      <View testID={i ? "today-skeleton" : "today-loading"} aria-hidden={i ? true : undefined} style={{ marginTop: tokens.space[6] }}>
        <CardRowSkeleton label="Loading Today" title count={2} width={TODAY_CARD_WIDTH} height={(TODAY_CARD_WIDTH * 3) / 4} />
      </View>
    ) }));
  }
  if (state === "error" || !data) {
    return [{ key: "error", node: <View testID="today-error"><EmptyState compact title="We can't load Today right now." body="Check your connection and try again." action={onRetry ? "Try again" : undefined} onAction={onRetry} /></View> }];
  }
  const states = buildTodayStates({ data, now, areaName, near: true, refreshFailed });
  const { trends, quiet } = states;
  const blocks: TodayBlock[] = [];
  if (states.errorBanner) {
    blocks.push({ key: "banner", node: (
      <View testID="today-error-banner" style={{ ...GUTTER, marginTop: tokens.space[4], gap: tokens.space[2] }}>
        <Notice tone="error">{states.errorBanner}</Notice>
        {onRetry ? <Button kind="plain" size="sm" onPress={onRetry}>Try again</Button> : null}
      </View>
    ) });
  }
  for (const row of data.rows) {
    if (trends.state === "paused" && trends.rowKey === row.key) {
      blocks.push({ key: row.key, node: (
        <View testID={`today-row-${row.key}`} style={{ marginTop: tokens.space[6] }}>
          <SectionHeader title={row.title} />
          <SayCard testID="today-paused" title={trends.title} body={trends.body} action={trends.action} onAction={onExplore} />
        </View>
      ) });
      continue;
    }
    if (!states.rows.includes(row)) continue;
    const fullLine = (trends.state === "fresh" || trends.state === "stale") && trends.rowKey === row.key;
    const tagOnly = !fullLine && trends.state === "stale" && trends.tagRowKeys.includes(row.key);
    blocks.push({ key: row.key, node: (
      <View testID={`today-row-${row.key}`} style={{ marginTop: tokens.space[6] }}>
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
          <Cards cards={row.cards} data={data} onOpen={onOpen} />
        )}
      </View>
    ) });
  }
  if (quiet) blocks.push({ key: "quiet", node: <View style={{ marginTop: tokens.space[6] }}><SayCard testID="today-empty" title={quiet.title} body={quiet.body} action={quiet.action} onAction={onExplore} /></View> });
  return blocks;
}

/** The blocks in one plain column (the states on their own, outside the screen's list). */
export function TodayRowsView(props: TodayRowsViewProps) {
  const blocks = todayBlocks(props).map((b) => <View key={b.key}>{b.node}</View>);
  return props.state === "ready" && props.data ? <View testID="today-rows">{blocks}</View> : <>{blocks}</>;
}
