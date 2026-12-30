import { useCallback, type ReactElement, type ReactNode } from "react";
import { View } from "react-native";
import { isNetworkError, messageFor } from "@/src/shell/api";
import { useOffline } from "@/src/shell/OfflineBanner";
import { useSafeLine } from "@/src/shell/Shell";
import { CardRow, EmptyCopy, ListRowSkeleton, LoadingState, SectionHeader, Text, space, type EmptyKind } from "@/src/ui";
import { ErrorState as KitErrorState } from "@tonightly/ui-native/v2";
import { itemKey, type HubItem } from "../hub/cards";
import type { Mode } from "../hub/feeds";
import { brandWords } from "../hub/words";
import { ItemTile, TILE_WIDTH, type CardProps } from "./ItemCard";

/** Section title with an optional "See all" (the kit's section header; spacing comes from the tokens). */
export function SectionHead({ title, action, onAction, sub }: { title: string; action?: string; onAction?: () => void; sub?: string; /** Accepted from older callers; the kit's header draws no icon. */ icon?: string }) {
  return <SectionHeader title={title} subtitle={sub} seeAllLabel={action} onSeeAll={action ? onAction : undefined} />;
}

const GAP = space[3];

/**
 * A horizontal row of cards in the kit's recycling row (M5-04), with a fixed item width that it snaps to,
 * so it stays smooth on a low-end phone.
 */
export function Carousel({ items, render, width = TILE_WIDTH, label, testID }: {
  items: HubItem[];
  render: (item: HubItem, index: number) => ReactElement;
  width?: number;
  label: string;
  testID?: string;
}) {
  const renderItem = useCallback((item: HubItem, index: number) => <View style={{ width }}>{render(item, index)}</View>, [render, width]);
  return (
    <CardRow
      testID={testID}
      aria-label={label}
      data={items}
      keyOf={itemKey}
      renderItem={renderItem}
      gap={GAP}
      snapToInterval={width + GAP}
      decelerationRate="fast"
    />
  );
}

export type TileRenderer = (item: HubItem, index: number) => ReactElement;

export function tileRenderer(p: Pick<CardProps, "lowData"> & { onOpen: (item: HubItem, index: number) => void; saved: (item: HubItem) => boolean | undefined; onSave?: (item: HubItem) => void; width?: number }): TileRenderer {
  return (item, index) => (
    <ItemTile item={item} width={p.width} lowData={p.lowData} onPress={() => p.onOpen(item, index)} saved={p.saved(item)} onSave={p.onSave && (item.kind === "place" || item.kind === "event") ? () => p.onSave!(item) : undefined} />
  );
}

/** The picture of an ItemRow, for its loading shape. */
const ROW_PICTURE = 76;

/** Rows shaped like the cards to come (M9-02): the picture's place (none when there will be none) and two lines. */
export function RowsLoading({ label = "Loading", rows = 5, picture = true }: { label?: string; rows?: number; picture?: boolean }) {
  return <ListRowSkeleton label={label} rows={rows} lead={picture ? ROW_PICTURE : 0} />;
}

/** A loading row that keeps its height, for the pages outside Today and Explore. */
export function Loading({ label = "Loading", height = 120 }: { label?: string; height?: number }) {
  return (
    <View style={{ minHeight: height, justifyContent: "center" }}>
      <LoadingState label={label} />
    </View>
  );
}

/**
 * A failed load (F19): what did not load, why, what is safe (said only to somebody signed in), and one button. The offline words only when the phone is
 * offline. `what`: "Today", "your search".
 */
export function LoadError({ error, onRetry, what = "this" }: { error: unknown; onRetry: () => void; what?: string }) {
  const offline = useOffline();
  const safe = useSafeLine();
  if (offline && isNetworkError(error)) return <KitErrorState kind="network" onAction={onRetry} />;
  const why = isNetworkError(error) ? "We can't reach Plansy right now." : brandWords(messageFor(error));
  return <KitErrorState title={`We couldn't load ${what}`} body={why} safe={safe} onAction={onRetry} />;
}

/** A row under the page's one error: said in a line, not with a second error (F19). */
export const ROW_FAILED = "This didn't load either.";

/** Said under a list that came from the basic routes rather than B25's ranking. */
export function ModeNote({ mode }: { mode: Mode }) {
  if (mode !== "basic") return null;
  return <Text variant="footnote" color="text-muted" style={{ marginTop: space[2] }}>Sorted by distance and time for now. Picks that learn from you are coming.</Text>;
}

export function Empty({ title, body, action, onAction, kind = "no-results" }: { title: string; body: string; action?: string; onAction?: () => void; kind?: EmptyKind }) {
  return <EmptyCopy kind={kind} title={title} body={body} action={action} onAction={onAction} />;
}

/** Friends' picks when you follow nobody yet: a way forward, never an error. */
export function FollowCrew({ onAction }: { onAction?: () => void }) {
  return (
    <Empty
      kind="quiet-feed"
      title="Follow your crew"
      body="Friends' picks fill up once you follow people. Add your crew and see where they've been."
      action={onAction ? "Find your crew" : undefined}
      onAction={onAction}
    />
  );
}

/**
 * What a feed's row says when the feed has nothing (or is not switched on yet): one short line under
 * the section title, so the section never just vanishes.
 */
export function RowEmpty({ text, testID }: { text: string; testID?: string }) {
  return (
    <View testID={testID} style={{ marginBottom: space[1], paddingHorizontal: space.gutter }}>
      <Text variant="body" color="text-2">{text}</Text>
    </View>
  );
}

export function Gap({ h = space[3] }: { h?: number }): ReactNode {
  return <View style={{ height: h }} />;
}
