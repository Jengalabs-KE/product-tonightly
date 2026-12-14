// Kit v3 parts (prototype v3, approved by Nilay on 13 Dec 2026, plan/19 P4 step 1): the parts v3 adds to the v2 kit.
// Same names and props in packages/ui-native/src/v2/kit3.tsx. Styles: the "kit v3 parts" block at the end of v2.css.
import { useId, type CSSProperties, type ReactNode } from "react";
import { ART_SVG, type ArtName } from "./art";
import { Button, GlassButton, Icon, Tag, Text, type IconName } from "./base";

export { ART_SVG, type ArtName };
export const ART_NAMES = Object.keys(ART_SVG) as ArtName[];

/** What each art file is for (prototype v3, "The art set"). */
export const ART_USE: Record<ArtName, string> = {
  rooftop: "Rooftop bars, sundowners",
  "nyama-choma": "Grills, choma spots",
  "live-music": "Bands, open mics, benga nights",
  "matatu-art": "Bars and markets (lettering and stripes as pattern)",
  brunch: "Cafés, chai, chapati",
  garden: "Garden restaurants",
  "dj-night": "Clubs, DJ sets, late night",
  "cover-jacaranda": "Collection covers (sundowners, dates)",
  "cover-late-night": "Collection covers (after 11pm)",
  "empty-plans": "Plans with nothing yet",
  "empty-search": "Search and map with nothing found",
  "empty-takes": "Takes with nothing yet",
  offline: "No connection",
};

/** A data URI for one art file. The SVGs are the kit's own static drawings, so this is safe to put in <img src>. */
export const artUri = (name: ArtName) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(ART_SVG[name])}`;

export type ArtProps = {
  name: ArtName;
  width?: number | string;
  height?: number | string;
  /** 0 for full-bleed heroes and swipe cards; the kit's 16 px otherwise. */
  radius?: number;
  /** Darken the bottom for white text laid over the art. */
  scrim?: boolean;
  /**
   * Art standing in for a venue photo is labelled "Stand-in art" (prototype v3 choice 1). Pass a label to describe it,
   * or `null` for decorative art (collection covers, empty states).
   */
  label?: string | null;
  topLeft?: ReactNode;
  topRight?: ReactNode;
  /** Laid over the bottom of the art (needs `scrim`). */
  overlay?: ReactNode;
  className?: string;
  style?: CSSProperties;
};

/** One of the Nairobi art files, filling its box. */
export function Art({ name, width = "100%", height, radius, scrim, label = "Stand-in art", topLeft, topRight, overlay, className, style }: ArtProps) {
  return (
    <div className={["art3", className].filter(Boolean).join(" ")} style={{ width, height, borderRadius: radius, ...style }}>
      <img src={artUri(name)} alt={label ?? ""} {...(label ? {} : { "aria-hidden": true })} />
      {scrim ? <div className="scrim" aria-hidden /> : null}
      {topLeft ? <span className="tl">{topLeft}</span> : null}
      {topRight ? <span className="tr">{topRight}</span> : null}
      {overlay ? <div className="ov">{overlay}</div> : null}
    </div>
  );
}

/** The match score (0 to 100) as a small pill. `flat` for a list row; the white pill sits on art. */
export function MatchScore({ value, flat }: { value: number; flat?: boolean }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return <span className={flat ? "match flat" : "match"} aria-label={`${v}% match`}>{v}%</span>;
}

/** The one-line reason under a title (T23). `lead` is the strong part, shown first. */
export function Reason({ lead, rest, lines = 1 }: { lead?: string; rest?: string; lines?: 1 | 2 }) {
  return (
    <span className={["reason", lines === 1 ? "ell" : "clamp-2"].join(" ")} style={{ display: "block" }}>
      {lead ? <b>{lead}</b> : null}
      {lead && rest ? " · " : null}
      {rest}
    </span>
  );
}

export type ArtCardProps = {
  title: string;
  /** Kind · area · price, one line. */
  meta?: string;
  art: ArtName;
  match?: number;
  reason?: { lead?: string; rest?: string };
  /** One tag only (rule kept from v2), top left on the art. A string is drawn as a glass tag, readable on any art. */
  tag?: ReactNode;
  width?: number;
  artHeight?: number;
  onClick?: () => void;
};

/** A place or event card: art with the match score, then name, one meta line and one reason line. */
export function ArtCard({ title, meta, art, match, reason, tag, width = 220, artHeight = 148, onClick }: ArtCardProps) {
  const body = (
    <>
      <Art name={art} height={artHeight} topLeft={typeof tag === "string" ? <Tag kind="glass">{tag}</Tag> : tag} topRight={match != null ? <MatchScore value={match} /> : undefined} />
      <Text variant="headline" as="span" lines={1} className="nm">{title}</Text>
      {meta ? <Text variant="footnote" color="muted" lines={1}>{meta}</Text> : null}
      {reason ? <Reason {...reason} /> : null}
    </>
  );
  return onClick ? (
    <button type="button" className="ac" style={{ width }} onClick={onClick}>{body}</button>
  ) : (
    <div className="ac" style={{ width }}>{body}</div>
  );
}

/* ---------------- inset grouped list ---------------- */

export type IconTileColor = "primary-fill" | "switch-on" | "warning" | "accent" | "error" | "text-muted";

/**
 * Tile colours are the same in light and dark (as iOS settings tiles are), so the white glyph keeps at least 3:1:
 * the dark theme's lighter roles (amber, green, lilac) would drop it under 2:1.
 */
export const ICON_TILE: Record<IconTileColor, string> = {
  "primary-fill": "--color-brand-cobalt",
  "switch-on": "--color-status-switch-on",
  warning: "--color-status-warning",
  accent: "--color-brand-jacaranda",
  error: "--color-status-error",
  "text-muted": "--color-neutral-muted",
};

/** A white glyph on a 30 px rounded tile, leading a list row. */
export function IconTile({ icon, color = "primary-fill" }: { icon: IconName; color?: IconTileColor }) {
  return <span className="itile" aria-hidden style={{ background: `var(${ICON_TILE[color]})` }}><Icon name={icon} size={18} /></span>;
}

export type ListGroupProps = { header?: string; footer?: string; children: ReactNode; /** Rows lead with an IconTile: hairlines start after it. */ lead?: boolean };

/** Inset grouped list (Apple settings style): rows on a card, hairlines between them, a header and a footer. */
export function ListGroup({ header, footer, children, lead }: ListGroupProps) {
  const rows = (Array.isArray(children) ? children : [children]).flat().filter(Boolean) as ReactNode[];
  return (
    <div>
      {header ? <Text variant="footnote" as="p" className="lg3-h">{header}</Text> : null}
      <ul className={lead ? "lg3 lead" : "lg3"}>{rows.map((r, i) => <li key={i}>{r}</li>)}</ul>
      {footer ? <Text variant="footnote" as="p" className="lg3-f">{footer}</Text> : null}
    </div>
  );
}

export type ListRowProps = {
  title: string;
  subtitle?: string;
  /** A muted value on the right ("System", "12"). */
  value?: string;
  lead?: ReactNode;
  /** Right side: a chevron (goes somewhere), a tick (chosen), or any control (a Switch). */
  accessory?: "chevron" | "tick" | ReactNode;
  /** The row is one switch: tap anywhere on it. Its title is the switch's name, its subtitle the description. */
  toggle?: { checked: boolean; onChange?: (v: boolean) => void; disabled?: boolean };
  danger?: boolean;
  onClick?: () => void;
};

/** One row of a ListGroup, at least 48 px tall. */
export function ListRow({ title, subtitle, value, lead, accessory, toggle, danger, onClick }: ListRowProps) {
  const descId = `lr${useId()}`;
  if (toggle) {
    return (
      <button type="button" role="switch" aria-checked={toggle.checked} aria-label={title} aria-describedby={subtitle ? descId : undefined} disabled={toggle.disabled}
        className="li3" onClick={() => toggle.onChange?.(!toggle.checked)}>
        {lead}
        <span className="tt">
          <Text variant="body-lg">{title}</Text>
          {subtitle ? <span id={descId} className="t-footnote c-muted">{subtitle}</span> : null}
        </span>
        <span aria-hidden className={["sw", toggle.checked ? "on" : "", toggle.disabled ? "dis" : ""].filter(Boolean).join(" ")} />
      </button>
    );
  }
  const right = accessory === "chevron" ? <span className="chev" aria-hidden><Icon name="caret-right" size={17} /></span>
    : accessory === "tick" ? <span className="tick"><Icon name="check" size={20} /><span className="sr">, chosen</span></span>
    : accessory;
  const body = (
    <>
      {lead}
      <span className="tt">
        <Text variant="body-lg">{title}</Text>
        {subtitle ? <Text variant="footnote" color="muted">{subtitle}</Text> : null}
      </span>
      {value ? <Text variant="body-lg" className="val">{value}</Text> : null}
      {right}
    </>
  );
  const cls = danger ? "li3 danger" : "li3";
  return onClick ? <button type="button" className={cls} onClick={onClick}>{body}</button> : <div className={cls}>{body}</div>;
}

/** A radio mark for a ListRow's accessory. The row says what it is; this only draws the state. */
export function Radio({ on }: { on: boolean }) {
  return <span className={on ? "rad on" : "rad"} role="img" aria-label={on ? "Selected" : "Not selected"} />;
}

/** A round check mark for a ListRow's accessory. */
export function Check({ on }: { on: boolean }) {
  return <span className={on ? "ck on" : "ck"} role="img" aria-label={on ? "Ticked" : "Not ticked"}>{on ? <Icon name="check" size={15} /> : null}</span>;
}

/* ---------------- nav bar and dock ---------------- */

export type NavBarProps = { title?: string; onBack?: () => void; backLabel?: string; /** A close (x) instead of a back chevron, for sheets and flows. */ close?: boolean; right?: ReactNode };

/** The bar of a pushed screen: back (or close) on the left, a centred title, actions on the right. */
export function NavBar({ title, onBack, backLabel = "Back", close, right }: NavBarProps) {
  return (
    <div className="nb3">
      {onBack ? <GlassButton small icon={close ? "x" : "caret-left"} label={close ? "Close" : backLabel} onClick={onBack} /> : null}
      {title ? <Text variant="headline" as="h1" lines={1} className="ttl">{title}</Text> : null}
      <span className="sp" />
      {right}
    </div>
  );
}

/** The bottom action area: the screen's one filled button, a second action and a note. */
export function Dock({ children, note, tabbed }: { children: ReactNode; note?: string; tabbed?: boolean }) {
  return (
    <div className={tabbed ? "dock tabbed" : "dock"}>
      {children}
      {note ? <Text variant="footnote" as="p" className="note">{note}</Text> : null}
    </div>
  );
}

/* ---------------- empty state with art ---------------- */

export type ArtEmptyStateProps = { art: Extract<ArtName, "empty-plans" | "empty-search" | "empty-takes" | "offline"> | ArtName; title: string; body?: string; action?: string; onAction?: () => void };

/** The v3 empty state: a drawing from the art set, a title, one line and one button. */
export function ArtEmptyState({ art, title, body, action, onAction }: ArtEmptyStateProps) {
  return (
    <div className="empty">
      <img className="eart" src={artUri(art)} alt="" aria-hidden />
      <Text variant="title-3" as="h3">{title}</Text>
      {body ? <Text variant="body" color="2" as="p">{body}</Text> : null}
      {action && onAction ? <div style={{ marginTop: 8, width: "100%" }}><Button full onClick={onAction}>{action}</Button></div> : null}
    </div>
  );
}

export type { IconName };
