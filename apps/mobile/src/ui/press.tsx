/**
 * The app's one press (design/MOTION.md, "Press anything tappable"): scale to 0.97 and dim to 0.85 on `snappy`, on the
 * UI thread, with an optional haptic. Reduce Motion keeps the dim and drops the scale. A disabled one does not answer.
 *
 * The kit is due the same part (M3-04). When it exports `Pressable`, delete this file and its line in index.tsx:
 * the kit's then comes through under the same name.
 */
import { MOTION, useHaptics, useReducedMotion, type HapticKind } from "@tonightly/ui-native/v2";
import { Pressable as Base, type GestureResponderEvent, type PressableProps as BaseProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { fadeTo, springTo } from "./motion";

const AnimatedPressable = Animated.createAnimatedComponent(Base);

export type PressableProps = Omit<BaseProps, "style" | "children"> & {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Played when the tap counts, never on a drag away. None by default: taps that only go somewhere stay quiet. */
  haptic?: HapticKind;
  /** `dim` keeps the size: for full-width rows, segments and text links, where a shrinking block looks wrong. */
  feedback?: "scale" | "dim";
};

export function Pressable({ children, style, haptic, feedback = "scale", disabled, onPress, onPressIn, onPressOut, ...rest }: PressableProps) {
  const play = useHaptics();
  const reduced = useReducedMotion();
  const down = useSharedValue(0);
  const scales = feedback === "scale" && !reduced;
  const pressed = useAnimatedStyle(() => ({
    opacity: 1 - down.get() * (1 - MOTION.pressOpacity),
    transform: [{ scale: scales ? 1 - down.get() * (1 - MOTION.pressScale) : 1 }],
  }), [down, scales]);
  const go = (to: number) => down.set(reduced ? fadeTo(to, to ? MOTION.press : MOTION.reduced) : springTo(to, "snappy"));
  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e: GestureResponderEvent) => { go(1); onPressIn?.(e); }}
      onPressOut={(e: GestureResponderEvent) => { go(0); onPressOut?.(e); }}
      onPress={onPress ? (e: GestureResponderEvent) => { if (haptic) play(haptic); onPress(e); } : undefined}
      style={disabled ? style : [style, pressed]}
    >
      {children}
    </AnimatedPressable>
  );
}
