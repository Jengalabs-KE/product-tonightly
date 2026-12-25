// Kit v3 parts (prototype v3, approved by Nilay on 13 Dec 2026, plan/19 P4 step 1): the parts v3 adds to the v2 kit.
// Same names and props as packages/ui-web/src/v2/kit3.tsx (onPress here where the web takes onClick).
import { Children, type ReactNode } from "react";
import { useWindowDimensions, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { SvgXml } from "react-native-svg";
import { ART_SVG, type ArtName } from "./art";
import { Button, GlassButton, Icon, Tag, Text, type IconName } from "./base";
import { Pressable } from "./press";
import { SwitchTrack } from "./slide";
import { kitV3 } from "./kitV3";
import { tokens } from "./tokens";
import { useTheme } from "./theme";

export { ART_SVG, type ArtName };
export const ART_NAMES = Object.keys(ART_SVG) as ArtName[];

/** What each art file is for (prototype v3, "The art set"). */
export const ART_USE: Record<ArtName, string> = {
  rooftop: "Rooftops at dusk",
  "nyama-choma": "Grills, choma spots",
  "live-music": "Bands, open mics, benga nights",
  "matatu-art": "Bars and markets (lettering and stripes as pattern)",
  brunch: "Cafés, chai, chapati",
  garden: "Garden restaurants",
  "dj-night": "Clubs, DJ sets, late night",
  "cover-jacaranda": "Collection covers (sunsets, dates)",
  "cover-late-night": "Collection covers (after 11pm)",
  "empty-plans": "Plans with nothing yet",
  "empty-search": "Search and map with nothing found",
  "empty-takes": "Takes with nothing yet",
  offline: "No connection",
};

const a11y = (label?: string | null) => (label ? ({ accessible: true, role: "img", "aria-label": label } as const) : ({ "aria-hidden": true } as const));

/** The kit v3 scrim (prototype v3 `--scrim`): four stops, darkest at the bottom. */
function ArtScrim() {
  return (
    <View aria-hidden pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="kit3Scrim" x1="0" y1="0" x2="0" y2="1">
            {kitV3.scrim.stops.map(([at, col]) => (
              <Stop key={at} offset={at} stopColor={col.slice(0, 7)} stopOpacity={parseInt(col.slice(7, 9), 16) / 255} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#kit3Scrim)" />
      </Svg>
    </View>
  );
}

export type ArtProps = {
  name: ArtName;
  width?: number | "100%";
  height: number;
  /** 0 for full-bleed heroes and swipe cards; the kit's 16 otherwise. */
  radius?: number;
  scrim?: boolean;
  /** Art standing in for a venue photo is labelled "Stand-in art" (prototype v3 choice 1); `null` for decorative art. */
  label?: string | null;
  topLeft?: ReactNode;
  topRight?: ReactNode;
  /** Laid over the bottom of the art (needs `scrim`). */
  overlay?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** One of the Nairobi art files, filling its box. */
export function Art({ name, width = "100%", height, radius = tokens.radius.lg, scrim, label = "Stand-in art", topLeft, topRight, overlay, style }: ArtProps) {
  const c = useTheme().colors;
  return (
    <View style={[{ width, height, borderRadius: radius, overflow: "hidden", backgroundColor: c.skel }, style]}>
      <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} {...a11y(label)}>
        <SvgXml xml={ART_SVG[name]} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" />
      </View>
      {scrim ? <ArtScrim /> : null}
      {topLeft ? <View style={{ position: "absolute", left: 10, top: 10 }}>{topLeft}</View> : null}
      {topRight ? <View style={{ position: "absolute", right: 10, top: 10 }}>{topRight}</View> : null}
      {overlay ? <View style={{ position: "absolute", left: 12, right: 12, bottom: 12 }}>{overlay}</View> : null}
    </View>
  );
}

/** The match score (0 to 100) as a small pill. `flat` for a list row; the white pill sits on art. */
export function MatchScore({ value, flat }: { value: number; flat?: boolean }) {
  const c = useTheme().colors;
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const n = tokens.color.neutral;
  return (
    <View accessible role="img" aria-label={`${v}% match`}
      style={{ minWidth: 40, height: 24, paddingHorizontal: 7, borderRadius: tokens.radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: flat ? c.fill : `${n.white}E6`, alignSelf: "flex-start" }}>
      <Text variant="footnote-em" color="inherit" style={{ color: flat ? c.text : n.ink, fontWeight: "700", fontVariant: ["tabular-nums"] }}>{`${v}%`}</Text>
    </View>
  );
}

/** The one-line reason under a title (T23). `lead` is the strong part, shown first. */
export function Reason({ lead, rest, lines = 1 }: { lead?: string; rest?: string; lines?: 1 | 2 }) {
  return (
    <Text variant="footnote" color="text-2" lines={lines} style={{ marginTop: 2 }}>
      {lead ? <Text variant="footnote-em" color="text">{lead}</Text> : null}
      {lead && rest ? " · " : null}
      {rest}
    </Text>
  );
}

export type ArtCardProps = {
  title: string;
  meta?: string;
  art: ArtName;
  match?: number;
  reason?: { lead?: string; rest?: string };
  /** One tag only (rule kept from v2), top left on the art. A string is drawn as a glass tag, readable on any art. */
  tag?: ReactNode;
  width?: number;
  artHeight?: number;
  onPress?: () => void;
};

/** A place or event card: art with the match score, then name, one meta line and one reason line. */
export function ArtCard({ title, meta, art, match, reason, tag, width = 220, artHeight = 148, onPress }: ArtCardProps) {
  const body = (
    <>
      <Art name={art} height={artHeight} topLeft={typeof tag === "string" ? <Tag kind="glass">{tag}</Tag> : tag} topRight={match != null ? <MatchScore value={match} /> : undefined} />
      <Text variant="headline" lines={1} style={{ marginTop: 8 }}>{title}</Text>
      {meta ? <Text variant="footnote" color="text-muted" lines={1}>{meta}</Text> : null}
      {reason ? <Reason {...reason} /> : null}
    </>
  );
  return onPress ? (
    <Pressable role="button" aria-label={[title, meta, match != null ? `${Math.round(match)}% match` : null].filter(Boolean).join(", ")} onPress={onPress} style={{ width }}>{body}</Pressable>
  ) : (
    <View style={{ width }}>{body}</View>
  );
}

/* ---------------- inset grouped list ---------------- */

export type IconTileColor = "primary-fill" | "switch-on" | "warning" | "accent" | "error" | "text-muted";

/**
 * Tile colours are the same in light and dark (as iOS settings tiles are), so the white glyph keeps at least 3:1:
 * the dark theme's lighter roles (amber, green, lilac) would drop it under 2:1.
 */
export const ICON_TILE: Record<IconTileColor, string> = {
  "primary-fill": tokens.color.brand.cobalt,
  "switch-on": tokens.color.status["switch-on"],
  warning: tokens.color.status.warning,
  accent: tokens.color.brand.jacaranda,
  error: tokens.color.status.error,
  "text-muted": tokens.color.neutral.muted,
};

/** A white glyph on a 30 pt rounded tile, leading a list row. */
export function IconTile({ icon, color = "primary-fill" }: { icon: IconName; color?: IconTileColor }) {
  const c = useTheme().colors;
  return (
    <View aria-hidden style={{ width: 30, height: 30, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: ICON_TILE[color] }}>
      <Icon name={icon} size={18} color={c["on-primary-fill"]} />
    </View>
  );
}

export type ListGroupProps = { header?: string; footer?: string; children: ReactNode; lead?: boolean; /** Inside a sheet the rows sit on card-raised. */ inSheet?: boolean };

/** Inset grouped list (Apple settings style): rows on a card, hairlines between them, a header and a footer. */
export function ListGroup({ header, footer, children, lead, inSheet }: ListGroupProps) {
  const theme = useTheme();
  const c = theme.colors;
  const rows = Children.toArray(children);
  return (
    <View>
      {header ? <Text variant="footnote" color="text-muted" style={{ paddingHorizontal: 32, paddingBottom: 6 }}>{header}</Text> : null}
      <View role="list" style={{ marginHorizontal: tokens.space.gutter, backgroundColor: inSheet ? c["card-raised"] : c.card, borderRadius: tokens.radius.md, overflow: "hidden" }}>
        {rows.map((r, i) => (
          <View key={i} role="listitem">
            {i > 0 ? <View aria-hidden style={{ height: 0.5, marginLeft: lead ? 58 : 16, backgroundColor: c.hair }} /> : null}
            {r}
          </View>
        ))}
      </View>
      {footer ? <Text variant="footnote" color="text-muted" style={{ paddingHorizontal: 32, paddingTop: 6 }}>{footer}</Text> : null}
    </View>
  );
}

export type ListRowProps = {
  title: string;
  subtitle?: string;
  value?: string;
  lead?: ReactNode;
  /** Right side: a chevron (goes somewhere), a tick (chosen), or any control (a Switch). */
  accessory?: "chevron" | "tick" | ReactNode;
  /** The row is one switch: tap anywhere on it. Its title is the switch's name, its subtitle the description. */
  toggle?: { checked: boolean; onChange?: (v: boolean) => void; disabled?: boolean };
  danger?: boolean;
  onPress?: () => void;
  /** Set when the row is a choice (a Radio or Check accessory): the row's spoken name says whether it is chosen. */
  selected?: boolean;
  testID?: string;
};

/** The kit's one switch, drawn for a ListRow toggle (off has a 3:1 edge, as the kit Switch). */
function SwitchMark({ on, disabled }: { on: boolean; disabled?: boolean }) {
  const c = useTheme().colors;
  return <SwitchTrack on={on} disabled={disabled} onColor={c["switch-on"]} offColor={c["fill-2"]} edge={c["control-edge"]} knob={{ backgroundColor: c.knob, boxShadow: kitV3.shadow.knob.replace(/\.5px/g, "0.5px") }} />;
}

/** One row of a ListGroup, at least 48 pt tall. */
export function ListRow({ title, subtitle, value, lead, accessory, toggle, danger, onPress, selected, testID }: ListRowProps) {
  const c = useTheme().colors;
  if (toggle) {
    return (
      <Pressable testID={testID} role="switch" aria-checked={toggle.checked} aria-label={subtitle ? `${title}, ${subtitle}` : title} disabled={toggle.disabled} feedback="row" haptic="selection"
        onPress={() => toggle.onChange?.(!toggle.checked)}
        style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingVertical: 8, paddingHorizontal: 16 }}>
        {lead}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="body-lg">{title}</Text>
          {subtitle ? <Text variant="footnote" color="text-muted">{subtitle}</Text> : null}
        </View>
        <SwitchMark on={toggle.checked} disabled={toggle.disabled} />
      </Pressable>
    );
  }
  const right = accessory === "chevron" ? <Icon name="caret-right" size={17} color={c["control-edge"]} />
    : accessory === "tick" ? <Icon name="check" size={20} color={c["primary-text"]} />
    : accessory;
  const body = (
    <>
      {lead}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="body-lg" color={danger ? "error-text" : "text"}>{title}</Text>
        {subtitle ? <Text variant="footnote" color="text-muted">{subtitle}</Text> : null}
      </View>
      {value ? <Text variant="body-lg" color="text-muted">{value}</Text> : null}
      {right}
    </>
  );
  const style: ViewStyle = { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingVertical: 8, paddingHorizontal: 16 };
  const state = selected === undefined ? (accessory === "tick" ? "chosen" : null) : selected ? "selected" : "not selected";
  const spoken = [title, subtitle, value, state].filter(Boolean).join(", ");
  return onPress ? (
    <Pressable testID={testID} role="button" aria-label={spoken} aria-selected={selected} onPress={onPress} feedback="row" style={style}>{body}</Pressable>
  ) : (
    <View testID={testID} style={style}>{body}</View>
  );
}

/** A radio mark for a ListRow's accessory. */
export function Radio({ on }: { on: boolean }) {
  const c = useTheme().colors;
  return <View accessible role="img" aria-label={on ? "Selected" : "Not selected"} style={{ width: 24, height: 24, borderRadius: 12, borderWidth: on ? 7 : 2, borderColor: on ? c["primary-fill"] : c["control-edge"] }} />;
}

/** A round check mark for a ListRow's accessory. */
export function Check({ on }: { on: boolean }) {
  const c = useTheme().colors;
  return (
    <View accessible role="img" aria-label={on ? "Ticked" : "Not ticked"}
      style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: on ? 0 : 2, borderColor: c["control-edge"], backgroundColor: on ? c["primary-fill"] : "transparent" }}>
      {on ? <Icon name="check" size={15} color={c["on-primary-fill"]} /> : null}
    </View>
  );
}

/* ---------------- nav bar and dock ---------------- */

export type NavBarProps = { title?: string; onBack?: () => void; backLabel?: string; close?: boolean; right?: ReactNode };

/** Room kept on each side of the title. */
const NAV_SIDE = 54;

/** The bar of a pushed screen: back (or close) on the left, a centred title, actions on the right. A long title takes a second line and the bar grows. */
export function NavBar({ title, onBack, backLabel = "Back", close, right }: NavBarProps) {
  // Two sides of the same width keep the title in the middle; with large text its words need that room more.
  const minWidth = useWindowDimensions().fontScale > 1.3 ? 0 : NAV_SIDE;
  const side = { minWidth, flexDirection: "row", alignItems: "center", gap: 8 } as const;
  return (
    <View style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8 }}>
      <View style={side}>
        {onBack ? <GlassButton size={36} icon={close ? "x" : "caret-left"} label={close ? "Close" : backLabel} onPress={onBack} /> : null}
      </View>
      <View pointerEvents="none" style={{ flex: 1, alignItems: "center" }}>
        {title ? <Text variant="headline" heading style={{ textAlign: "center" }}>{title}</Text> : null}
      </View>
      <View style={[side, { justifyContent: "flex-end" }]}>{right}</View>
    </View>
  );
}

/** The bottom action area: the screen's one filled button, a second action and a note. */
export function Dock({ children, note, tabbed, bottomInset = 0 }: { children: ReactNode; note?: string; tabbed?: boolean; bottomInset?: number }) {
  const c = useTheme().colors;
  return (
    <View style={{ paddingTop: 16, paddingHorizontal: tokens.space.gutter, paddingBottom: tabbed ? 12 : Math.max(bottomInset, 34), gap: 8, backgroundColor: c.bg }}>
      {children}
      {note ? <Text variant="footnote" color="text-muted" style={{ textAlign: "center" }}>{note}</Text> : null}
    </View>
  );
}

/* ---------------- empty state with art ---------------- */

export type ArtEmptyStateProps = { art: ArtName; title: string; body?: string; action?: string; onAction?: () => void };

/** The v3 empty state: a drawing from the art set, a title, one line and one button. */
export function ArtEmptyState({ art, title, body, action, onAction }: ArtEmptyStateProps) {
  return (
    <View style={{ alignItems: "center", paddingVertical: 24, paddingHorizontal: 32, gap: 4 }}>
      <View aria-hidden style={{ width: 200, height: 160 }}><SvgXml xml={ART_SVG[art]} width="100%" height="100%" /></View>
      <Text variant="title-3" style={{ marginTop: 12, textAlign: "center" }}>{title}</Text>
      {body ? <Text variant="body" color="text-2" style={{ textAlign: "center" }}>{body}</Text> : null}
      {action && onAction ? <View style={{ marginTop: 12, alignSelf: "stretch" }}><Button full onPress={onAction}>{action}</Button></View> : null}
    </View>
  );
}

export type { IconName };
