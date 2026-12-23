import { useMemo, useRef, useState, type ReactNode } from "react";
import { View } from "react-native";
import { GestureDetector, useLongPressGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Icon, Text, type IconName } from "./base";
import { useHaptics } from "./haptics";
import { useReducedMotion } from "./motion";
import { spring } from "./move";
import { Pressable, RowActionsProvider, TouchTakenProvider, useTouchTaken } from "./press";
import { GroupedList, Sheet } from "./structure";
import { tokens } from "./tokens";
import { useTheme } from "./theme";
import { SCROLLS_PAGE } from "./webTouch";

export type PressMenuItem = { key: string; label: string; icon: IconName; danger?: boolean; onPress: () => void };
export type PressMenuProps = {
  /** The name of the thing held: the menu's title. */
  title: string;
  items: readonly PressMenuItem[];
  /** One card or row. Its own tap still works. */
  children: ReactNode;
  reduceMotion?: boolean;
};

/** Held this long, the menu opens. */
export const HOLD_MS = 400;
const LIFT = 1.03;

/**
 * Hold a card for its menu: it lifts, a haptic answers, and the menu comes up as a sheet. A screen reader gets "More
 * actions" on the card. Give the same actions a visible way in too: a long press cannot be seen.
 */
export function PressMenu({ title, items, children, reduceMotion }: PressMenuProps) {
  const c = useTheme().colors;
  const play = useHaptics();
  const reduced = useReducedMotion(reduceMotion);
  const [open, setOpen] = useState(false);
  const up = useSharedValue(0);
  const { taken, take, free } = useTouchTaken();
  const show = () => { play("medium"); setOpen(true); };
  const held = () => { take(); show(); };
  const hold = useLongPressGesture({
    ...SCROLLS_PAGE,
    enabled: items.length > 0,
    minDuration: HOLD_MS,
    onActivate: () => { "worklet"; up.set(spring(1, "snappy")); scheduleOnRN(held); },
    onFinalize: () => { "worklet"; up.set(spring(0, "smooth")); scheduleOnRN(free); },
  });
  const lift = useAnimatedStyle(() => ({ transform: [{ scale: reduced ? 1 : 1 + (LIFT - 1) * up.value }] }), [up, reduced]);
  const run = useRef(show);
  run.current = show;
  const forReader = useMemo(() => (items.length ? { actions: [{ name: "menu", label: "More actions" }], run: () => run.current() } : null), [items.length]);
  return (
    <>
      <GestureDetector gesture={hold} touchAction="pan-y">
        <Animated.View testID="press-menu" style={lift}>
          <TouchTakenProvider value={taken}><RowActionsProvider value={forReader}>{children}</RowActionsProvider></TouchTakenProvider>
        </Animated.View>
      </GestureDetector>
      {/* "light" is the sheet's own haptic; the menu has already said "medium". */}
      <Sheet open={open} title={title} onClose={() => setOpen(false)} grouped quiet>
        <View style={{ paddingTop: tokens.space[2] }}>
          <GroupedList inset={tokens.space[4]}>
            {items.map((it) => (
              <Pressable key={it.key} role="button" aria-label={it.label} feedback="row" haptic={it.danger ? "warning" : "none"} onPress={() => { setOpen(false); it.onPress(); }}
                style={{ flexDirection: "row", alignItems: "center", gap: tokens.space[3], minHeight: 48, paddingHorizontal: tokens.space[4] }}>
                <Icon name={it.icon} size={22} color={it.danger ? c["error-text"] : c["text-2"]} />
                <Text variant="body-lg" color={it.danger ? "error-text" : "text"}>{it.label}</Text>
              </Pressable>
            ))}
          </GroupedList>
        </View>
      </Sheet>
    </>
  );
}
