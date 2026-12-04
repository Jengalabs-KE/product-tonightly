// The shared Explore parts (pex40, moved onto the v2 kit by pui30): the time switch, the kind chips, the why line,
// the why sheet and the source line. Same names and props as @tonightly/ui-native.
// Words and rules: docs/product/20-explore-and-things-to-do.md.
// Built from v2 kit parts, v2 classes and v2 CSS variables only: no colour, size or font of its own.
// Load "@tonightly/ui-web/v2.css" and mount these inside the v2 ThemeProvider.
import type { CSSProperties } from "react";
import { Button, Text } from "../v2/base";
import { Chip, ChipRow, Switch } from "../v2/controls";
import { Sheet } from "../v2/structure";
import {
  EXPLORE_KINDS, MAX_CARD_REASONS, PERSONALISATION_HELP, PERSONALISATION_LABEL, safeHref, shownReasons, shownWindows, sourceText,
  type ExploreKind, type ExploreReason, type ExploreSource, type ExploreWindow,
} from "./model";

/** The smallest tap target, in px (kit rule: controls 44; small ones are padded out to 44). */
export const TAP_MIN = 44;

/** A small link-like button: the text is small, the tap area is 44 tall, the layout takes only the text's height. */
const linkStyle: CSSProperties = {
  display: "inline-flex", alignItems: "center", minHeight: "var(--space-cell-min)", margin: "-14px 0", padding: 0, border: 0, background: "none",
  color: "var(--primary-text)", cursor: "pointer", textDecoration: "none",
};

// ---------- the time switch ----------

export type TimeSwitchProps = {
  value: ExploreWindow;
  onChange: (value: ExploreWindow) => void;
  /** The picked day, such as "Sat 5 Dec". Shown on the last option once a day is picked. */
  dayLabel?: string;
  /** Opens the day picker. Without it, the last option just selects "day". */
  onPickDay?: () => void;
  label?: string;
  /**
   * Which pills to draw, so a screen can show fewer than six (the talked-about page shows "now", "tonight" and
   * "weekend"). They keep the spec's order. Left out, or naming none the switch knows, all six show.
   */
  windows?: ReadonlyArray<ExploreWindow>;
};

/**
 * Now, Today, Tonight, Tomorrow, This weekend, Pick a day, or the `windows` a screen asks for. One is always
 * chosen, as a radio group; each pill has the v2 chip's look (ink when chosen, fill when not).
 */
export function TimeSwitch({ value, onChange, dayLabel, onPickDay, label = "When", windows }: TimeSwitchProps) {
  return (
    <div role="radiogroup" aria-label={label} className="chips">
      {shownWindows(windows).map((w) => {
        const on = w.value === value;
        const text = w.value === "day" && dayLabel && on ? dayLabel : w.label;
        return (
          <button key={w.value} type="button" role="radio" aria-checked={on} aria-label={`${text}. ${w.means}`} className={on ? "chip on" : "chip"}
            onClick={() => (w.value === "day" && onPickDay ? onPickDay() : onChange(w.value))}>
            <span>{text}</span>
          </button>
        );
      })}
    </div>
  );
}

// ---------- the kind chips ----------

export type KindChipsProps = {
  /** The chosen kind ids. Empty means every kind. */
  value: string[];
  onChange: (value: string[]) => void;
  /** Defaults to the ten kinds of the spec. */
  kinds?: ReadonlyArray<ExploreKind>;
  label?: string;
};

/** "All kinds" plus one chip per kind. Several kinds can be on at once; a tap on a chosen kind turns it off. */
export function KindChips({ value, onChange, kinds = EXPLORE_KINDS, label = "Kinds" }: KindChipsProps) {
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((k) => k !== id) : [...value, id]);
  return (
    <ChipRow scroll label={label}>
      <Chip selected={value.length === 0} onPress={() => onChange([])}>All kinds</Chip>
      {kinds.map((k) => (
        <Chip key={k.id} selected={value.includes(k.id)} onPress={() => toggle(k.id)}>{k.label}</Chip>
      ))}
    </ChipRow>
  );
}

// ---------- the why line ----------

export type WhyLineProps = {
  reasons: ReadonlyArray<ExploreReason>;
  /** Opens the why sheet. Without it, the "Why this?" link is not drawn. */
  onWhy?: () => void;
  /** On a shared screen (a plan, a shared link, a group vote) personal reasons never show. Left out, it counts as shared. */
  shared?: boolean;
  /** Personal reasons show only when this is true and the screen is not shared. Left out, it counts as off. */
  personalised?: boolean;
  /** The location consent. It alone decides "9 minutes from you" (not on a shared screen). Left out, it counts as off. */
  locationOn?: boolean;
};

const dot: CSSProperties = { flex: "none", width: 5, height: 5, borderRadius: "var(--radius-pill)", marginTop: 6, background: "var(--primary-text)" };

/** At most two short reasons, then "Why this?". */
export function WhyLine({ reasons, onWhy, shared, personalised, locationOn }: WhyLineProps) {
  const shown = shownReasons(reasons, { shared, personalised, locationOn }).slice(0, MAX_CARD_REASONS);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2, alignItems: "flex-start" }}>
      {shown.map((r, i) => (
        <div key={`${r.code ?? r.text}-${i}`} style={{ display: "flex", gap: 6, alignItems: "flex-start" }}>
          <span aria-hidden style={dot} />
          <Text variant="caption" color="2">{r.text}</Text>
        </div>
      ))}
      {onWhy ? (
        <button type="button" className="t-caption w-600" style={linkStyle} onClick={onWhy}>Why this?</button>
      ) : null}
    </div>
  );
}

// ---------- the source line ----------

export type ExploreSourceLineProps = {
  source: string;
  /** How long ago it was checked, such as "2h ago". Left out when unknown. */
  checked?: string;
  /** Where the source lives. Gives the "Open source" link. */
  href?: string;
};

/** "Found on [source], checked 2h ago", with a link out. */
export function ExploreSourceLine({ source, checked, href: rawHref }: ExploreSourceLineProps) {
  const href = safeHref(rawHref);
  return (
    <span style={{ display: "inline-flex", flexWrap: "wrap", alignItems: "center", columnGap: "var(--space-2)" }}>
      <Text variant="caption" color="muted">{sourceText(source, checked)}</Text>
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className="t-caption w-600" style={linkStyle}>
          Open source<span className="sr"> ({source}, opens in a new tab)</span>
        </a>
      ) : null}
    </span>
  );
}

// ---------- the why sheet ----------

export type WhySheetProps = {
  open: boolean;
  onClose: () => void;
  /** Every reason the card has. */
  reasons: ReadonlyArray<ExploreReason>;
  /** Every source, each with its link and check time. */
  sources: ReadonlyArray<ExploreSource>;
  /** Hides the item for this person. The sheet closes after it. */
  onNotForMe?: () => void;
  /** The personalisation switch. */
  personalised: boolean;
  onPersonalisedChange?: (on: boolean) => void;
  /** The approved words for the switch (D7). A plain placeholder until then. */
  personalisationLabel?: string;
  personalisationHelp?: string;
  /** Left out, it counts as shared: no personal reason and no switch. */
  shared?: boolean;
  /** The location consent. It alone decides "9 minutes from you" (not on a shared screen). Left out, it counts as off. */
  locationOn?: boolean;
  /** Draw in place, for the gallery. */
  inline?: boolean;
};

/** Every reason, each source with its link and check time, "Not for me", and the personalisation switch. */
export function WhySheet({
  open, onClose, reasons, sources, onNotForMe, personalised, onPersonalisedChange, shared, locationOn, inline,
  personalisationLabel = PERSONALISATION_LABEL, personalisationHelp = PERSONALISATION_HELP,
}: WhySheetProps) {
  const shown = shownReasons(reasons, { shared, personalised, locationOn });
  return (
    <Sheet open={open} title="Why this?" onClose={onClose} inline={inline}>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)", padding: "var(--space-2) var(--space-gutter)" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
          {shown.length === 0 ? <Text variant="body" color="2">Nothing special: it fits what you picked.</Text> : null}
          {shown.map((r, i) => (
            <div key={`${r.code ?? r.text}-${i}`} style={{ display: "flex", gap: "var(--space-2)", alignItems: "flex-start" }}>
              <span aria-hidden style={{ ...dot, width: 6, height: 6, marginTop: 7 }} />
              <Text variant="body">{r.text}</Text>
            </div>
          ))}
        </div>
        {sources.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            <Text variant="overline" color="muted">Where this comes from</Text>
            {sources.map((s, i) => <ExploreSourceLine key={`${s.name}-${i}`} source={s.name} checked={s.checked} href={s.href} />)}
          </div>
        ) : null}
        {onPersonalisedChange && shared === false ? (
          <Switch checked={personalised} onChange={onPersonalisedChange} label={personalisationLabel} description={personalisationHelp} />
        ) : null}
        {onNotForMe ? <Button kind="tinted" onClick={() => { onNotForMe(); onClose(); }}>Not for me</Button> : null}
      </div>
    </Sheet>
  );
}
