/** The kit's button for these pages: the small sizes are 44 high as drawn, so a finger always has 44 to tap (F22). */
import { Button as KitButton, type ButtonProps } from "@tonightly/ui-native";

export function Button(p: ButtonProps) {
  return <KitButton {...p} style={p.size === "sm" || p.size === "xs" ? [{ minHeight: 44 }, p.style] : p.style} />;
}
