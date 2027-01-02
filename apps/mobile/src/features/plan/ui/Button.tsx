/** The kit's button for these pages: the small sizes are 44 high as drawn, so a finger always has 44 to tap (F22). */
import { Button as KitButton, type ButtonProps } from "@tonightly/ui-native";

export function Button(p: ButtonProps) {
  return <KitButton {...p} style={p.size === "sm" || p.size === "xs" ? [{ minHeight: 44 }, p.style] : p.style} />;
}

/** Two buttons side by side, as wide as the page. With large letters, or on a narrow phone, the second goes under the first instead of breaking its words. */
export const PAIR = { flexDirection: "row", flexWrap: "wrap", gap: 8 } as const;
export const HALF = { flexGrow: 1, flexShrink: 1, flexBasis: "auto" } as const;
