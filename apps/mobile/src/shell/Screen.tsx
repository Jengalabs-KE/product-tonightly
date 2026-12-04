import { GlassButton, LARGE_TITLE_COLLAPSE_AT, Text, tokens, useReducedMotion, useTheme, type IconName } from "@tonightly/ui-native/v2";
import { useEffect, useState, type ReactNode } from "react";
import {
  Animated, KeyboardAvoidingView, Platform, ScrollView, View, useWindowDimensions,
  type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
<<<<<<< HEAD
import { TillyHeaderButton, type TillyContext } from "@/src/features/ask/anywhere";

/**
 * A page: theme background, safe-area padding, scrolling body and an optional sticky bottom bar
 * (primary actions sit there at 52px, DESIGN-NOTES principle 8).
 * `tilly`: draws the Tilly button in a header row at the top right, inside the safe area (UI plan 2.4).
 * The row is part of the page's top bar and does not scroll; without the prop the page is unchanged.
 */
export function Screen({ children, bottom, scroll = true, padded = true, style, testID, tilly }: {
=======
import { MOTION, useOnTab, useTabBarInset } from "./frame";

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

/** Side padding of a page: 16, or 20 on a phone 430 points wide or wider. */
export function gutterFor(width: number): number {
  return width >= WIDE ? space[5] : space.gutter;
}

/**
 * A page: kit v2 page colour, safe-area padding, a scrolling body, an optional large-title header and an optional
 * sticky bottom bar (the one filled button sits there). On a tab the body's bottom inset clears the floating tab bar.
 */
export function Screen({ children, bottom, scroll = true, padded = true, style, testID, header }: {
>>>>>>> origin/main
  children: ReactNode;
  bottom?: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
<<<<<<< HEAD
  tilly?: TillyContext;
}) {
  const c = useTheme().colors;
  const insets = useSafeAreaInsets();
  const body = [{ paddingHorizontal: padded ? 20 : 0, paddingTop: tilly ? 6 : insets.top + 6, paddingBottom: bottom ? 24 : insets.bottom + 24 }, style];
=======
  header?: ScreenHeader;
}) {
  const c = useTheme().colors;
  const insets = useSafeAreaInsets();
  const onTab = useOnTab();
  const tabInset = useTabBarInset();
  const gutter = gutterFor(useWindowDimensions().width);
  const [collapsed, setCollapsed] = useState(false);
  const top = insets.top + (header ? BAR : space[2]);
  const end = bottom ? space[6] : onTab ? tabInset : insets.bottom + space[6];
  const body = [{ paddingHorizontal: padded ? gutter : 0, paddingTop: top, paddingBottom: end }, style];
  const onScroll = header && scroll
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
>>>>>>> origin/main
  // iOS does not resize for the keyboard: lift the page so the sticky action stays above it.
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: c.bg }} testID={testID}>
      {tilly ? (
        <View testID="screen-header" style={{ alignItems: "flex-end", paddingTop: insets.top + 6, paddingLeft: Math.max(padded ? 20 : 16, insets.left), paddingRight: Math.max(padded ? 20 : 16, insets.right) }}>
          <TillyHeaderButton context={tilly} />
        </View>
      ) : null}
      {scroll ? (
        <ScrollView contentContainerStyle={body} keyboardShouldPersistTaps="handled" onScroll={onScroll} scrollEventThrottle={16}>{content}</ScrollView>
      ) : (
        <View style={[{ flex: 1 }, body]}>{content}</View>
      )}
      {header ? <HeaderBar header={header} collapsed={collapsed} topInset={insets.top} gutter={gutter} /> : null}
      {bottom ? (
        <View style={{ paddingHorizontal: gutter, paddingTop: space[3], paddingBottom: (onTab ? tabInset : insets.bottom) + space[3], backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.line }}>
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
  const [fade] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(fade, {
      toValue: collapsed ? 1 : 0,
      duration: reduced ? MOTION.reducedFade : MOTION.state,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [collapsed, fade, reduced]);
  const right = (header.right ?? []).slice(0, 2);
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0, paddingTop: topInset }} testID="screen-header">
      <Animated.View pointerEvents="none" aria-hidden style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: fade, backgroundColor: c.glass, borderBottomWidth: 1, borderBottomColor: c.line }} />
      <View pointerEvents="box-none" style={{ height: BAR, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: space[2], paddingHorizontal: gutter }}>
        <Animated.View pointerEvents="none" aria-hidden={!collapsed} style={{ position: "absolute", left: space[16], right: space[16], opacity: fade }}>
          <Text variant="headline" lines={1} style={{ textAlign: "center" }}>{header.title}</Text>
        </Animated.View>
        {right.map((a) => <GlassButton key={a.label} icon={a.icon} label={a.label} onPress={a.onPress} size={space["cell-min"]} />)}
      </View>
    </View>
  );
}
