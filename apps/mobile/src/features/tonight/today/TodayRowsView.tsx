/**
 * The Today rows, drawn from props (plan/17 F7, T22, T24). Every state is here: loading, error, the rows, and PF21's
 * stale, error and quiet states (buildTodayStates). A row with nothing in it is not drawn (F6). Kit parts only.
 * `todayBlocks` gives the same page as separate blocks, one per row, so the screen can draw it as a list (M5-03).
 */
import { buildTodayStates, failedRowTitle, isMadeUpVenueName, MADE_UP_VENUE } from "@tonightly/contracts";
import { Button, CardRow, CardRowSkeleton, EmptyState, ExploreCard, Photo, SectionHeader, Tag, Text, tokens } from "@tonightly/ui-native/v2";
import { useCallback, type ReactElement } from "react";
import { View } from "react-native";
import { Notice, Surface } from "@/src/ui";
import { CardPhoto, useCardPhoto } from "../../explore/components/CardPhoto";
import { LoadError } from "../../explore/components/Parts";
import { DarkTag } from "../../explore/components/ItemCard";
import { HELD_ROWS, careLine, isSoldOut, matchLine, metaOf, rowsToDraw, type TodayCard, type TodayData } from "./model";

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
  /** Why it did not load, when `state` is "error". */
  error?: unknown;
  /** The quiet area's way out. */
  onExplore?: () => void;
  /** The way out when no row has anything: Tilly. */
  onAsk?: () => void;
};

const GUTTER = { paddingHorizontal: tokens.space.gutter } as const;

/** A card that says one thing and offers one way on (a quiet area). */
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
        {isSoldOut(c) ? <View pointerEvents="none" style={{ position: "absolute", top: tokens.space[3], left: tokens.space[3] }}><DarkTag>Sold out</DarkTag></View> : null}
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
const noRetry = () => undefined;
const cardKey = (c: TodayCard) => `${c.kind}-${c.id}`;

/** One block of the Today page: a row, or a message that stands where rows would. */
export type TodayBlock = { key: string; node: ReactElement };

export function todayBlocks({ state, data, onOpen, onRetry, now = new Date(), areaName, refreshFailed, onExplore, onAsk, error }: TodayRowsViewProps): TodayBlock[] {
  if (state === "loading") {
    // Row-shaped places, so the rows land where they were held (M9-02). Said aloud once.
    return Array.from({ length: HELD_ROWS }, (_, i) => ({ key: `loading-${i}`, node: (
      <View testID={i ? "today-skeleton" : "today-loading"} aria-hidden={i ? true : undefined} style={{ marginTop: tokens.space[6] }}>
        <CardRowSkeleton label="Loading Today" title count={2} width={TODAY_CARD_WIDTH} height={(TODAY_CARD_WIDTH * 3) / 4} />
      </View>
    ) }));
  }
  if (state === "error" || !data) {
    return [{ key: "error", node: <View testID="today-error"><LoadError what="Today" error={error} onRetry={onRetry ?? noRetry} /></View> }];
  }
  const states = buildTodayStates({ data, now, areaName, near: true, refreshFailed });
  const { trends, quiet } = states;
  const blocks: TodayBlock[] = [];
  const drawn = rowsToDraw(data);
  const failed = drawn.filter((r) => r.failed);
  if (failed.length && failed.length === data.rows.length) return todayBlocks({ state: "error", onRetry });
  if (!drawn.length && !states.errorBanner) {
    return [{ key: "all-empty", node: <View testID="today-all-empty"><EmptyState icon="compass" title="Quiet around here right now." body="Try another area or ask Tilly." action={onAsk ? "Ask Tilly" : undefined} onAction={onAsk} /></View> }];
  }
  if (states.errorBanner) {
    blocks.push({ key: "banner", node: (
      <View testID="today-error-banner" style={{ ...GUTTER, marginTop: tokens.space[4], gap: tokens.space[2] }}>
        {/* The one error on the page (F19): the rows that did not load are named here, not one by one below. */}
        <Notice tone="error">{[states.errorBanner, ...failed.map(failedRowTitle)].join(" ")}</Notice>
        {onRetry ? <Button kind="plain" size="sm" onPress={onRetry}>Try again</Button> : null}
      </View>
    ) });
  }
  for (const row of drawn) {
    if (row.failed) continue;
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
        <Cards cards={row.cards} data={data} onOpen={onOpen} />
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
