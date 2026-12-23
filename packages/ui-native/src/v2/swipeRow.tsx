import { useMemo, useRef, useState, type ReactNode } from "react";
import { View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Icon, Text, type IconName } from "./base";
import { useHaptics } from "./haptics";
import { useReducedMotion } from "./motion";
import { rubber, spring } from "./move";
import { Pressable, RowActionsProvider, TouchTakenProvider, useTouchTaken } from "./press";
import { rowOnRelease } from "./settle";
import { useTheme } from "./theme";
import { SCROLLS_PAGE } from "./webTouch";

export type SwipeAction = {
  key: string;
  label: string;
  icon: IconName;
  /** "danger" removes something: red, and a warning haptic when it runs. */
  tone?: "plain" | "primary" | "danger";
  onPress: () => void;
};

export type SwipeRowProps = {
  /** At most three. The first is the one a full swipe runs, and it sits at the edge. */
  actions: readonly SwipeAction[];
  children: ReactNode;
  /** The row's own fill, so the buttons stay hidden under it. Default: the card colour. */
  background?: string;
  /** Off: a full swipe only opens the buttons (for something that cannot be undone). */
  fullSwipe?: boolean;
  reduceMotion?: boolean;
};

const BUTTON = 76;

/**
 * A list row that slides left to show its actions. Swipe on past the line and the first one runs; a haptic says it is
 * armed. A screen reader gets the same actions on the row itself. Never the only way to do a thing: people cannot see it.
 */
export function SwipeRow({ actions, children, background, fullSwipe = true, reduceMotion }: SwipeRowProps) {
  const c = useTheme().colors;
  const play = useHaptics();
  const reduced = useReducedMotion(reduceMotion);
  const [width, setWidth] = useState(0);
  const [open, setOpen] = useState(false);
  const live = useRef(actions);
  live.current = actions;
  const wide = BUTTON * actions.length;
  // Without a measured width a full swipe cannot be judged, so it stays off.
  const full = fullSwipe && width ? Math.max(width * 0.6, wide + 40) : Infinity;

  const { taken, take, free } = useTouchTaken();
  const x = useSharedValue(0);
  const start = useSharedValue(0);
  const armed = useSharedValue(false);
  const ended = useSharedValue(false);
  /** A full swipe has run its action and the row is not yet back: it cannot run again from here. */
  const ran = useSharedValue(false);

  const run = (key: string) => {
    const a = live.current.find((it) => it.key === key);
    if (!a) return;
    if (a.tone === "danger") play("warning");
    a.onPress();
  };
  const settle = (to: number) => { x.set(reduced ? to : spring(to, "smooth")); setOpen(to !== 0); };
  const tap = (key: string) => { settle(0); run(key); };
  const first = () => { const a = live.current[0]; if (a) run(a.key); };
  const arm = () => play("medium");

  /** `line`: the full-swipe line, or Infinity for a release that must not run anything. */
  const release = (velocity: number, line: number) => {
    "worklet";
    const go = rowOnRelease(-x.value, -velocity, wide, ran.value ? Infinity : line);
    armed.set(false);
    const to = go === 1 ? -wide : 0;
    x.set(reduced ? to : spring(to, "smooth", velocity));
    scheduleOnRN(setOpen, go === 1);
    if (go === 2) { ran.set(true); scheduleOnRN(first); }
  };
  const pan = usePanGesture({
    ...SCROLLS_PAGE,
    enabled: actions.length > 0,
    activeOffsetX: [-10, 10],
    failOffsetY: [-10, 10],
    onBegin: () => { "worklet"; cancelAnimation(x); start.set(x.value); ended.set(false); if (x.value > -1) ran.set(false); },
    onActivate: () => { "worklet"; scheduleOnRN(take); },
    onUpdate: (e) => {
      "worklet";
      const to = start.value + e.translationX;
      x.set(to > 0 ? rubber(to, 24) : to);
      const now = -x.value >= full && !ran.value;
      if (now !== armed.value) { armed.set(now); if (now) scheduleOnRN(arm); }
    },
    onDeactivate: (e) => { "worklet"; ended.set(true); if (e.canceled) release(0, Infinity); else release(e.velocityX, full); },
    onFinalize: () => { "worklet"; if (!ended.value) release(0, Infinity); scheduleOnRN(free); },
  });
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }), [x]);
  const forReader = useMemo(() => ({ actions: actions.map((a) => ({ name: a.key, label: a.label })), run }), [actions]); // eslint-disable-line react-hooks/exhaustive-deps

  const look = (tone: SwipeAction["tone"]) => tone === "danger" ? { bg: c["error-soft"], fg: c["error-text"] } : tone === "primary" ? { bg: c["primary-soft"], fg: c["primary-text"] } : { bg: c.fill, fg: c.text };
  const edge = actions[0] ? look(actions[0].tone).bg : "transparent";
  return (
    <View style={{ overflow: "hidden", backgroundColor: background ?? c.card }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View aria-hidden={open ? undefined : true} pointerEvents={open ? "auto" : "none"}
        style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, flexDirection: "row-reverse", backgroundColor: edge }}>
        {actions.map((a) => {
          const l = look(a.tone);
          return (
            <View key={a.key} style={{ backgroundColor: background ?? c.card }}>
              <Pressable role="button" aria-label={a.label} onPress={() => tap(a.key)}
                style={{ width: BUTTON, flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", gap: 4, backgroundColor: l.bg }}>
                <Icon name={a.icon} size={20} color={l.fg} />
                <Text variant="caption" color="inherit" weight={600} lines={1} style={{ color: l.fg }}>{a.label}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
      <GestureDetector gesture={pan} touchAction="pan-y">
        <Animated.View testID="swipe-row" style={[{ backgroundColor: background ?? c.card }, slide]}>
          <TouchTakenProvider value={taken}><RowActionsProvider value={forReader}>{children}</RowActionsProvider></TouchTakenProvider>
          {/* Open: a tap on the row shuts it, and does not open the page. */}
          {open ? <Pressable feedback="none" aria-hidden onPress={() => settle(0)} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} /> : null}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
