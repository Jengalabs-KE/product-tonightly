import { createContext, useContext, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, type ComponentRef, type ReactNode, type Ref, type RefObject } from "react";
import {
  Pressable as RNPressable, StyleSheet, type AccessibilityActionEvent, type AccessibilityActionInfo, type GestureResponderEvent,
  type PressableProps as RNPressableProps, type StyleProp, type ViewStyle,
} from "react-native";
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { useHaptics, type HapticKind } from "./haptics";
import { MOTION, useReducedMotion } from "./motion";
import { fade, spring } from "./move";
import { useTheme } from "./theme";

const AnimatedPressable = Animated.createAnimatedComponent(RNPressable);

/** Extra actions a wrapper gives the thing inside it, so a screen reader reaches what a swipe or a long press does. */
export type RowActions = { actions: AccessibilityActionInfo[]; run: (name: string) => void };
const RowActionsCtx = createContext<RowActions | null>(null);
export const RowActionsProvider = RowActionsCtx.Provider;
export const useRowActions = () => useContext(RowActionsCtx);

/**
 * True while a drag or a hold owns the touch, and for a moment after. The phone takes the touch away from what is under
 * the finger; a browser still sends the click when the finger lifts, so a swipe would also open the row.
 */
const TakenCtx = createContext<RefObject<boolean> | null>(null);
export const TouchTakenProvider = TakenCtx.Provider;
const LET_GO_MS = 80;
export function useTouchTaken() {
  const taken = useRef(false);
  return useMemo(() => ({ taken, take: () => { taken.current = true; }, free: () => { setTimeout(() => { taken.current = false; }, LET_GO_MS); } }), []);
}

/** One box that takes a press, for a page that asks to know them all. `id`: the same name is the same thing, also when it is drawn anew. */
export type PressTarget = { node: () => unknown; id: string | undefined; off: boolean; /** How far around itself it takes a press. */ slop: RNPressableProps["hitSlop"] };
/** Told of every box that takes a press inside it, and each time one is drawn. Without `add`: only of what was pressed. */
export type PressTargets = { add?: (t: PressTarget) => () => void; drawn?: () => void; /** A finger came down on this box, or (`went`) its press was taken. */ pressed?: (node: unknown, went: boolean) => void };
const TargetsCtx = createContext<PressTargets | null>(null);
/** Nothing here costs anything on a page without it. */
export const PressTargetsProvider = TargetsCtx.Provider;
/** For anything that takes a press and is not the kit's `Pressable`: put the ref on it. */
export function usePressTarget<T>(id: string | undefined, off: boolean, slop?: RNPressableProps["hitSlop"], outer?: Ref<T>): Ref<T> | undefined {
  const given = useContext(TargetsCtx);
  const all = given?.add ? given : null;
  const node = useRef<T | null>(null);
  const t = useRef<PressTarget>({ node: () => node.current, id, off, slop });
  // Who gave a ref of their own still gets the box.
  useImperativeHandle(all ? outer : undefined, () => node.current as T, []);
  useLayoutEffect(() => all?.add?.(t.current), [all]);
  useLayoutEffect(() => {
    Object.assign(t.current, { id, off, slop });
    all?.drawn?.();
  });
  return all ? node : outer;
}

export type PressableProps = Omit<RNPressableProps, "style" | "children"> & {
  children?: ReactNode;
  /** A plain style. The press look comes from the kit, so there is no `pressed` function. */
  style?: StyleProp<ViewStyle>;
  /**
   * What a press looks like. "scale" (default): 0.97 on the `snappy` spring and a slight dim.
   * "dim": the dim without the scale, for full-width rows, segments and text links, where a shrinking box looks wrong.
   * "row": a row of a grouped list keeps its size and gets a highlight. "none": for a scrim.
   */
  feedback?: "scale" | "dim" | "row" | "none";
  /** The row highlight. Default: the theme's fill. */
  highlight?: string;
  /** Haptic on press, from the table in design/MOTION.md. Default: none (a tap that only navigates stays quiet). */
  haptic?: HapticKind | "none";
  /** Forces Reduce Motion (the first kit's theme, stories, tests). */
  reduceMotion?: boolean;
  ref?: Ref<ComponentRef<typeof RNPressable>>;
};

/**
 * The one tappable box of the phone app. Use it for everything a person can tap.
 * The press runs off the JavaScript thread. Reduce Motion keeps the dim and drops the scale. Disabled: no feedback.
 */
export function Pressable({ children, style, feedback = "scale", highlight, haptic = "none", reduceMotion, disabled, onPress, onPressIn, onPressOut, accessibilityActions, onAccessibilityAction, ref, ...rest }: PressableProps) {
  const box = usePressTarget(rest.testID ?? rest["aria-label"] ?? undefined, !!disabled, rest.hitSlop, ref);
  const page = useContext(TargetsCtx);
  const c = useTheme().colors;
  const play = useHaptics();
  const reduced = useReducedMotion(reduceMotion);
  // Read here, not at the top of the file: motion.ts and this file import each other through the play parts.
  const { pressScale, pressOpacity } = MOTION;
  const extra = useRowActions();
  const taken = useContext(TakenCtx);
  const p = useSharedValue(0);
  const live = !disabled && feedback !== "none";
  const row = feedback === "row";
  const keeps = reduced || feedback === "dim";
  // The caller's own opacity, transform and fill stay; the press works on top of them.
  const flat = StyleSheet.flatten(style) as ViewStyle | undefined;
  const base = typeof flat?.opacity === "number" ? flat.opacity : 1;
  const own = Array.isArray(flat?.transform) ? (flat.transform as Array<Record<string, number | string>>) : null;
  const ownKey = own ? JSON.stringify(own) : "";
  const from = typeof flat?.backgroundColor === "string" ? flat.backgroundColor : "transparent";
  const to = highlight ?? c.fill;
  const animated = useAnimatedStyle(() => {
    if (row) return { backgroundColor: interpolateColor(p.value, [0, 1], [from, to]) };
    return {
      opacity: base * (1 - (1 - pressOpacity) * p.value),
      transform: [...(own ?? []), { scale: keeps ? 1 : 1 - (1 - pressScale) * p.value }] as never,
    };
  }, [p, row, from, to, base, ownKey, keeps, pressScale, pressOpacity]);

  // Turned off mid-press (a button that disables itself): no press-out comes, so let go here.
  useEffect(() => { if (!live) p.set(0); }, [live, p]);
  const go = (v: number) => { p.set(reduced || row ? fade(v, v ? MOTION.press : MOTION.state) : spring(v, "snappy")); };
  const actions = extra ? [...(accessibilityActions ?? []), ...extra.actions] : accessibilityActions;
  return (
    <AnimatedPressable
      {...rest}
      ref={box as never}
      disabled={disabled}
      onPressIn={(e: GestureResponderEvent) => { page?.pressed?.(e.currentTarget, false); if (live) go(1); onPressIn?.(e); }}
      onPressOut={(e: GestureResponderEvent) => { if (live) go(0); onPressOut?.(e); }}
      onPress={onPress || haptic !== "none" ? (e: GestureResponderEvent) => {
        if (taken?.current) return;
        page?.pressed?.(e.currentTarget, true);
        if (haptic !== "none") play(haptic);
        onPress?.(e);
      } : undefined}
      {...(actions ? {
        accessibilityActions: actions,
        onAccessibilityAction: (e: AccessibilityActionEvent) => {
          if (extra?.actions.some((a) => a.name === e.nativeEvent.actionName)) extra.run(e.nativeEvent.actionName);
          else onAccessibilityAction?.(e);
        },
      } : null)}
      style={live ? [style, animated] : style}
    >
      {children}
    </AnimatedPressable>
  );
}
