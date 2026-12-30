import type { ComponentType } from "react";
import { View } from "react-native";
import { SvgXml } from "react-native-svg";
import {
  ArrowClockwise, ArrowCounterClockwise, Bell, BookmarkSimple, Buildings, CalendarCheck, CalendarX, CaretLeft, CaretRight, CarSimple, Cards,
  Check, CheckCircle, Clock, Compass, CrownSimple, DeviceMobile, Eyes, ForkKnife, HandFist, HandPalm, Heart, Info, Link,
  ListBullets, MagnifyingGlass, MapPin, Microphone, MoonStars, MusicNotes, NavigationArrow, PencilSimpleLine, Plus, Repeat,
  SealCheck, ShareFat, SlidersHorizontal, Sparkle, Star, Storefront, SunHorizon, ThumbsUp, Ticket, Timer, UserCircle, Users,
  UsersThree, Warning, WarningCircle, WhatsappLogo, WifiSlash, X,
} from "phosphor-react-native";
import { CUSTOM_ICONS, customIconSvg, type CustomIconName } from "../icons/custom";
import { useTheme } from "../theme";

type PhosphorProps = { size?: number; weight?: "regular" | "fill" | "bold"; color?: string };

/** The Phosphor icons the kit uses (prototype names). Add here when a screen needs another. */
export const PHOSPHOR = {
  "arrow-clockwise": ArrowClockwise, "arrow-counter-clockwise": ArrowCounterClockwise, bell: Bell, "bookmark-simple": BookmarkSimple,
  buildings: Buildings, "calendar-check": CalendarCheck, "calendar-x": CalendarX, "caret-left": CaretLeft, "caret-right": CaretRight, "car-simple": CarSimple, cards: Cards,
  check: Check, "check-circle": CheckCircle, clock: Clock, compass: Compass, "crown-simple": CrownSimple, "device-mobile": DeviceMobile,
  eyes: Eyes, "fork-knife": ForkKnife, "hand-fist": HandFist, "hand-palm": HandPalm, heart: Heart, info: Info, link: Link,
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
  weight?: "regular" | "fill" | "bold";
  size?: number;
  /** Defaults to the theme's text colour. */
  color?: string;
  /** Only when the icon carries meaning on its own; otherwise hidden from screen readers. */
  label?: string;
};

export function Icon({ name, weight = "regular", size = 20, color, label }: IconProps) {
  const theme = useTheme();
  const c = color ?? theme.colors.text;
  const a11y = label
    ? ({ accessible: true, role: "img", "aria-label": label } as const)
    : ({ "aria-hidden": true, importantForAccessibility: "no-hide-descendants" } as const);
  if (name in CUSTOM_ICONS) {
    const stroke = size <= 20 ? 2.1 : weight === "bold" ? 2.5 : 2;
    return (
      <View style={{ width: size, height: size }} {...a11y}>
        <SvgXml xml={customIconSvg(name as CustomIconName, c, stroke)} width={size} height={size} />
      </View>
    );
  }
  const P = PHOSPHOR[name as PhosphorName];
  return (
    <View style={{ width: size, height: size }} {...a11y}>
      <P size={size} weight={weight} color={c} />
    </View>
  );
}
