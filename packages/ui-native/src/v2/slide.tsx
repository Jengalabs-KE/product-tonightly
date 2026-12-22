import { useEffect, useRef, useState } from "react";
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { useReducedMotion } from "./motion";
import { fade, spring } from "./move";

/*
 * Thumbs that slide: the segment thumb and the switch knob, on the `snappy` spring. Under Reduce Motion the thumb fades
 * in where it belongs, and nothing slides.
 */

/** A position that springs to `to`, with a fade in its place under Reduce Motion. */
function useSlide(to: number, reduced: boolean) {
  const x = useSharedValue(to);
  const shown = useSharedValue(1);
  const last = useRef(to);
  useEffect(() => {
    if (last.current === to) return;
    last.current = to;
    if (reduced) { x.set(to); shown.set(0); shown.set(fade(1)); } else x.set(spring(to, "snappy"));
  }, [to, reduced, x, shown]);
  return { x, shown };
}

/**
 * The width of a segment track. Until it is known (0) the chosen segment draws its own thumb, so the first frame is right.
 * Put `onLayout` on the track.
 */
export function useTrack() {
  const [width, setWidth] = useState(0);
  return { width, onLayout: (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width) };
}

/** The thumb of a segmented control: `count` equal segments inside a track `width` wide with `pad` around them. */
export function SegmentThumb({ index, count, width, pad, style, reduceMotion }: { index: number; count: number; width: number; pad: number; style?: StyleProp<ViewStyle>; reduceMotion?: boolean }) {
  const reduced = useReducedMotion(reduceMotion);
  const seg = (width - pad * 2) / Math.max(1, count);
  // Moves in whole segments, so a new track width (rotation) needs no slide.
  const { x, shown } = useSlide(index, reduced);
  const move = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateX: x.value * seg }] }), [shown, x, seg]);
  return <Animated.View aria-hidden testID="segment-thumb" pointerEvents="none" style={[{ position: "absolute", left: pad, top: pad, bottom: pad, width: seg }, style, move]} />;
}

export type SwitchTrackProps = { on: boolean; onColor: string; offColor: string; edge: string; knob: ViewStyle; disabled?: boolean; reduceMotion?: boolean };

/** The 51 by 31 switch: the knob slides 20 points and the track changes colour with it. Off keeps its 3:1 edge. */
export function SwitchTrack({ on, onColor, offColor, edge, knob, disabled, reduceMotion }: SwitchTrackProps) {
  const reduced = useReducedMotion(reduceMotion);
  const { x, shown } = useSlide(on ? 1 : 0, reduced);
  const track = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(x.value, [0, 1], [offColor, onColor]),
    borderColor: interpolateColor(x.value, [0, 1], [edge, onColor]),
  }), [x, offColor, onColor, edge]);
  const move = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateX: x.value * 20 }] }), [shown, x]);
  return (
    <Animated.View aria-hidden style={[{ width: 51, height: 31, borderRadius: 16, borderWidth: 1 }, disabled ? { opacity: 0.4 } : null, track]}>
      <View style={{ position: "absolute", left: 1, top: 1 }}>
        <Animated.View style={[{ width: 27, height: 27, borderRadius: 14 }, knob, move]} />
      </View>
    </Animated.View>
  );
}
