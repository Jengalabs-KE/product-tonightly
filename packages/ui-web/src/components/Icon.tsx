import type { ComponentType } from "react";
import {
  ArrowClockwise, ArrowCounterClockwise, Bell, BookmarkSimple, Buildings, CalendarX, CaretLeft, CaretRight, CarSimple, Cards,
  ChatCircleText, Check, CheckCircle, Clock, Compass, CrownSimple, DeviceMobile, Export, Eyes, ForkKnife, HandFist, HandPalm, Heart,
  HourglassMedium, House, Info, Link,
  ListBullets, MagnifyingGlass, MapPin, Microphone, MoonStars, MusicNotes, NavigationArrow, PencilSimpleLine, Plus, Repeat,
  SealCheck, ShareFat, SlidersHorizontal, Sparkle, Star, Storefront, SunHorizon, ThumbsUp, Ticket, Timer, UserCircle, Users,
  UsersThree, Warning, WarningCircle, WhatsappLogo, WifiSlash, X,
} from "@phosphor-icons/react/ssr";
import { CUSTOM_ICONS, customIconSvg, type CustomIconName } from "../icons/custom";

type PhosphorProps = { size?: number | string; weight?: "regular" | "fill" | "bold"; color?: string; "aria-hidden"?: boolean };

/** The Phosphor icons the kit uses (prototype names). Add here when a screen needs another. */
export const PHOSPHOR = {
  "arrow-clockwise": ArrowClockwise, "arrow-counter-clockwise": ArrowCounterClockwise, bell: Bell, "bookmark-simple": BookmarkSimple,
  buildings: Buildings, "calendar-x": CalendarX, "caret-left": CaretLeft, "caret-right": CaretRight, "car-simple": CarSimple, cards: Cards,
  "chat-circle-text": ChatCircleText, check: Check, "check-circle": CheckCircle, clock: Clock, compass: Compass,
  "crown-simple": CrownSimple, "device-mobile": DeviceMobile, export: Export,
  eyes: Eyes, "fork-knife": ForkKnife, "hand-fist": HandFist, "hand-palm": HandPalm, heart: Heart, "hourglass-medium": HourglassMedium,
  house: House, info: Info, link: Link,
  "list-bullets": ListBullets, "magnifying-glass": MagnifyingGlass, "map-pin": MapPin, microphone: Microphone, "moon-stars": MoonStars,
  "music-notes": MusicNotes, "navigation-arrow": NavigationArrow, "pencil-simple-line": PencilSimpleLine, plus: Plus, repeat: Repeat,
  "seal-check": SealCheck, "share-fat": ShareFat, "sliders-horizontal": SlidersHorizontal, sparkle: Sparkle, star: Star,
  storefront: Storefront, "sun-horizon": SunHorizon, "thumbs-up": ThumbsUp, ticket: Ticket, timer: Timer, "user-circle": UserCircle,
  users: Users, "users-three": UsersThree, warning: Warning, "warning-circle": WarningCircle, "whatsapp-logo": WhatsappLogo,
  "wifi-slash": WifiSlash, x: X,
} as const satisfies Record<string, ComponentType<PhosphorProps>>;

export type PhosphorName = keyof typeof PHOSPHOR;
export type IconName = PhosphorName | CustomIconName;
export const ICON_NAMES = [...Object.keys(PHOSPHOR), ...Object.keys(CUSTOM_ICONS)] as IconName[];

export type IconProps = {
  name: IconName;
  /** Outline by default; "fill" for the selected tab and status marks (brand/BRAND.md). */
  weight?: "regular" | "fill" | "bold";
  size?: number;
  color?: string;
  /** Give a label only when the icon carries meaning on its own. Otherwise it is hidden from screen readers. */
  label?: string;
  className?: string;
};

export function Icon({ name, weight = "regular", size = 20, color, label, className }: IconProps) {
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true as const };
  const style = { width: size, height: size, color };
  if (name in CUSTOM_ICONS) {
    const stroke = size <= 20 ? 1.75 * (24 / 20) : weight === "bold" ? 2.5 : 2;
    return (
      <span className={["tn-icon", className].filter(Boolean).join(" ")} style={style} {...a11y}
        dangerouslySetInnerHTML={{ __html: customIconSvg(name as CustomIconName, "currentColor", stroke) }} />
    );
  }
  const P = PHOSPHOR[name as PhosphorName];
  return (
    <span className={["tn-icon", className].filter(Boolean).join(" ")} style={style} {...a11y}>
      <P size={size} weight={weight} color="currentColor" aria-hidden />
    </span>
  );
}
