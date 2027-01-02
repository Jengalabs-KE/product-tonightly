import type { ReactNode } from "react";
import { ActivityIndicator, View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable } from "../v2/press";
import { tokens } from "../tokens/generated";
import { useTheme, typeStyle, fontFor } from "../theme";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";
import { useDelayed } from "../lib/delayed";

export type ButtonVariant = "primary" | "glow" | "secondary" | "ghost" | "dark" | "white" | "whatsapp" | "danger";
export type ButtonSize = "lg" | "sm" | "xs";

const HEIGHT: Record<ButtonSize, number> = { lg: 52, sm: 38, xs: 32 };
const FONT: Record<ButtonSize, number> = { lg: 16, sm: 14, xs: 13 };

export type ButtonProps = {
  children: ReactNode;
  onPress?: () => void;
  variant?: ButtonVariant;
  /** lg is 52px (sticky bottom actions); sm and xs get hitSlop up to 44px. */
  size?: ButtonSize;
  icon?: IconName;
  iconWeight?: "regular" | "fill" | "bold";
  iconRight?: IconName;
  full?: boolean;
  loading?: boolean;
  disabled?: boolean;
  /** Spoken label when the visible text is not enough. */
  label?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** "none" where the screen plays its own tap, so a filled button is not felt twice. */
  haptic?: "none";
};

export function Button({ children, onPress, variant = "primary", size = "lg", icon, iconWeight = "fill", iconRight, full, loading, disabled, label, style, testID, haptic }: ButtonProps) {
  const theme = useTheme();
  const c = theme.colors;
  const ink = tokens.color.neutral.ink;
  // Filled buttons use the fill roles: Cobalt with white text in light AND dark (design fix spec, rule 7).
  const look: Record<ButtonVariant, { bg: string; fg: string; border?: string }> = {
    primary: { bg: c["primary-fill"], fg: c["on-primary-fill"] },
    // "glow" (the v1 orange gradient) is retired: it draws exactly as primary.
    glow: { bg: c["primary-fill"], fg: c["on-primary-fill"] },
    secondary: { bg: c["primary-soft"], fg: c["primary-text"] },
    ghost: { bg: "transparent", fg: c.text, border: c.line },
    // Ink in light; a raised grey in dark so it keeps a visible fill.
    dark: { bg: c["ink-fill"], fg: c["on-ink-fill"] },
    white: { bg: "#FFFFFF", fg: ink },
    whatsapp: { bg: c.whatsapp, fg: c["on-whatsapp"] },
    danger: { bg: "transparent", fg: c.error, border: c.line },
  };
  const base = look[variant];
  // Disabled: a grey fill with a muted label, no fade and no press feedback. Loading keeps its colour.
  const l = disabled
    ? { bg: base.bg === "transparent" ? "transparent" : c["surface-2"], fg: c["text-muted"], border: base.border }
    : base;
  const h = HEIGHT[size];
  const slop = Math.max(0, Math.ceil((44 - h) / 2));
  const off = disabled || loading;
  // The spinner shows only once the work has run 300 ms.
  const spin = useDelayed(!!loading);
  const iconSize = size === "xs" ? 16 : 20;
  return (
    <Pressable
      testID={testID}
      role="button"
      aria-label={label}
      aria-disabled={off || undefined}
      aria-busy={loading || undefined}
      disabled={off}
      onPress={onPress}
      hitSlop={slop ? { top: slop, bottom: slop, left: 2, right: 2 } : undefined}
      haptic={haptic ?? (variant === "primary" || variant === "glow" ? "light" : "none")}
      reduceMotion={theme.reduceMotion || undefined}
      style={[
        {
          minHeight: h, borderRadius: 999, paddingHorizontal: size === "lg" ? 22 : size === "sm" ? 16 : 12,
          flexDirection: "row", alignItems: "center", justifyContent: "center", gap: size === "xs" ? 6 : 8,
          backgroundColor: l.bg, alignSelf: full ? "stretch" : "flex-start", overflow: "hidden",
        },
        l.border ? { borderWidth: 1.5, borderColor: l.border } : null,
        style,
      ]}
    >
      {spin ? <View aria-hidden><ActivityIndicator size="small" color={l.fg} /></View> : icon ? <Icon name={icon} weight={iconWeight} size={iconSize} color={l.fg} /> : null}
      <Text variant="label" color="inherit" style={[typeStyle(theme, "label"), fontFor(theme, "body", 700), { color: l.fg, fontSize: FONT[size], lineHeight: FONT[size] * 1.25 }]}>
        {children}
      </Text>
      {iconRight && !loading ? <Icon name={iconRight} size={iconSize} color={l.fg} /> : null}
    </Pressable>
  );
}

export type IconButtonProps = {
  icon: IconName;
  /** Required: what it does ("Back", "Notifications"). */
  label: string;
  onPress?: () => void;
  variant?: "soft" | "glass" | "plain" | "primary" | "accent";
  dot?: boolean;
  size?: number;
  iconWeight?: "regular" | "fill" | "bold";
  selected?: boolean;
};

export function IconButton({ icon, label, onPress, variant = "soft", dot, size = 40, iconWeight, selected }: IconButtonProps) {
  const theme = useTheme();
  const c = theme.colors;
  const look = {
    soft: { bg: c["surface-2"], fg: c.text },
    glass: { bg: c.glass, fg: c["on-glass"] },
    plain: { bg: "transparent", fg: c.text },
    primary: { bg: c["primary-fill"], fg: c["on-primary-fill"] },
    accent: { bg: c.accent, fg: c["on-accent"] },
  }[variant];
  const slop = Math.max(0, Math.ceil((44 - size) / 2));
  return (
    <Pressable role="button" aria-label={dot ? `${label}, new` : label} aria-selected={selected} onPress={onPress} hitSlop={slop || undefined} reduceMotion={theme.reduceMotion || undefined}
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: look.bg }}>
      <Icon name={icon} size={Math.round(size / 2)} weight={iconWeight} color={look.fg} />
      {dot ? <View aria-hidden style={{ position: "absolute", top: size * 0.2, right: size * 0.22, width: 9, height: 9, borderRadius: 5, backgroundColor: c.accent, borderWidth: 2, borderColor: look.bg === "transparent" ? c.bg : look.bg }} /> : null}
    </Pressable>
  );
}
