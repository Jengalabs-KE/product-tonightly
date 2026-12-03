// The shared Explore parts (pex40): the time switch, the kind chips, the why line, the why sheet and the source line.
// Same names and props as @tonightly/ui-native. Words and rules: docs/product/20-explore-and-things-to-do.md.
// Styled with the kit's classes and CSS variables only; no new colours.
import type { CSSProperties } from "react";
import { Chip } from "../components/Chip";
import { Sheet } from "../components/Sheet";
import { Button } from "../components/Button";
import { Toggle } from "../components/Misc";
import { Text } from "../components/Text";
import {
<<<<<<< HEAD
  EXPLORE_KINDS, EXPLORE_WINDOWS, MAX_CARD_REASONS, PERSONALISATION_HELP, PERSONALISATION_LABEL, safeHref, shownReasons, sourceText,
=======
  EXPLORE_KINDS, EXPLORE_WINDOWS, MAX_CARD_REASONS, PERSONALISATION_HELP, PERSONALISATION_LABEL, shownReasons, sourceText,
>>>>>>> origin/main
  type ExploreKind, type ExploreReason, type ExploreSource, type ExploreWindow,
} from "./model";

/** The smallest tap target, in px (kit rule: controls 40 or more, small ones padded out to 44). */
export const TAP_MIN = 44;

/** A small link-like button: the text is small, the tap area is 44 tall, the layout takes only the text's height. */
const linkStyle: CSSProperties = {
  display: "inline-flex", alignItems: "center", minHeight: TAP_MIN, margin: "-0.8125rem 0", padding: 0, border: 0, background: "none",
  color: "var(--primary-text)", font: "700 0.8125rem/1.2 var(--font-body)", cursor: "pointer", textDecoration: "none",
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
};

/** Now, Today, Tonight, Tomorrow, This weekend, Pick a day. One is always chosen. */
export function TimeSwitch({ value, onChange, dayLabel, onPickDay, label = "When" }: TimeSwitchProps) {
  return (
    <div role="radiogroup" aria-label={label} style={{ display: "flex", gap: "0.5rem", overflowX: "auto", scrollbarWidth: "none", padding: "0.125rem" }}>
      {EXPLORE_WINDOWS.map((w) => {
        const on = w.value === value;
        const text = w.value === "day" && dayLabel && on ? dayLabel : w.label;
        return (
          <button key={w.value} type="button" role="radio" aria-checked={on} aria-label={`${text}. ${w.means}`} className="tn-focus"
            onClick={() => (w.value === "day" && onPickDay ? onPickDay() : onChange(w.value))}
            style={{
              minHeight: TAP_MIN, padding: "0 1rem", borderRadius: "var(--radius-pill)", border: 0, flex: "none", whiteSpace: "nowrap", cursor: "pointer",
              background: on ? "var(--primary)" : "var(--surface)", color: on ? "var(--on-primary)" : "var(--text)",
              boxShadow: on ? "none" : "inset 0 0 0 1px var(--line)", font: "700 0.875rem/1.2 var(--font-body)",
            }}>
            {text}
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
    <div className="tn-chips tn-chips-scroll" role="group" aria-label={label}>
      <Chip selected={value.length === 0} onClick={() => onChange([])}>All kinds</Chip>
      {kinds.map((k) => (
        <Chip key={k.id} selected={value.includes(k.id)} onClick={() => toggle(k.id)}>{k.label}</Chip>
      ))}
    </div>
  );
}

// ---------- the why line ----------

export type WhyLineProps = {
  reasons: ReadonlyArray<ExploreReason>;
  /** Opens the why sheet. Without it, the "Why this?" link is not drawn. */
  onWhy?: () => void;
<<<<<<< HEAD
  /** On a shared screen (a plan, a shared link, a group vote) personal reasons never show. Left out, it counts as shared. */
  shared?: boolean;
  /** Personal reasons show only when this is true and the screen is not shared. Left out, it counts as off. */
  personalised?: boolean;
  /** The location consent. It alone decides "9 minutes from you" (not on a shared screen). Left out, it counts as off. */
  locationOn?: boolean;
=======
  /** On a shared screen (a plan, a shared link, a group vote) personal reasons never show. */
  shared?: boolean;
  /** With personalisation off, personal reasons never show. */
  personalised?: boolean;
>>>>>>> origin/main
};

const dot: CSSProperties = { flex: "none", width: 5, height: 5, borderRadius: "50%", marginTop: "0.5rem", background: "var(--primary-text)" };

/** At most two short reasons, then "Why this?". */
<<<<<<< HEAD
export function WhyLine({ reasons, onWhy, shared, personalised, locationOn }: WhyLineProps) {
  const shown = shownReasons(reasons, { shared, personalised, locationOn }).slice(0, MAX_CARD_REASONS);
=======
export function WhyLine({ reasons, onWhy, shared, personalised }: WhyLineProps) {
  const shown = shownReasons(reasons, { shared, personalised }).slice(0, MAX_CARD_REASONS);
>>>>>>> origin/main
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.125rem", alignItems: "flex-start" }}>
      {shown.map((r, i) => (
        <div key={`${r.code ?? r.text}-${i}`} style={{ display: "flex", gap: "0.375rem", alignItems: "flex-start" }}>
          <span aria-hidden style={dot} />
          <Text variant="caption" color="text-2">{r.text}</Text>
        </div>
      ))}
      {onWhy ? (
        <button type="button" className="tn-focus" style={linkStyle} onClick={onWhy}>Why this?</button>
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
<<<<<<< HEAD
export function ExploreSourceLine({ source, checked, href: rawHref }: ExploreSourceLineProps) {
  const href = safeHref(rawHref);
=======
export function ExploreSourceLine({ source, checked, href }: ExploreSourceLineProps) {
>>>>>>> origin/main
  return (
    <span style={{ display: "inline-flex", flexWrap: "wrap", alignItems: "center", columnGap: "0.5rem" }}>
      <Text variant="caption" color="muted">{sourceText(source, checked)}</Text>
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className="tn-focus" style={linkStyle}>
          Open source<span className="tn-sr"> ({source}, opens in a new tab)</span>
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
<<<<<<< HEAD
  /** Left out, it counts as shared: no personal reason and no switch. */
  shared?: boolean;
  /** The location consent. It alone decides "9 minutes from you" (not on a shared screen). Left out, it counts as off. */
  locationOn?: boolean;
=======
  shared?: boolean;
>>>>>>> origin/main
  /** Draw in place, for the gallery. */
  inline?: boolean;
};

/** Every reason, each source with its link and check time, "Not for me", and the personalisation switch. */
export function WhySheet({
<<<<<<< HEAD
  open, onClose, reasons, sources, onNotForMe, personalised, onPersonalisedChange, shared, locationOn, inline,
  personalisationLabel = PERSONALISATION_LABEL, personalisationHelp = PERSONALISATION_HELP,
}: WhySheetProps) {
  const shown = shownReasons(reasons, { shared, personalised, locationOn });
=======
  open, onClose, reasons, sources, onNotForMe, personalised, onPersonalisedChange, shared, inline,
  personalisationLabel = PERSONALISATION_LABEL, personalisationHelp = PERSONALISATION_HELP,
}: WhySheetProps) {
  const shown = shownReasons(reasons, { shared, personalised });
>>>>>>> origin/main
  return (
    <Sheet open={open} title="Why this?" onClose={onClose} inline={inline}>
      <div style={{ display: "flex", flexDirection: "column", gap: "1.125rem" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
          {shown.length === 0 ? <Text variant="body" color="text-2">Nothing special: it fits what you picked.</Text> : null}
          {shown.map((r, i) => (
            <div key={`${r.code ?? r.text}-${i}`} style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start" }}>
              <span aria-hidden style={{ ...dot, width: 6, height: 6, marginTop: "0.625rem" }} />
              <Text variant="body">{r.text}</Text>
            </div>
          ))}
        </div>
        {sources.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            <Text variant="overline" color="muted">Where this comes from</Text>
            {sources.map((s, i) => <ExploreSourceLine key={`${s.name}-${i}`} source={s.name} checked={s.checked} href={s.href} />)}
          </div>
        ) : null}
<<<<<<< HEAD
        {onPersonalisedChange && shared === false ? (
          <Toggle checked={personalised} onChange={onPersonalisedChange} label={personalisationLabel} description={personalisationHelp} />
        ) : null}
=======
        <Toggle checked={personalised} onChange={onPersonalisedChange} label={personalisationLabel} description={personalisationHelp} />
>>>>>>> origin/main
        {onNotForMe ? <Button variant="secondary" onClick={() => { onNotForMe(); onClose(); }}>Not for me</Button> : null}
      </div>
    </Sheet>
  );
}
