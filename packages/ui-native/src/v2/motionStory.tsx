// The "Motion" gallery story: every motion token with a demo and a Replay button.
// Each demo moves with its own value; under Reduce Motion every demo is the 150 ms fade.
import { useRef } from "react";
import { Animated, Easing, View } from "react-native";
import { Button, Text } from "./base";
import { MOTION, timing } from "./motion";
import { useReducedMotion } from "./playParts";
import { useTheme } from "./theme";
import { tokens } from "./tokens";

type Row = { name: string; value: string; run: (v: Animated.Value) => Animated.CompositeAnimation; kind: "slide" | "pop" };

const m = tokens.motion;
const bez = (b: readonly number[]) => Easing.bezier(b[0]!, b[1]!, b[2]!, b[3]!);
const spring = (s: { mass: number; stiffness: number; damping: number }) => (v: Animated.Value) =>
  Animated.spring(v, { toValue: 1, mass: s.mass, stiffness: s.stiffness, damping: s.damping, useNativeDriver: true });

export const MOTION_ROWS: readonly Row[] = [
  { name: "duration.press", value: m.duration.press, kind: "slide", run: (v) => timing(v, 1, MOTION.press) },
  { name: "duration.state", value: m.duration.state, kind: "slide", run: (v) => timing(v, 1, MOTION.state) },
  { name: "duration.move", value: m.duration.move, kind: "slide", run: (v) => timing(v, 1, MOTION.move) },
  { name: "duration.reduced", value: m.duration.reduced, kind: "slide", run: (v) => timing(v, 1, MOTION.reduced) },
  { name: "easing.standard", value: `cubic-bezier(${m.easing.standard.join(", ")})`, kind: "slide", run: (v) => timing(v, 1, MOTION.move, bez(m.easing.standard)) },
  { name: "easing.exit", value: `cubic-bezier(${m.easing.exit.join(", ")}) · 180 ms`, kind: "slide", run: (v) => timing(v, 1, MOTION.state, bez(m.easing.exit)) },
  { name: "easing.pop", value: `cubic-bezier(${m.easing.pop.join(", ")}) · 240 ms`, kind: "pop", run: (v) => timing(v, 1, MOTION.move, bez(m.easing.pop)) },
  { name: "spring.gentle", value: `mass ${m.spring.gentle.mass}, stiffness ${m.spring.gentle.stiffness}, damping ${m.spring.gentle.damping}`, kind: "slide", run: spring(m.spring.gentle) },
  { name: "spring.pop", value: `mass ${m.spring.pop.mass}, stiffness ${m.spring.pop.stiffness}, damping ${m.spring.pop.damping}`, kind: "pop", run: spring(m.spring.pop) },
];

/** Lists each motion token with a demo; Replay runs them all once. Reduce Motion: each demo fades in 150 ms. */
export function MotionStory({ reduceMotion }: { reduceMotion?: boolean }) {
  const c = useTheme().colors;
  const reduced = useReducedMotion(reduceMotion);
  const values = useRef(MOTION_ROWS.map(() => new Animated.Value(1))).current;
  const replay = () => {
    values.forEach((v) => v.setValue(0));
    Animated.parallel(MOTION_ROWS.map((r, i) => (reduced ? timing(values[i]!, 1, MOTION.reduced) : r.run(values[i]!)))).start();
  };
  return (
    <View style={{ gap: 10 }}>
      <Text variant="footnote" color="text-2">{reduced ? "Reduce Motion is on: every demo is a 150 ms fade." : "Transform and opacity only. Nothing loops."}</Text>
      {MOTION_ROWS.map((r, i) => {
        const v = values[i]!;
        const move = reduced ? [] : r.kind === "pop"
          ? [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1.12, 1] }) }]
          : [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }];
        return (
          <View key={r.name} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 36 }}>
            <View style={{ width: 56, height: 28, justifyContent: "center", alignItems: "center", overflow: "visible" }}>
              <Animated.View aria-hidden style={{ width: 24, height: 24, borderRadius: 7, backgroundColor: c["primary-fill"], opacity: v, transform: move }} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="callout" weight={600}>{r.name}</Text>
              <Text variant="footnote" color="text-2">{r.value}</Text>
            </View>
          </View>
        );
      })}
      <Button kind="tinted" icon="arrow-up" onPress={replay}>Replay</Button>
    </View>
  );
}
