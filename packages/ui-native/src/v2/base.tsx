import type { ComponentType, ReactNode } from "react";
import { ActivityIndicator, Image as RNImage, Text as RNText, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import {
  Bell, BookmarkSimple, CaretDown, CaretLeft, CaretRight, Compass, ForkKnife, House, Image as ImageIcon, Info, MagnifyingGlass,
  Microphone, NavigationArrow, Plus, SealCheck, Sparkle, Star, StarHalf, ThumbsUp, TrendUp, UserCircle, UsersThree, X,
  // play and rewards (decision 43)
  ArrowUp, BowlFood, Export, Buildings, CalendarCheck, Camera, CaretUp, ChatCircleText, Check, CrownSimple, Fire, FlagBanner, Gift, GlobeHemisphereEast,
  HandsClapping, HourglassMedium, Lightning, LockSimple, MapPin, MapTrifold, Minus, MoonStars, MusicNotes, PaperPlaneTilt, PencilSimpleLine, Snowflake, SunHorizon,
  // the Explore card (its "More" button and "Get tickets")
  DotsThree, Ticket,
  // kit controls and states (pui29)
  CarSimple, CheckCircle, Clock, Eyes, Heart, Storefront, Timer, Users, Warning, WarningCircle, WifiSlash,
} from "phosphor-react-native";
import type { Person } from "./feed";
import type { HapticKind } from "./haptics";
import { MOTION, useDelayed, useReducedMotion } from "./motion";
import { Pressable } from "./press";
import { tokens } from "./tokens";
import { typeStyle, useTheme, type Colors, type TypeStyle } from "./theme";

/* ---------------- icons: Phosphor as the SF Symbols / Material Symbols stand-in, as in prototype v2 ---------------- */

type PhosphorProps = { size?: number; weight?: "regular" | "fill" | "bold"; color?: string };
export const ICONS = {
  bell: Bell, "bookmark-simple": BookmarkSimple, "caret-down": CaretDown, "caret-left": CaretLeft, "caret-right": CaretRight,
  compass: Compass, "fork-knife": ForkKnife, house: House, image: ImageIcon, info: Info, "magnifying-glass": MagnifyingGlass,
  microphone: Microphone, "navigation-arrow": NavigationArrow, plus: Plus, "seal-check": SealCheck, sparkle: Sparkle, star: Star,
  "star-half": StarHalf, "thumbs-up": ThumbsUp, "trend-up": TrendUp, "user-circle": UserCircle, "users-three": UsersThree, x: X,
  "arrow-up": ArrowUp, "bowl-food": BowlFood, export: Export, buildings: Buildings, "calendar-check": CalendarCheck, camera: Camera, "caret-up": CaretUp,
  "chat-circle-text": ChatCircleText, check: Check, "crown-simple": CrownSimple, fire: Fire, "flag-banner": FlagBanner, gift: Gift,
  "globe-hemisphere-east": GlobeHemisphereEast, "hands-clapping": HandsClapping, "hourglass-medium": HourglassMedium, lightning: Lightning,
  "lock-simple": LockSimple, "map-pin": MapPin, "map-trifold": MapTrifold, minus: Minus, "moon-stars": MoonStars, "music-notes": MusicNotes,
  "paper-plane-tilt": PaperPlaneTilt, "pencil-simple-line": PencilSimpleLine, snowflake: Snowflake, "sun-horizon": SunHorizon,
  "dots-three": DotsThree, ticket: Ticket,
  "check-circle": CheckCircle, warning: Warning, "warning-circle": WarningCircle, "wifi-slash": WifiSlash,
  // the names the phone shell's stand-ins pass to these parts (plskin), so moving a screen is an import line
  "car-simple": CarSimple, clock: Clock, eyes: Eyes, heart: Heart, storefront: Storefront, timer: Timer, users: Users,
} as const satisfies Record<string, ComponentType<PhosphorProps>>;
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 20, color, fill }: { name: IconName; size?: number; color?: string; fill?: boolean }) {
  const theme = useTheme();
  const C = ICONS[name] as ComponentType<PhosphorProps>;
  return (
    <View aria-hidden pointerEvents="none">
      <C size={size} weight={fill ? "fill" : "regular"} color={color ?? theme.colors.text} />
    </View>
  );
}

/* ---------------- text: the Apple text styles from the tokens ---------------- */

export type TextColor = keyof Colors | "inherit";
export type TextProps = {
  children: ReactNode;
  variant?: TypeStyle;
  color?: TextColor;
  weight?: 400 | 600 | 700;
  lines?: number;
  heading?: boolean;
  /** The most the phone's own letter size may enlarge this text. Only for a fixed room, such as the tab bar. */
  maxScale?: number;
  style?: StyleProp<TextStyle>;
};

export function Text({ children, variant = "body-lg", color = "text", weight, lines, heading, maxScale, style }: TextProps) {
  const theme = useTheme();
  const isHeading = heading ?? (variant === "large-title" || variant.startsWith("title") || variant.startsWith("display"));
  return (
    <RNText
      role={isHeading ? "heading" : undefined}
      numberOfLines={lines}
      maxFontSizeMultiplier={maxScale}
      style={[typeStyle(theme, variant), color !== "inherit" ? { color: theme.colors[color] } : null, weight ? { fontWeight: String(weight) as TextStyle["fontWeight"] } : null, style]}
    >
      {children}
    </RNText>
  );
}

/* ---------------- buttons: 3 styles only (filled, tinted, plain) ---------------- */

export type ButtonProps = {
  children: string;
  onPress?: () => void;
  kind?: "filled" | "tinted" | "plain";
  size?: "md" | "sm";
  icon?: IconName;
  full?: boolean;
  /** On a photo: the filled button turns white with ink text. */
  onPhoto?: boolean;
  /** Haptic on press (native only). Default: a light impact on the filled button, none on the others. Pass "none" for silence. */
  haptic?: HapticKind | "none";
  /** Grey fill and muted label, no press feedback. Never a faded blue. */
  disabled?: boolean;
  /** Only for actions that cannot be optimistic (a sign-in code, a payment, sending a booking): a spinner shows after 300 ms. */
  loading?: boolean;
};

export function Button({ children, onPress, kind = "filled", size = "md", icon, full, onPhoto, haptic, disabled, loading }: ButtonProps) {
  const theme = useTheme();
  const c = theme.colors;
  const spinner = useDelayed(!!loading);
  const off = disabled || loading;
  // Filled is Cobalt with white text in light AND dark (the fill roles), never the pastel dark `primary`.
  const bg = disabled ? (kind === "plain" ? "transparent" : c["surface-2"])
    : kind === "plain" ? "transparent" : kind === "tinted" ? (onPhoto ? "#FFFFFF38" : c.fill) : onPhoto ? tokens.color.neutral.white : c["primary-fill"];
  const fg = disabled ? c["text-muted"]
    : kind === "plain" ? c["primary-text"] : kind === "tinted" ? (onPhoto ? c["on-photo"] : c.text) : onPhoto ? tokens.color.neutral.ink : c["on-primary-fill"];
  const height = kind === "plain" ? 44 : size === "sm" ? 36 : 50;
  const feel = haptic === "none" ? undefined : haptic ?? (kind === "filled" ? "light" : undefined);
  return (
    <Pressable
      role="button"
      aria-label={children}
      aria-disabled={off || undefined}
      aria-busy={loading || undefined}
      disabled={off}
      haptic={feel}
      onPress={() => onPress?.()}
      style={{ alignSelf: full ? "stretch" : "flex-start", minHeight: 44, justifyContent: "center" }}
    >
      <View style={{
        // A lowest height: with large text the words wrap and the button grows.
        minHeight: height, paddingVertical: 6, borderRadius: height / 2, paddingHorizontal: kind === "plain" ? 8 : size === "sm" ? 16 : 20,
        flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: bg,
      }}>
        {spinner ? <ActivityIndicator size="small" color={fg} /> : icon ? <Icon name={icon} size={size === "sm" ? 16 : 20} color={fg} /> : null}
        <Text variant={size === "sm" ? "label" : "headline"} color="inherit" style={{ color: fg, flexShrink: 1 }}>{children}</Text>
      </View>
    </Pressable>
  );
}

/** Glass circle button (iOS 26 nav bar item). */
export function GlassButton({ icon, label, onPress, onPhoto, size = 44 }: { icon: IconName; label: string; onPress?: () => void; onPhoto?: boolean; size?: number }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable role="button" aria-label={label} onPress={onPress} hitSlop={size < 44 ? (44 - size) / 2 : 0}
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: onPhoto ? "#17181C4D" : size < 44 ? c.fill : c.glass, borderWidth: size < 44 ? 0 : 0.5, borderColor: onPhoto ? "#FFFFFF40" : c["glass-edge"] }}>
      <Icon name={icon} size={size < 44 ? 17 : 21} color={onPhoto ? c["on-photo"] : c.text} />
    </Pressable>
  );
}

/* ---------------- tags: at most one per card ---------------- */

/** `pri` is Cobalt soft (new, buzz); `warning` is amber text on its soft fill (Unconfirmed, hours may be out of date). */
export type TagKind = "neutral" | "live" | "new" | "glass" | "tilly" | "pri" | "warning";
/** One tone, no icon: the only mark is the static dot of `live` (rule 6). `icon` is ignored; it stays in the type only so older callers compile. */
export function Tag({ children, kind = "neutral" }: { children: string; kind?: TagKind; /** @deprecated ignored (rule 6) */ icon?: IconName }) {
  const theme = useTheme();
  const c = theme.colors;
  const [bg, fg] =
    kind === "live" || kind === "new" || kind === "pri" ? [c["primary-soft"], c["primary-text"]]
    : kind === "warning" ? [c["warning-soft"], c["warning-text"]]
    : kind === "glass" ? [c["photo-glass"], c["on-photo"]]
    : kind === "tilly" ? [c["accent-soft"], c["accent-text"]]
    : [c.fill, c["text-2"]];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, height: 22, paddingHorizontal: 8, borderRadius: tokens.radius.pill, backgroundColor: bg, alignSelf: "flex-start" }}>
      {kind === "live" ? <View aria-hidden style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: fg }} /> : null}
      <RNText style={{ fontSize: 12, lineHeight: 14, fontWeight: "600", color: fg }}>{children}</RNText>
    </View>
  );
}

/* ---------------- photos ---------------- */

/** Bottom (or top) scrim so white text reads on any photo: the token gradient, 62% of the height. */
export function Scrim({ top }: { top?: boolean }) {
  const [from, to] = tokens.color.gradient.scrim;
  const id = top ? "scrimTop" : "scrimBottom";
  return (
    <View aria-hidden pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, [top ? "top" : "bottom"]: 0, height: top ? "40%" : "62%" }}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id} x1="0" y1={top ? "1" : "0"} x2="0" y2={top ? "0" : "1"}>
            <Stop offset={0} stopColor={from!.color.slice(0, 7)} stopOpacity={0} />
            <Stop offset={1} stopColor={to!.color.slice(0, 7)} stopOpacity={0.7} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

export type PhotoProps = {
  /** Image URL. Missing: the "No photo yet" fallback (never a stock picture). */
  uri?: string | null;
  width?: number | "100%";
  height: number | "auto";
  radius?: number;
  scrim?: boolean;
  topScrim?: boolean;
  /** Spoken description; leave out for decorative photos. */
  alt?: string;
  /** With no photo, show a plain surface instead of "No photo yet" (cards that put their own text on the photo). */
  quiet?: boolean;
  /** A tiny blurred copy of the photo (a BlurHash), shown until it lands. Without one the box keeps its own colour. */
  blurhash?: string | null;
  /** The photo could not be loaded: the caller may draw its fallback. */
  onError?: () => void;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** The photo fades in over a blurred or coloured box of its own size, so nothing pops and nothing moves. */
export function Photo({ uri, width = "100%", height, radius = tokens.radius.lg, scrim, topScrim, alt, quiet, blurhash, onError, children, style }: PhotoProps) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const c = theme.colors;
  return (
    <View style={[{ width, height, borderRadius: radius, overflow: "hidden", backgroundColor: c["surface-2"] }, style]}>
      {uri ? (
        <Image source={{ uri }} contentFit="cover" placeholder={blurhash ? { blurhash } : undefined} placeholderContentFit="cover" recyclingKey={uri}
          transition={{ duration: MOTION.rule(reduced, MOTION.state).duration, effect: "cross-dissolve" }} onError={onError ? () => onError() : undefined}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} {...(alt ? { accessible: true, "aria-label": alt, role: "img" as const } : { "aria-hidden": true })} />
      ) : quiet ? null : (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 6 }}>
          <Icon name="image" size={28} color={c["text-muted"]} />
          <Text variant="footnote" color="text-muted">No photo yet</Text>
        </View>
      )}
      {uri && scrim ? <Scrim /> : null}
      {uri && topScrim ? <Scrim top /> : null}
      {children}
    </View>
  );
}

/* ---------------- avatars: photos; initials only as a fallback on grey ---------------- */


/**
 * Initials, "Amani K" gives "AK" (prototype v3: people are initials on grey, no portraits).
 * Avatars under 32 show one letter, so the next avatar in a stack never covers the second.
 */
export function initials(name: string, max: 1 | 2 = 2): string {
  return name.replace(/\(demo\)\s*$/, "").trim().split(/\s+/).filter(Boolean).map((w) => Array.from(w)[0]!.toUpperCase()).join("").slice(0, max) || "?";
}

export function Avatar({ person, size = 32, ring }: { person: Person; size?: number; ring?: string }) {
  const theme = useTheme();
  const c = theme.colors;
  const base: ViewStyle = { width: size, height: size, borderRadius: size / 2, overflow: "hidden", backgroundColor: c["surface-2"], alignItems: "center", justifyContent: "center", opacity: person.out ? 0.6 : 1 };
  const ringStyle: ViewStyle | null = ring ? { borderWidth: 2, borderColor: ring } : null;
  return (
    <View aria-hidden style={[base, ringStyle]}>
      {person.photo ? (
        <RNImage source={{ uri: person.photo }} style={{ width: size, height: size }} />
      ) : (
        <RNText style={{ fontSize: Math.round(size * 0.4), fontWeight: "600", color: c["text-2"] }}>{initials(person.name, size < 32 ? 1 : 2)}</RNText>
      )}
    </View>
  );
}

/** Overlapping faces, up to `max`, then "+N". Read as one phrase. */
export function AvatarStack({ people, size = 28, max = 5, ring, label }: { people: Person[]; size?: number; max?: number; ring?: string; label?: string }) {
  const theme = useTheme();
  const shown = people.slice(0, max);
  const more = people.length - shown.length;
  const names = people.map((p) => p.name);
  const spoken = label ?? (names.length <= 3 ? names.join(", ") : `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`);
  return (
    <View accessible role="img" aria-label={spoken} style={{ flexDirection: "row", alignItems: "center" }}>
      {shown.map((p, i) => (
        <View key={`${p.name}-${i}`} style={{ marginLeft: i ? -8 : 0 }}><Avatar person={p} size={size} ring={ring ?? theme.colors.surface} /></View>
      ))}
      {more > 0 ? (
        <View style={{ marginLeft: -8, width: size, height: size, borderRadius: size / 2, backgroundColor: theme.colors["surface-2"], alignItems: "center", justifyContent: "center" }}>
          <RNText style={{ fontSize: 12, fontWeight: "600", color: theme.colors["text-2"] }}>+{more}</RNText>
        </View>
      ) : null}
    </View>
  );
}

/* ---------------- skeleton block for loading states ---------------- */

export function Skeleton({ width = "100%", height, radius = tokens.radius.md }: { width?: number | `${number}%`; height: number; radius?: number }) {
  const theme = useTheme();
  return <View aria-hidden style={{ width, height, borderRadius: radius, backgroundColor: theme.colors["surface-2"] }} />;
}
