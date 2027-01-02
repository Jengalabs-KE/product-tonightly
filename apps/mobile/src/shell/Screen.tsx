import { GlassButton, LARGE_TITLE_COLLAPSE_AT, MOTION, Text, tokens, useReducedMotion, useTheme, type IconName } from "@tonightly/ui-native/v2";
import { useEffect, useState, type ReactElement, type ReactNode } from "react";
import {
  KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, useWindowDimensions,
  type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle,
} from "react-native";
import Animated, { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TillyHeaderButton, type TillyContext } from "@/src/features/ask/anywhere";
import { useLost } from "@/src/features/me/data/choices";
import { Lost } from "@/src/features/me/Lost";
import { fadeTo } from "@/src/ui/motion";
import { SteadyScroll, useSteady } from "@/src/ui/Steady";
import { useOnTab, useTabBarInset } from "./frame";

const space = tokens.space;
/** Height of the bar that holds the inline title and the right-hand buttons. */
const BAR = space[12] + space[1];
/** Phones this wide and wider get the wider gutter. */
const WIDE = 430;

export type ScreenHeaderAction = { icon: IconName; label: string; onPress: () => void };
export type ScreenHeader = {
  /** Large title (34/41, 700) that collapses to an inline title (17/22, 600) after 52 points of scroll. */
  title: string;
  /** Up to two 44-point glass icon buttons on the right; any more are left out. */
  right?: ScreenHeaderAction[];
};

/** What a list needs to be a page's scroller: spread it onto a FlashList, a FlatList or the kit's list. */
export type ScreenScroller = {
  contentContainerStyle: ViewStyle;
  /** The page's large title and `children`, above the first row. They scroll away with the rows. */
  ListHeaderComponent: ReactElement;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  scrollEventThrottle: number;
  keyboardShouldPersistTaps: "handled";
};

/** Side padding of a page: 16, or 20 on a phone 430 points wide or wider. */
export function gutterFor(width: number): number {
  return width >= WIDE ? space[5] : space.gutter;
}

/**
 * A page: kit v2 page colour, safe-area padding, a scrolling body, an optional large-title header and an optional
 * sticky bottom bar (the one filled button sits there). On a tab the body's bottom inset clears the floating tab bar.
 * A protecting choice that was not saved is said above the bottom bar, on whatever page is open, until it is read.
 * `tilly`: draws the Tilly button in a header row at the top right, inside the safe area (UI plan 2.4).
 * The row is part of the page's top bar and does not scroll; without the prop the page is unchanged.
 * Use `header` or `tilly`, not both: the two bars would overlap.
 * `list`: the page scrolls with this list instead of a scroll view, so a long page recycles its rows. Children sit above
 * the first row, and the header still shrinks: `<Screen header={h} list={(s) => <FlashList {...s} data={rows} renderItem={row} />}>`.
 */
export function Screen({ children, bottom, scroll = true, padded = true, style, testID, header, tilly, list }: {
  children?: ReactNode;
  bottom?: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  header?: ScreenHeader;
  tilly?: TillyContext;
  list?: (scroller: ScreenScroller) => ReactElement;
}) {
  const c = useTheme().colors;
  const insets = useSafeAreaInsets();
  const onTab = useOnTab();
  const tabInset = useTabBarInset();
  const gutter = gutterFor(useWindowDimensions().width);
  const [collapsed, setCollapsed] = useState(false);
  const lost = useLost();
  const Scroll = useSteady() ? SteadyScroll : ScrollView;
  const top = tilly ? 6 : insets.top + (header ? BAR : space[2]);
  const end = bottom || lost.length ? space[6] : onTab ? tabInset : insets.bottom + space[6];
  const body = [{ paddingHorizontal: padded ? gutter : 0, paddingTop: top, paddingBottom: end }, style];
  // A list lays out its own rows: the page's gap belongs to what sits above them.
  const { gap, ...around } = StyleSheet.flatten(body) ?? {};
  const onScroll = header && (scroll || list)
    ? (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const next = e.nativeEvent.contentOffset.y > LARGE_TITLE_COLLAPSE_AT;
      setCollapsed((was) => (was === next ? was : next));
    }
    : undefined;
  const content = (
    <>
      {header ? (
        <View style={{ paddingHorizontal: padded ? 0 : gutter, paddingBottom: space[2] }}>
          <Text variant="large-title" heading>{header.title}</Text>
        </View>
      ) : null}
      {children}
    </>
  );
  // iOS does not resize for the keyboard: lift the page so the sticky action stays above it. On Android the root layout
  // makes the room for every page (useKeyboardRoom).
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: c.bg }} testID={testID}>
      {tilly ? (
        <View testID="screen-header" style={{ alignItems: "flex-end", paddingTop: insets.top + 6, paddingLeft: Math.max(padded ? gutter : 16, insets.left), paddingRight: Math.max(padded ? gutter : 16, insets.right) }}>
          <TillyHeaderButton context={tilly} />
        </View>
      ) : null}
      {list ? list({ contentContainerStyle: around, ListHeaderComponent: <View style={{ gap }}>{content}</View>, onScroll, scrollEventThrottle: 16, keyboardShouldPersistTaps: "handled" }) : scroll ? (
        <Scroll contentContainerStyle={body} keyboardShouldPersistTaps="handled" onScroll={onScroll} scrollEventThrottle={16}>{content}</Scroll>
      ) : (
        <View style={[{ flex: 1 }, body]}>{content}</View>
      )}
      {header ? <HeaderBar header={header} collapsed={collapsed} topInset={insets.top} gutter={gutter} /> : null}
      {bottom || lost.length ? (
        <View style={{ gap: space[3], paddingHorizontal: gutter, paddingTop: space[3], paddingBottom: (onTab ? tabInset : insets.bottom) + space[3], backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.line }}>
          {lost.length ? <Lost lines={lost} /> : null}
          {bottom}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

/** The bar over the page: clear at rest; glass, a hairline and the inline title once the large title has scrolled away. */
function HeaderBar({ header, collapsed, topInset, gutter }: { header: ScreenHeader; collapsed: boolean; topInset: number; gutter: number }) {
  const c = useTheme().colors;
  const reduced = useReducedMotion();
  const seen = useSharedValue(collapsed ? 1 : 0);
  useEffect(() => {
    seen.set(fadeTo(collapsed ? 1 : 0, reduced ? MOTION.reduced : MOTION.state));
  }, [collapsed, reduced, seen]);
  const fade = useAnimatedStyle(() => ({ opacity: seen.get() }), [seen]);
  const right = (header.right ?? []).slice(0, 2);
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0, paddingTop: topInset }} testID="screen-header">
      <Animated.View pointerEvents="none" aria-hidden style={[{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c["bar-glass"], borderBottomWidth: 1, borderBottomColor: c.line }, fade]} />
      <View pointerEvents="box-none" style={{ height: BAR, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: space[2], paddingHorizontal: gutter }}>
        <Animated.View pointerEvents="none" aria-hidden={!collapsed} style={[{ position: "absolute", left: space[16], right: space[16] }, fade]}>
          <Text variant="headline" lines={1} style={{ textAlign: "center" }}>{header.title}</Text>
        </Animated.View>
        {right.map((a) => <GlassButton key={a.label} icon={a.icon} label={a.label} onPress={a.onPress} size={space["cell-min"]} />)}
      </View>
    </View>
  );
}
