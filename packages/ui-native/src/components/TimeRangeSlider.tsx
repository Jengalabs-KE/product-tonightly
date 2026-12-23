import { useEffect, useRef, useState } from "react";
import { View, type LayoutChangeEvent } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useTheme } from "../theme";
import { shadow } from "../lib/util";
import { formatClock } from "../lib/format";
import { useHaptics } from "../v2/haptics";
import { useReducedMotion } from "../v2/motion";
import { spring } from "../v2/move";
import { SCROLLS_PAGE } from "../v2/webTouch";
import { Text } from "./Text";

export type TimeRangeSliderProps = {
  /** Minutes after midnight; past 1440 runs into the next day. */
  min: number;
  max: number;
  step?: number;
  value: [number, number];
  onChange?: (v: [number, number]) => void;
  /** Crew availability per slot, 0..1, drawn in Flare above the track. */
  histogram?: number[];
  label?: string;
  format?: (minutes: number) => string;
};

const THUMB = 22;
const HIT = 44;

/** Clamp a handle so the two never cross and stay a step apart. Exported for tests. */
export function clampRange(which: 0 | 1, v: number, [a, b]: [number, number], min: number, max: number, step: number): [number, number] {
  const snapped = Math.round((v - min) / step) * step + min;
  const x = Math.min(max, Math.max(min, snapped));
  return which === 0 ? [Math.min(x, b - step), b] : [a, Math.max(x, a + step)];
}

type HandleProps = {
  /** Where this handle is, and the other one, in points along the track. */
  at: SharedValue<number>;
  other: SharedValue<number>;
  held: SharedValue<boolean>;
  first: boolean;
  track: number;
  /** One step, in points. */
  gap: number;
  reduced: boolean;
  /** The finger is on a new step. */
  onStep: (step: number) => void;
  value: { min: number; max: number; now: number; text: string };
  onNudge: (by: 1 | -1) => void;
};

/** One handle. It follows the finger exactly; the time changes step by step, and letting go settles it on its step. */
function Handle({ at, other, held, first, track, gap, reduced, onStep, value, onNudge }: HandleProps) {
  const theme = useTheme();
  const c = theme.colors;
  const start = useSharedValue(0);
  const step = useSharedValue(-1);
  const pan = usePanGesture({
    ...SCROLLS_PAGE,
    activeOffsetX: [-3, 3],
    failOffsetY: [-14, 14],
    // The whole track is short: the finger may leave the handle and keep it.
    shouldCancelWhenOutside: false,
    onBegin: () => { "worklet"; cancelAnimation(at); start.set(at.value); step.set(Math.round(at.value / gap)); held.set(true); },
    onUpdate: (e) => {
      "worklet";
      const low = first ? 0 : other.value + gap;
      const high = first ? other.value - gap : track;
      at.set(Math.min(high, Math.max(low, start.value + e.translationX)));
      const now = Math.round(at.value / gap);
      if (now !== step.value) { step.set(now); scheduleOnRN(onStep, now); }
    },
    onFinalize: () => {
      "worklet";
      held.set(false);
      const to = Math.min(track, step.value * gap);
      at.set(reduced ? to : spring(to, "snappy"));
    },
  });
  const place = useAnimatedStyle(() => ({ transform: [{ translateX: at.value }] }), [at]);
  return (
    <GestureDetector gesture={pan} touchAction="pan-y">
      <Animated.View
        accessible
        role="slider"
        aria-label={first ? "Earliest start" : "Latest start"}
        accessibilityValue={value}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => onNudge(e.nativeEvent.actionName === "increment" ? 1 : -1)}
        style={[{ position: "absolute", left: THUMB / 2 - HIT / 2, top: 0, width: HIT, height: HIT, alignItems: "center", justifyContent: "center" }, place]}
      >
        <View style={[{ width: THUMB, height: THUMB, borderRadius: THUMB / 2, backgroundColor: c.surface, borderWidth: 2.5, borderColor: c.primary }, shadow(theme, "md")]} />
      </Animated.View>
    </GestureDetector>
  );
}

/**
 * Two-handle time window over the crew's availability. Each handle has role "slider" (adjustable on iOS):
 * screen readers swipe up and down to move it by one step, and hear "7:30pm".
 */
export function TimeRangeSlider({ min, max, step = 15, value, onChange, histogram, label = "Time window", format = formatClock }: TimeRangeSliderProps) {
  const theme = useTheme();
  const c = theme.colors;
  const [width, setWidth] = useState(300);
  const play = useHaptics();
  const reduced = useReducedMotion(theme.reduceMotion || undefined);
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };
  const track = Math.max(1, width - THUMB);
  const gap = (track * step) / (max - min);
  const [a, b] = value;
  const toX = (v: number) => ((v - min) / (max - min)) * track;
  const left = useSharedValue(toX(a));
  const right = useSharedValue(toX(b));
  const held = useSharedValue(false);
  const drawn = useRef(track);
  // A new time from outside (a screen reader step, the server) slides there; a new width does not. A held handle is the finger's.
  useEffect(() => {
    const slide = drawn.current === track && !reduced;
    drawn.current = track;
    if (held.value) return;
    const go = (v: typeof left, to: number) => { if (Math.abs(v.value - to) > 0.5) v.set(slide ? spring(to, "snappy") : to); };
    go(left, toX(a));
    go(right, toX(b));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a, b, min, max, track, reduced]);
  const set = (i: 0 | 1, v: number) => {
    const next = clampRange(i, v, latest.current.value, min, max, step);
    if (next[i] === latest.current.value[i]) return;
    // The next step may come before the screen has drawn this one.
    latest.current.value = next;
    play("selection");
    latest.current.onChange?.(next);
  };
  // The bar between the handles is one full bar, moved and scaled: nothing changes size while the finger moves.
  const fill = useAnimatedStyle(() => ({
    transform: [{ translateX: (left.value + right.value) / 2 - track / 2 }, { scaleX: Math.max(0, right.value - left.value) / track }],
  }), [left, right, track]);
  const handle = (i: 0 | 1) => (
    <Handle key={i} first={i === 0} at={i ? right : left} other={i ? left : right} held={held} track={track} gap={gap} reduced={reduced}
      onStep={(n) => set(i, min + n * step)} onNudge={(by) => set(i, latest.current.value[i] + by * step)}
      value={{ min, max, now: value[i], text: format(value[i]) }} />
  );
  return (
    <View role="group" aria-label={label}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text variant="label" color="muted">{label}</Text>
        <View aria-live="polite"><Text variant="label">{format(a)} – {format(b)}</Text></View>
      </View>
      {histogram?.length ? (
        <View aria-hidden style={{ flexDirection: "row", alignItems: "flex-end", gap: 3, height: 48, paddingHorizontal: THUMB / 2, marginTop: 4 }}>
          {histogram.map((h, i) => {
            const t = min + ((i + 0.5) / histogram.length) * (max - min);
            return <View key={i} style={{ flex: 1, height: `${Math.max(6, h * 100)}%`, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: c.accent, opacity: t >= a && t <= b ? 1 : 0.35 }} />;
          })}
        </View>
      ) : null}
      <View style={{ height: HIT }} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
        <View style={{ position: "absolute", left: THUMB / 2, right: THUMB / 2, top: HIT / 2 - 3, height: 6, borderRadius: 3, backgroundColor: c["surface-2"] }}>
          <Animated.View style={[{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, backgroundColor: c.primary }, fill]} />
        </View>
        {handle(0)}
        {handle(1)}
      </View>
      <View aria-hidden style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text variant="caption" color="muted">{format(min)}</Text>
        <Text variant="caption" color="muted">{format(max)}</Text>
      </View>
    </View>
  );
}
