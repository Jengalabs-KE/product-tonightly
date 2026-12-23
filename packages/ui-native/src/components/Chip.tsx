import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { Pressable } from "../v2/press";
import { useTheme, fontFor } from "../theme";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

export type ChipProps = {
  children: ReactNode;
  onPress?: () => void;
  icon?: IconName;
  /** Filter chips: selected is announced. Leave undefined for action chips. */
  selected?: boolean;
  variant?: "default" | "soft" | "tilly";
  size?: "md" | "sm";
  /** How a selected chip looks: filled Dusk (filters) or the soft tint (reactions, tags). */
  selectedLook?: "fill" | "soft";
};

export function Chip({ children, onPress, icon, selected, variant = "default", size = "md", selectedLook = "fill" }: ChipProps) {
  const theme = useTheme();
  const c = theme.colors;
  const on = selected === true && selectedLook === "fill";
  if (selected && selectedLook === "soft") variant = "soft";
  const bg = on ? c.primary : variant === "soft" ? c["primary-soft"] : c.surface;
  const fg = on ? c["on-primary"] : variant === "soft" ? c["primary-text"] : c.text;
  const border = on || variant === "soft" ? "transparent" : variant === "tilly" ? c["primary-text"] + "59" : c.line;
  const ic = icon ?? (variant === "tilly" ? "sparkle" : undefined);
  const h = size === "sm" ? 30 : 36;
  return (
    <Pressable role="button" aria-selected={selected} onPress={onPress} hitSlop={{ top: (44 - h) / 2, bottom: (44 - h) / 2 }}
      haptic="selection" reduceMotion={theme.reduceMotion || undefined}
      style={{ minHeight: h, borderRadius: 999, paddingHorizontal: size === "sm" ? 11 : 14, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: bg, borderWidth: variant === "tilly" ? 1.5 : 1, borderColor: border, alignSelf: "flex-start" }}>
      {ic ? <Icon name={ic} size={size === "sm" ? 15 : 17} weight={variant === "tilly" ? "fill" : "regular"} color={variant === "tilly" && !on ? c["primary-text"] : fg} /> : null}
      <Text variant="label" color="inherit" style={[fontFor(theme, "body", 600), { color: fg, fontSize: size === "sm" ? 13 : 14 }]}>{children}</Text>
    </Pressable>
  );
}

export function ChipRow({ children, scroll, label }: { children: ReactNode; scroll?: boolean; label?: string }) {
  if (scroll) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} aria-label={label}>
        {children}
      </ScrollView>
    );
  }
  return <View role="group" aria-label={label} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>;
}
