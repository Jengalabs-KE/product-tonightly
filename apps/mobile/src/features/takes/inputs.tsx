/**
 * The composer's two rating inputs, drawn with the UI kit's Icon and theme. Both are "adjustable"
 * for screen readers (swipe up or down to change), and every tap area is at least 44 px.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { View, type AccessibilityActionEvent } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Pressable, useHaptics, useReducedMotion } from "@/src/ui";
import { fadeTo, springTo } from "@/src/ui/motion";
import { Icon, radius, space, TAP, Text, useTheme } from "../me/kit";
import { halfStep, overallLabel, starAt, starTap } from "./model";

/** The star under the finger lifts on a spring; with Reduce Motion it only fades a little. */
function Lift({ up, children }: { up: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(reduced ? fadeTo(up ? 1 : 0, 150) : springTo(up ? 1 : 0, "snappy"));
  }, [up, reduced, p]);
  const look = useAnimatedStyle(() => (reduced ? { opacity: 1 - 0.35 * p.get() } : { transform: [{ scale: 1 + 0.18 * p.get() }] }), [reduced, p]);
  return <Animated.View pointerEvents="none" style={[{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center" }, look]}>{children}</Animated.View>;
}

/** Five big stars in half steps: the left half of a star gives n - 0.5, the right half n. A finger can slide across them. */
export function StarInput({ value, onChange, size = 44 }: { value: number | null; onChange: (v: number) => void; size?: number }) {
  const c = useTheme().colors;
  const play = useHaptics();
  const gap = space[2];
  /** The star the finger is on, to lift it. */
  const [under, setUnder] = useState<number | null>(null);
  // While sliding, and for a moment after, the lift of the finger is not also a tap (a browser sends both).
  const slid = useRef(false);
  const last = useRef(value);
  useEffect(() => {
    last.current = value;
  }, [value]);
  const pick = (v: number) => {
    if (v === last.current) return;
    last.current = v;
    play("selection");
    onChange(v);
  };
  const tap = (v: number) => {
    if (!slid.current) pick(v);
  };
  const slideTo = (x: number) => {
    slid.current = true;
    const v = starAt(x, size, gap);
    setUnder(Math.ceil(v));
    pick(v);
  };
  const letGo = () => {
    setUnder(null);
    setTimeout(() => { slid.current = false; }, 80);
  };
  // Sideways only: an up or down drag still scrolls the page.
  const pan = usePanGesture({
    activeOffsetX: [-6, 6],
    failOffsetY: [-10, 10],
    shouldCancelWhenOutside: false,
    onActivate: (e) => { "worklet"; scheduleOnRN(slideTo, e.x); },
    onUpdate: (e) => { "worklet"; scheduleOnRN(slideTo, e.x); },
    onFinalize: () => { "worklet"; scheduleOnRN(letGo); },
  });
  const onAction = (e: AccessibilityActionEvent) => {
    const now = value ?? 0;
    if (e.nativeEvent.actionName === "increment") onChange(halfStep(now + 0.5));
    if (e.nativeEvent.actionName === "decrement" && now > 1) onChange(halfStep(now - 0.5));
  };
  return (
    <View style={{ alignItems: "center", gap: space[1] }}>
      <GestureDetector gesture={pan} touchAction="pan-y">
      <View
        accessible
        role="slider"
        aria-label="Overall"
        aria-valuemin={1}
        aria-valuemax={5}
        aria-valuenow={value ?? undefined}
        aria-valuetext={value === null ? "Not rated" : `${value} out of 5, ${overallLabel(value)}`}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={onAction}
        style={{ flexDirection: "row", gap }}
        testID="stars"
      >
        {[1, 2, 3, 4, 5].map((n) => {
          const full = value !== null && value >= n;
          const half = value !== null && !full && value >= n - 0.5;
          return (
            <View key={n} style={{ width: size, height: size }}>
              <Lift up={under === n}>
                <Icon name="star" weight="fill" size={size - 4} color={c["fill-2"]} />
                {full || half ? (
                  <View style={{ position: "absolute", left: 2, top: 0, bottom: 0, width: full ? size - 4 : (size - 4) / 2, overflow: "hidden", justifyContent: "center" }}>
                    <Icon name="star" weight="fill" size={size - 4} color={c.text} />
                  </View>
                ) : null}
              </Lift>
              <View style={{ flexDirection: "row", flex: 1 }}>
                <Pressable feedback="none" style={{ flex: 1 }} onPressIn={() => setUnder(n)} onPressOut={() => setUnder(null)} onPress={() => tap(starTap(n, true))} testID={`star-${n - 0.5}`} aria-hidden />
                <Pressable feedback="none" style={{ flex: 1 }} onPressIn={() => setUnder(n)} onPressOut={() => setUnder(null)} onPress={() => tap(starTap(n, false))} testID={`star-${n}`} aria-hidden />
              </View>
            </View>
          );
        })}
      </View>
      </GestureDetector>
      <Text variant="label" testID="stars-label">{overallLabel(value)}</Text>
    </View>
  );
}

/** One criterion: five dots, whole steps; tapping the chosen dot again clears it. */
export function DotsInput({ label, value, onChange }: { label: string; value: number | undefined; onChange: (v: number | undefined) => void }) {
  const c = useTheme().colors;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: TAP }}>
      <Text variant="label">{label}</Text>
      <View
        accessible
        role="slider"
        aria-label={label}
        aria-valuetext={value === undefined ? "Not rated" : `${value} out of 5`}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => {
          const now = value ?? 0;
          if (e.nativeEvent.actionName === "increment") onChange(Math.min(5, Math.floor(now) + 1));
          if (e.nativeEvent.actionName === "decrement") onChange(now <= 1 ? undefined : Math.ceil(now) - 1);
        }}
        style={{ flexDirection: "row" }}
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} aria-hidden haptic="selection" onPress={() => onChange(value === n ? undefined : n)} testID={`dot-${label}-${n}`}
            style={{ width: TAP, height: TAP, alignItems: "center", justifyContent: "center" }}>
            <View style={{ width: space[5], height: space[5], borderRadius: radius.pill, backgroundColor: value !== undefined && n <= value ? c.primary : c["fill-2"] }} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}
