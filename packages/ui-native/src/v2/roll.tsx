import type { ReactNode } from "react";
import { Animated } from "react-native";
import { useRoll } from "./motion";

/** A number that rolls when it changes, not on the first draw. Give the number steady-width digits. */
export function Roll({ value, reduceMotion, children }: { value: unknown; reduceMotion?: boolean; children: ReactNode }) {
  const style = useRoll(value, { reduceMotion });
  return <Animated.View style={style}>{children}</Animated.View>;
}
