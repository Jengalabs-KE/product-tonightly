// jsdom lays nothing out, and FlashList cannot settle without sizes ("Maximum update depth"). In the app's tests it is
// a plain scroll view that keeps the list's contract: every row drawn in order, header, footer, empty, refresh and scroll.
// The real recycling is checked on a phone.
import { createElement, Fragment, useImperativeHandle, type ComponentType, type ReactElement, type ReactNode, type Ref } from "react";
import { ScrollView, View, type ScrollViewProps } from "react-native";

type Part = ReactElement | ComponentType | null | undefined;
type Props = Omit<ScrollViewProps, "children"> & {
  data?: readonly unknown[] | null;
  renderItem: (info: { item: unknown; index: number }) => ReactNode;
  keyExtractor?: (item: unknown, index: number) => string;
  ItemSeparatorComponent?: ComponentType;
  ListHeaderComponent?: Part;
  ListFooterComponent?: Part;
  ListEmptyComponent?: Part;
  onEndReached?: () => void;
  ref?: Ref<unknown>;
};

/** Every `scrollToIndex` a screen asked for, and every list drawn, for a test to read. */
export const scrolledTo: number[] = [];
export const drawn: Array<{ testID?: string; horizontal: boolean; count: number }> = [];
const part = (p: Part) => (typeof p === "function" ? createElement(p) : (p ?? null));

export function FlashList({ data, renderItem, keyExtractor, ItemSeparatorComponent: Gap, ListHeaderComponent, ListFooterComponent, ListEmptyComponent, onEndReached, horizontal, ref, onScroll, ...rest }: Props) {
  useImperativeHandle(ref, () => ({ scrollToIndex: ({ index }: { index: number }) => { scrolledTo.push(index); } }), []);
  const rows = data ?? [];
  drawn.push({ testID: rest.testID, horizontal: !!horizontal, count: rows.length });
  return (
    <ScrollView horizontal={horizontal} {...rest} onScroll={(e) => { onScroll?.(e); onEndReached?.(); }}>
      {part(ListHeaderComponent)}
      {rows.length === 0 ? part(ListEmptyComponent) : rows.map((item, index) => (
        <Fragment key={keyExtractor ? keyExtractor(item, index) : index}>
          {index && Gap ? <Gap /> : null}
          <View>{renderItem({ item, index })}</View>
        </Fragment>
      ))}
      {part(ListFooterComponent)}
    </ScrollView>
  );
}
