import { Button, EmptyState, ErrorState, Icon, Notice, Text, useTheme, type IconName } from "@tonightly/ui-native";
import { useCallback, type ReactElement, type ReactNode } from "react";
import { ActivityIndicator, FlatList, Platform, Pressable, View, type ListRenderItemInfo } from "react-native";
import { brandWords } from "../hub/words";
import { isNetworkError, messageFor } from "@/src/shell/api";
import type { HubItem } from "../hub/cards";
import type { Mode } from "../hub/feeds";
import { ItemTile, type CardProps } from "./ItemCard";

/** Section title with an icon and an optional "See all". */
export function SectionHead({ title, icon, action, onAction, sub, testID }: { title: string; icon?: IconName; action?: string; onAction?: () => void; sub?: string; testID?: string }) {
  const c = useTheme().colors;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 26, marginBottom: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
        {icon ? <Icon name={icon} size={20} weight="fill" color={c["accent-text"] ?? c.accent} /> : null}
        <Text variant="title-3" heading>{title}</Text>
      </View>
      {action && onAction ? (
        <Pressable role="link" onPress={onAction} hitSlop={12} testID={testID} aria-label={`${action}: ${title}`}>
          <Text variant="label" color="primary">{action}</Text>
        </Pressable>
      ) : sub ? <Text variant="caption" color="muted">{sub}</Text> : null}
    </View>
  );
}

const TILE = 250;
const GAP = 12;

/**
 * A horizontal row of cards. FlatList with a fixed item width, a small render window and clipped
 * views on Android, so it stays smooth on a low-end phone.
 */
export function Carousel({ items, render, width = TILE, label, testID }: {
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
      contentContainerStyle={{ paddingHorizontal: 20, gap: GAP }}
      style={{ marginHorizontal: -20 }}
      initialNumToRender={3}
      maxToRenderPerBatch={3}
      windowSize={3}
      removeClippedSubviews={Platform.OS === "android"}
      getItemLayout={(_, index) => ({ length: width + GAP, offset: 20 + (width + GAP) * index, index })}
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
  const c = useTheme().colors;
  return (
    <View accessible role="progressbar" aria-label={label} style={{ height, alignItems: "center", justifyContent: "center" }}>
      <ActivityIndicator color={c.primary} />
    </View>
  );
}

/** A failed load: offline gets the offline words, anything else says what happened, one action. */
export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  if (isNetworkError(error)) return <ErrorState kind="network" actions={["Try again"]} onAction={onRetry} />;
  return (
    <View style={{ gap: 10 }}>
      <Notice tone="error" icon="warning-circle">{brandWords(messageFor(error))}</Notice>
      <Button variant="secondary" size="sm" onPress={onRetry}>Try again</Button>
    </View>
  );
}

/** Said under a list that came from the basic routes rather than B25's ranking. */
export function ModeNote({ mode }: { mode: Mode }) {
  if (mode !== "basic") return null;
  return <Text variant="caption" color="muted" style={{ marginTop: 8 }}>Sorted by distance and time for now. Picks that learn from you are coming.</Text>;
}

export function Empty({ title, body, action, onAction, kind = "no-results" }: { title: string; body: string; action?: string; onAction?: () => void; kind?: "no-results" | "quiet-feed" | "no-plans" }) {
  return <EmptyState kind={kind} title={title} body={body} action={action} onAction={onAction} />;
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
  return <Text variant="body" color="text-2" testID={testID} style={{ marginBottom: 4 }}>{text}</Text>;
}

export function Gap({ h = 12 }: { h?: number }): ReactNode {
  return <View style={{ height: h }} />;
}
