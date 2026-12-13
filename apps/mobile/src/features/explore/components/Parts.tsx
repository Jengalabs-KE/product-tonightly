import { useCallback, type ReactElement, type ReactNode } from "react";
import { FlatList, Platform, View, type ListRenderItemInfo } from "react-native";
import { isNetworkError, messageFor } from "@/src/shell/api";
import { Button, EmptyCopy, LoadingState, Notice, SectionHeader, Text, space, type EmptyKind } from "@/src/ui";
import { TabError, type TabKey } from "../../states";
import type { HubItem } from "../hub/cards";
import type { Mode } from "../hub/feeds";
import { brandWords } from "../hub/words";
import { ItemTile, TILE_WIDTH, type CardProps } from "./ItemCard";

/** Section title with an optional "See all" (the kit's section header; spacing comes from the tokens). */
export function SectionHead({ title, action, onAction, sub }: { title: string; action?: string; onAction?: () => void; sub?: string; /** Accepted from older callers; the kit's header draws no icon. */ icon?: string }) {
  return <SectionHeader title={title} subtitle={sub} seeAllLabel={action} onSeeAll={action ? onAction : undefined} />;
}

const GAP = space[3];

/**
 * A horizontal row of cards. FlatList with a fixed item width, a small render window and clipped
 * views on Android, so it stays smooth on a low-end phone.
 */
export function Carousel({ items, render, width = TILE_WIDTH, label, testID }: {
  items: HubItem[];
  render: (item: HubItem, index: number) => ReactElement;
  width?: number;
  label: string;
  testID?: string;
}) {
  const renderItem = useCallback(({ item, index }: ListRenderItemInfo<HubItem>) => <View style={{ width }}>{render(item, index)}</View>, [render, width]);
  return (
    <FlatList
      horizontal
      testID={testID}
      aria-label={label}
      data={items}
      keyExtractor={(i) => i.key}
      renderItem={renderItem}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: space.gutter, gap: GAP }}
      initialNumToRender={3}
      maxToRenderPerBatch={3}
      windowSize={3}
      removeClippedSubviews={Platform.OS === "android"}
      getItemLayout={(_, index) => ({ length: width + GAP, offset: space.gutter + (width + GAP) * index, index })}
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

/** A loading row that keeps its height, so the page doesn't jump. */
export function Loading({ label = "Loading", height = 120 }: { label?: string; height?: number }) {
  return (
    <View style={{ minHeight: height, justifyContent: "center" }}>
      <LoadingState label={label} />
    </View>
  );
}

/**
 * A failed load: offline gets the tabs' shared offline words (features/states; never the kit's
 * "your vote is saved", which is not true here), anything else says what happened, one action.
 */
export function LoadError({ error, onRetry, tab = "explore" }: { error: unknown; onRetry: () => void; tab?: TabKey }) {
  if (isNetworkError(error)) return <TabError tab={tab} offline onRetry={onRetry} />;
  return (
    <View style={{ gap: space[3], paddingHorizontal: space.gutter }}>
      <Notice tone="error" icon="warning-circle">{brandWords(messageFor(error))}</Notice>
      <Button kind="tinted" size="sm" onPress={onRetry}>Try again</Button>
    </View>
  );
}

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
