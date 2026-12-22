import { FlashList, type FlashListProps, type FlashListRef } from "@shopify/flash-list";
import { memo, useCallback, type ReactElement, type Ref } from "react";
import { View } from "react-native";
import { tokens } from "./tokens";

export type { FlashListRef as ListRef } from "@shopify/flash-list";

export type ListProps<T> = Omit<FlashListProps<T>, "renderItem" | "keyExtractor" | "ItemSeparatorComponent" | "data"> & {
  data: readonly T[];
  /**
   * Draws one row. Keep it stable (module level or `useCallback`): a row is drawn again only when its item, its place,
   * `extraData` or this function changes. Rows are reused, so a row must not keep state that belongs to one item.
   */
  renderItem: (item: T, index: number) => ReactElement | null;
  /** A steady id per item, so a new page or a reorder keeps the person's place. */
  keyOf: (item: T, index: number) => string;
  /** Space between rows, or between cards of a sideways row. */
  gap?: number;
  ref?: Ref<FlashListRef<T>>;
};

type RowProps = { item: unknown; index: number; extra: unknown; draw: (item: never, index: number) => ReactElement | null };
/** `extra` is only compared: a change in it draws the row again. */
const Row = memo(function Row({ item, index, draw }: RowProps) {
  return draw(item as never, index);
});

/**
 * The kit's recycling list, for every long list. Mixed rows: give `getItemType`, so a header is never reused as a card.
 * It scrolls by itself, so never put it inside a ScrollView.
 */
export function List<T>({ data, renderItem, keyOf, gap = 0, horizontal, extraData, ref, ...rest }: ListProps<T>) {
  const render = useCallback(({ item, index }: { item: T; index: number }) => <Row item={item} index={index} extra={extraData} draw={renderItem as RowProps["draw"]} />, [renderItem, extraData]);
  const Gap = useCallback(() => <View style={horizontal ? { width: gap } : { height: gap }} />, [gap, horizontal]);
  return (
    <FlashList
      ref={ref}
      data={data}
      renderItem={render}
      keyExtractor={keyOf}
      extraData={extraData}
      horizontal={horizontal}
      ItemSeparatorComponent={gap ? Gap : undefined}
      {...rest}
    />
  );
}

/** A sideways row of cards that runs edge to edge: the kit's 12 gap and page gutter, no scroll bar. */
export function CardRow<T>({ gap = 12, contentContainerStyle, ...rest }: Omit<ListProps<T>, "horizontal">) {
  return <List<T> horizontal gap={gap} showsHorizontalScrollIndicator={false} contentContainerStyle={[{ paddingHorizontal: tokens.space.gutter }, contentContainerStyle]} {...rest} />;
}
