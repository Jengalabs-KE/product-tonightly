import { useId } from "react";
import type { ViewStyle } from "react-native";
import { tokens } from "../tokens/generated";
import type { Theme } from "../theme";

/** A stable id that is safe inside SVG url(#...) references. */
export function useSvgUid(): string {
  return useId().replace(/[^a-zA-Z0-9]/g, "");
}

type ShadowName = "sm" | "md" | "lg" | "glow";

/** Token shadows as a boxShadow style (React Native 0.76+). Dark theme uses lighter surfaces, not shadows (except glow). */
export function shadow(theme: Theme, name: ShadowName): ViewStyle {
  if (theme.name === "dark" && name !== "glow" && name !== "lg") return {};
  const s = tokens.shadow[name];
  return { boxShadow: `${s.offsetX}px ${s.offsetY}px ${s.blur}px ${s.spread}px ${s.color}` } as ViewStyle;
}

/** A 1px inner hairline (cards, chips), as RN has no inset box-shadow on every platform. */
export const hairline = (color: string, width = 1): ViewStyle => ({ borderWidth: width, borderColor: color });
