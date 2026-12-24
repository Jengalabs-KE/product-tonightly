import type { ComponentType, CSSProperties, ReactNode } from "react";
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
} from "../icons/phosphor-lite";
import type { Person } from "./feed";
import type { kitV3 } from "./kitV3";
import type { tokens } from "./tokens";

/* ---------------- icons: Phosphor, as in prototype v2 ---------------- */

type PhosphorProps = { size?: number | string; weight?: "regular" | "fill" | "bold"; color?: string; className?: string; "aria-hidden"?: boolean };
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

export function Icon({ name, size = 20, fill, color }: { name: IconName; size?: number; fill?: boolean; color?: string }) {
  const C = ICONS[name] as ComponentType<PhosphorProps>;
  return <C size={size} weight={fill ? "fill" : "regular"} color={color ?? "currentColor"} className="p2-icon" aria-hidden />;
}

/* ---------------- text: Apple text styles from the tokens ---------------- */

/** Brand v2's text styles plus the four kit v3 adds (footnote-em, caption-em, tab, num). */
export type TypeStyle = keyof typeof tokens.typography | keyof typeof kitV3.typography;
export type TextColor = "text" | "muted" | "2" | "primary" | "on-photo" | "on-photo-2";
export type TextProps = {
  children: ReactNode;
  variant?: TypeStyle;
  color?: TextColor;
  weight?: 400 | 600;
  /** Element to render: headings for titles, span by default. */
  as?: "span" | "p" | "div" | "h1" | "h2" | "h3";
  lines?: 1 | 2;
  className?: string;
  style?: CSSProperties;
};

export function Text({ children, variant = "body-lg", color = "text", weight, as: As = "span", lines, className, style }: TextProps) {
  const cls = [`t-${variant}`, color !== "text" ? `c-${color}` : "", weight ? `w-${weight}` : "", lines === 1 ? "ell" : lines === 2 ? "clamp-2" : "", className ?? ""].filter(Boolean).join(" ");
  return <As className={cls} style={{ display: As === "span" && lines ? "block" : undefined, ...style }}>{children}</As>;
}

/* ---------------- buttons: filled, tinted, plain ---------------- */

export type ButtonProps = {
  children: string;
  onClick?: () => void;
  kind?: "filled" | "tinted" | "plain";
  size?: "md" | "sm";
  icon?: IconName;
  full?: boolean;
  onPhoto?: boolean;
  disabled?: boolean;
  /** Work is running: the button stays its size and shows a spinner only after 300 ms (rule 2). */
  loading?: boolean;
};

export function Button({ children, onClick, kind = "filled", size = "md", icon, full, onPhoto, disabled, loading }: ButtonProps) {
  const cls = ["btn", kind !== "filled" ? kind : "", size === "sm" ? "sm" : "", full ? "full" : "", onPhoto ? "on-photo" : ""].filter(Boolean).join(" ");
  // Hidden by CSS for the first 300 ms; no hook, so the Button works in a server component.
  const spin = !!loading;
  return (
    <button type="button" className={cls} onClick={loading ? undefined : onClick} disabled={disabled} aria-busy={loading || undefined}>
      {spin ? <span className="spinner" aria-hidden /> : icon ? <Icon name={icon} size={size === "sm" ? 17 : 20} /> : null}
      <span className={size === "sm" ? "t-label" : "t-headline"}>{children}</span>
    </button>
  );
}

export function GlassButton({ icon, label, onClick, small }: { icon: IconName; label: string; onClick?: () => void; small?: boolean }) {
  return (
    <button type="button" className={small ? "gb sm" : "gb"} aria-label={label} onClick={onClick}>
      <Icon name={icon} size={small ? 17 : 21} />
    </button>
  );
}

/* ---------------- tags ---------------- */

/** `pri` is Cobalt soft (new, buzz); `warning` is amber text on its soft fill (Unconfirmed, hours may be out of date). */
export type TagKind = "neutral" | "live" | "new" | "glass" | "tilly" | "pri" | "warning";
/** One tone, no icon: the only mark is the static dot of `live` (rule 6). `icon` is ignored; it stays in the type only so older callers compile. */
export function Tag({ children, kind = "neutral" }: { children: string; kind?: TagKind; /** @deprecated ignored (rule 6) */ icon?: IconName }) {
  return <span className={kind === "neutral" ? "tag" : `tag ${kind}`}>{children}</span>;
}

/* ---------------- photos ---------------- */

export type PhotoProps = {
  uri?: string | null;
  width?: number | string;
  height: number;
  radius?: number;
  scrim?: boolean;
  alt?: string;
  /** With no photo, a plain surface instead of "No photo yet". */
  quiet?: boolean;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
};

export function Photo({ uri, width = "100%", height, radius, scrim, alt, quiet, className, style, children }: PhotoProps) {
  return (
    <div className={["pho", className].filter(Boolean).join(" ")} style={{ width, height, borderRadius: radius, ...style }}>
      {uri ? <img src={uri} alt={alt ?? ""} loading="lazy" decoding="async" /> : quiet ? null : (
        <div className="np"><Icon name="image" size={28} /><span className="t-footnote">No photo yet</span></div>
      )}
      {uri && scrim ? <div className="scrim" aria-hidden /> : null}
      {children}
    </div>
  );
}

/* ---------------- avatars ---------------- */

/**
 * Initials, "Amani K" gives "AK" (prototype v3: people are initials on grey, no portraits).
 * Avatars under 32 show one letter, so the next avatar in a stack never covers the second.
 */
export function initials(name: string, max: 1 | 2 = 2): string {
  return name.replace(/\(demo\)\s*$/, "").trim().split(/\s+/).filter(Boolean).map((w) => Array.from(w)[0]!.toUpperCase()).join("").slice(0, max) || "?";
}

export function Avatar({ person, size = 32 }: { person: Person; size?: number }) {
  return (
    <span className={person.out ? "av out" : "av"} aria-hidden style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}>
      {person.photo ? <img src={person.photo} alt="" /> : initials(person.name, size < 32 ? 1 : 2)}
    </span>
  );
}

export function AvatarStack({ people, size = 28, max = 5, ring, label }: { people: Person[]; size?: number; max?: number; ring?: string; label?: string }) {
  const shown = people.slice(0, max);
  const more = people.length - shown.length;
  const names = people.map((p) => p.name);
  const spoken = label ?? (names.length <= 3 ? names.join(", ") : `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`);
  return (
    <span className="avs" role="img" aria-label={spoken} style={ring ? ({ "--ring": ring } as CSSProperties) : undefined}>
      {shown.map((p, i) => <Avatar key={`${p.name}-${i}`} person={p} size={size} />)}
      {more > 0 ? <span className="more" style={{ width: size, height: size }}>+{more}</span> : null}
    </span>
  );
}

export function Skeleton({ width = "100%", height, radius }: { width?: number | string; height: number; radius?: number }) {
  return <span className="skel" aria-hidden style={{ display: "block", width, height, borderRadius: radius }} />;
}
