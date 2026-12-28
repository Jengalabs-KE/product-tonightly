/**
 * The parts Me, settings, Takes, Seen, Activity and onboarding draw with (plskin-b2): kit v2 and the shell's parts
 * (`@/src/shell/ui`), under the names these screens already use. Nothing here writes a colour, a type size or a radius
 * of its own: every value is a kit token or a theme role. One selected look (the soft tint), one filled button per
 * screen, capsule buttons, 44-point tap targets, sentence case.
 */
import type { ReactNode } from "react";
import { ScrollView, Text as RNText, View, ActivityIndicator, type DimensionValue, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import {
  Avatar as KitAvatar, EmptyCopy, TillyAvatar as ShellTillyAvatar, Icon as ShellIcon, Notice as ShellNotice, Photo, Segmented, Pressable, Sheet as KitSheet, Stars, Field, radius, space, typeStyle, useTheme, TAP,
  type HapticKind, type IconName as ShellIconName, type NoticeTone,
} from "@/src/ui";
import { useThumb } from "@/src/ui/motion";
import type { Colors, TypeStyle } from "@tonightly/ui-native/v2";
import type { EmptyKind } from "@/src/ui";

export { Stars, radius, space, useTheme, TAP };
/** The shell's icons, and Tilly's sparkle under her old name. */
export type IconName = ShellIconName | "tilly";

/* ---------------- text: the kit's type scale, with the colour names these screens use ---------------- */

type Ink = "text" | "text-2" | "muted" | "primary" | "accent" | "success" | "warning" | "error" | "inherit" | "on-primary";
const INK: Record<Exclude<Ink, "inherit">, keyof Colors> = {
  text: "text", "text-2": "text-2", muted: "text-muted", primary: "primary-text", accent: "accent-text", success: "success", warning: "warning", error: "error", "on-primary": "on-primary",
};

export function Text({ variant = "body", color = "text", truncate, lines, weight, heading, style, children, testID }: {
  variant?: TypeStyle;
  color?: Ink;
  truncate?: boolean;
  lines?: number;
  weight?: 400 | 500 | 600 | 700 | 800;
  heading?: boolean;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
  testID?: string;
}) {
  const theme = useTheme();
  const isHeading = heading ?? (variant === "large-title" || variant.startsWith("title") || variant.startsWith("display"));
  // The kit has two weights besides the titles' bold: 400 and 600. Anything between rounds to them.
  const w = weight === undefined ? undefined : weight >= 700 ? "700" : weight >= 500 ? "600" : "400";
  return (
    <RNText testID={testID} role={isHeading ? "heading" : undefined} numberOfLines={truncate ? 1 : lines} allowFontScaling
      style={[typeStyle(theme, variant), color !== "inherit" ? { color: theme.colors[INK[color]] } : null, w ? { fontWeight: w } : null, style]}>
      {children}
    </RNText>
  );
}

/* ---------------- icons ---------------- */

export function Icon({ name, size, color, weight, label }: { name: IconName; size?: number; color?: string; weight?: "regular" | "fill" | "bold"; label?: string }) {
  return <ShellIcon name={name === "tilly" ? "sparkle" : name} size={size} color={color} fill={weight === "fill"} label={label} />;
}

/* ---------------- buttons: filled, tinted, plain (and the soft red one for danger) ---------------- */

export function Button({ children, onPress, variant = "primary", size = "lg", icon, iconWeight, full, loading, disabled, label, style, testID, haptic }: {
  children: string;
  onPress?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "lg" | "sm" | "xs";
  icon?: IconName;
  iconWeight?: "regular" | "fill" | "bold";
  full?: boolean;
  loading?: boolean;
  disabled?: boolean;
  label?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** By default the filled button taps lightly, a delete or leave button warns, the others are quiet (design/MOTION.md). */
  haptic?: HapticKind | "none";
}) {
  const c = useTheme().colors;
  const off = disabled || loading;
  const look = {
    primary: { bg: c.primary, fg: c["on-primary"] },
    secondary: { bg: c.secondary, fg: c["on-secondary"] },
    ghost: { bg: "transparent", fg: c["primary-text"] },
    danger: { bg: c.fill, fg: c.error },
  }[variant];
  const small = size !== "lg";
  const plain = variant === "ghost";
  // A lowest height, not a fixed one: with large text the words wrap and the button grows.
  const lowest = plain || small ? TAP : 50;
  return (
    <Pressable role="button" testID={testID} aria-label={label ?? children} aria-disabled={off || undefined} aria-busy={loading || undefined} disabled={off} onPress={onPress}
      haptic={haptic ?? (variant === "primary" ? "light" : variant === "danger" ? "warning" : "none")}
      style={[{
        minHeight: lowest, paddingVertical: space[1], borderRadius: lowest / 2, paddingHorizontal: plain ? space[2] : small ? space[4] : 22,
        flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space[2], backgroundColor: look.bg,
        alignSelf: full ? "stretch" : "flex-start", opacity: off ? 0.4 : 1,
      }, style] as StyleProp<ViewStyle>}>
      {loading ? <ActivityIndicator color={look.fg} /> : icon ? <Icon name={icon} size={small ? 17 : 20} color={look.fg} weight={iconWeight} /> : null}
      <Text variant={small ? "label" : "headline"} color="inherit" style={{ color: look.fg, flexShrink: 1 }}>{children}</Text>
    </Pressable>
  );
}

/** A round glass icon button. 44 points to tap, whatever it looks like. */
export function IconButton({ icon, label, onPress, variant = "soft", size = TAP, iconWeight, selected, dot, haptic }: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  variant?: "soft" | "glass" | "plain" | "primary";
  size?: number;
  iconWeight?: "regular" | "fill" | "bold";
  selected?: boolean;
  dot?: boolean;
  haptic?: HapticKind | "none";
}) {
  const c = useTheme().colors;
  const bg = variant === "primary" ? c.primary : selected ? c["primary-soft"] : variant === "glass" ? c["photo-glass"] : variant === "plain" ? "transparent" : c.glass;
  const fg = variant === "primary" ? c["on-primary"] : variant === "glass" ? c["on-photo"] : selected ? c["primary-text"] : c.text;
  const box = Math.max(size, TAP);
  return (
    <Pressable role="button" aria-label={dot ? `${label}, new` : label} aria-pressed={selected} haptic={haptic} onPress={onPress}
      style={{ width: box, height: box, borderRadius: box / 2, alignItems: "center", justifyContent: "center", backgroundColor: bg, borderWidth: variant === "soft" ? 0.5 : 0, borderColor: c["glass-edge"] }}>
      <Icon name={icon} size={Math.round(Math.min(size, 40) / 2) + 2} weight={iconWeight === "fill" || selected ? "fill" : "regular"} color={fg} />
      {dot ? <View aria-hidden style={{ position: "absolute", top: space[2], right: space[2], width: space[2], height: space[2], borderRadius: radius.pill, backgroundColor: c.accent }} /> : null}
    </Pressable>
  );
}

/* ---------------- chips: one selected look (the soft tint) ---------------- */

/** A chip's lowest height. Half of it is the corner, at any height. */
const CHIP = 36;

export function Chip({ children, onPress, icon, selected, variant = "default", haptic }: {
  children: ReactNode;
  onPress?: () => void;
  icon?: IconName;
  selected?: boolean;
  variant?: "default" | "soft" | "tilly";
  size?: "md" | "sm";
  /** Kept so older call sites read the same; the kit has one selected look. */
  selectedLook?: "fill" | "soft";
  /** By default a chip that can be on or off ticks (design/MOTION.md). A reaction passes "light". */
  haptic?: HapticKind | "none";
}) {
  const c = useTheme().colors;
  const tilly = variant === "tilly";
  const bg = selected ? c["primary-soft"] : tilly ? c["accent-soft"] : c.fill;
  const fg = selected ? c["primary-text"] : tilly ? c["accent-text"] : c.text;
  const ic = icon ?? (tilly ? "sparkle" : undefined);
  return (
    <Pressable role="button" aria-selected={selected} onPress={onPress} feedback={onPress ? "scale" : "none"}
      haptic={onPress ? haptic ?? (selected === undefined ? "none" : "selection") : "none"}
      style={{ minHeight: TAP, maxWidth: "100%", justifyContent: "center", alignSelf: "flex-start" }}>
      {/* A lowest height and a corner of 18, as the app's other chip: large text wraps and the chip grows. */}
      <View style={{ minHeight: CHIP, paddingVertical: space[1], borderRadius: CHIP / 2, paddingHorizontal: space[3], flexDirection: "row", alignItems: "center", gap: space[2], backgroundColor: bg }}>
        {ic ? <Icon name={ic} size={16} color={fg} weight={selected || tilly ? "fill" : "regular"} /> : null}
        <Text variant="label" color="inherit" style={{ color: fg, flexShrink: 1 }}>{children}</Text>
      </View>
    </Pressable>
  );
}

export function ChipRow({ children, scroll, label }: { children: ReactNode; scroll?: boolean; label?: string }) {
  if (scroll) {
    return <ScrollView horizontal showsHorizontalScrollIndicator={false} aria-label={label} contentContainerStyle={{ gap: space[2] }}>{children}</ScrollView>;
  }
  return <View role="group" aria-label={label} style={{ flexDirection: "row", flexWrap: "wrap", columnGap: space[2] }}>{children}</View>;
}

export function SegmentedControl({ options, value, onChange, label }: { options: Array<{ value: string; label: string }>; value: string; onChange?: (v: string) => void; label: string }) {
  return <Segmented value={value} onChange={(v) => onChange?.(v)} options={options} label={label} />;
}

/** A bottom sheet. The kit's sheet gives its content no padding, so the content sits on the screen gutter. */
export function Sheet({ open, title, onClose, children, detent }: { open: boolean; title: string; onClose: () => void; children: ReactNode; detent?: "medium" | "large" }) {
  return (
    <KitSheet open={open} title={title} onClose={onClose} detent={detent}>
      <View style={{ paddingHorizontal: space.gutter, paddingTop: space[2], paddingBottom: space[4] }}>{children}</View>
    </KitSheet>
  );
}

/* ---------------- fields, switches, notices ---------------- */

export const TextField = Field;

/** The 52 by 32 track, and how far its 24-point thumb slides inside a 4-point edge. */
const TRACK = space[12] + space[1];
const TRAVEL = TRACK - space[6] - space[1] * 2;

export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange?: (v: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  const c = useTheme().colors;
  // The thumb slides on a spring; with Reduce Motion it moves at once and fades in.
  const { place, seen } = useThumb(checked ? 1 : 0);
  const thumb = useAnimatedStyle(() => ({ opacity: seen.get(), transform: [{ translateX: place.get() * TRAVEL }] }), [seen, place]);
  return (
    <Pressable role="switch" aria-checked={checked} aria-label={label} aria-disabled={disabled || undefined} disabled={disabled} feedback="dim" haptic="selection" onPress={() => onChange?.(!checked)}
      style={{ flexDirection: "row", alignItems: "center", gap: space[3], minHeight: TAP, opacity: disabled ? 0.4 : 1 }}>
      <View style={{ flex: 1 }}>
        <Text variant="body-lg">{label}</Text>
        {description ? <Text variant="footnote" color="muted">{description}</Text> : null}
      </View>
      <View aria-hidden style={{ width: TRACK, height: space[8], borderRadius: radius.pill, backgroundColor: checked ? c.success : c["text-muted"], justifyContent: "center", padding: space[1], alignItems: "flex-start" }}>
        <Animated.View style={[{ width: space[6], height: space[6], borderRadius: radius.pill, backgroundColor: c["on-photo"] }, thumb]} />
      </View>
    </Pressable>
  );
}

export function Notice({ tone = "plain", icon, children }: { tone?: "warning" | "success" | "dusk" | "plain" | "error"; icon?: IconName; children: ReactNode }) {
  const t: NoticeTone = tone === "dusk" ? "info" : tone;
  return <ShellNotice tone={t} icon={icon === "tilly" ? "sparkle" : icon}>{children}</ShellNotice>;
}

/** A small status word with an icon. Status always carries words, never colour alone. */
export function Badge({ children, tone = "dusk", icon }: { children: string; tone?: "success" | "warning" | "error" | "dusk"; icon?: IconName; iconWeight?: "regular" | "fill" | "bold" }) {
  const c = useTheme().colors;
  const [bg, fg] = tone === "success" ? [c.fill, c.success] : tone === "warning" ? [c.fill, c.warning] : tone === "error" ? [c.fill, c.error] : [c["primary-soft"], c["primary-text"]];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[1], minHeight: space[6], paddingHorizontal: space[2], borderRadius: radius.pill, backgroundColor: bg, alignSelf: "flex-start" }}>
      {icon ? <Icon name={icon} size={13} weight="fill" color={fg} /> : null}
      <Text variant="caption" color="inherit" weight={600} style={{ color: fg, flexShrink: 1 }}>{children}</Text>
    </View>
  );
}

/* ---------------- surfaces: a card is one surface step from its page ---------------- */

export function Card({ children, flat, width, style, testID }: { children: ReactNode; flat?: boolean; width?: DimensionValue; style?: StyleProp<ViewStyle>; testID?: string }) {
  const c = useTheme().colors;
  return <View testID={testID} style={[{ backgroundColor: c.card, borderRadius: radius.lg, overflow: "hidden", width, borderWidth: flat ? 0 : 0.5, borderColor: c.hair }, style]}>{children}</View>;
}

/* ---------------- faces, photos, empty states ---------------- */

/** Tilly's face (the accent is hers alone). */
export function TillyAvatar({ size }: { size?: number; label?: string | null }) {
  return <ShellTillyAvatar size={size} />;
}

/** A photo face; the kit shows the first letter on grey when there is no photo. */
export function Avatar({ name, size = space[8], dim }: { name: string; size?: number; dim?: boolean; decorative?: boolean; color?: string }) {
  return <KitAvatar person={{ name, out: dim }} size={size} />;
}

/** A small square picture. No photo is held for places and events yet, so it shows the kit's quiet tile. */
export function Thumb({ size = space[12] }: { size?: number }) {
  return <Photo height={size} width={size} radius={radius.md} quiet />;
}

/** A wide picture band at the top of a card. */
export function Band({ height = space[16] * 2 }: { height?: number }) {
  return <Photo height={height} quiet radius={0} />;
}

export function EmptyState({ kind, title, body, action, onAction }: { kind: EmptyKind; onAction?: () => void; title?: string; body?: string; action?: string }) {
  return <EmptyCopy kind={kind} title={title} body={body} action={action} onAction={onAction} />;
}
