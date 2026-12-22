// The shared Explore parts (pex40, moved onto the v2 kit by pui30): the time switch, the kind chips, the why line,
// the why sheet and the source line. Same names and props as @tonightly/ui-web, with onPress instead of onClick.
// Words and rules: docs/product/20-explore-and-things-to-do.md. Built from v2 kit parts and v2 theme roles only:
// no colour, size or font of its own.
import { Linking, ScrollView, View } from "react-native";
import { Pressable } from "../v2/press";
import { Button, Text } from "../v2/base";
import { Chip, ChipRow, Switch } from "../v2/controls";
import { useHaptics } from "../v2/haptics";
import { Sheet } from "../v2/structure";
import { useTheme } from "../v2/theme";
import { tokens } from "../v2/tokens";
import {
  EXPLORE_KINDS, MAX_CARD_REASONS, PERSONALISATION_HELP, PERSONALISATION_LABEL, safeHref, shownReasons, shownWindows, sourceText,
  type ExploreKind, type ExploreReason, type ExploreSource, type ExploreWindow,
} from "./model";
import { TAP_MIN, slopFor } from "./tap";

const space = tokens.space;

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
  const c = useTheme().colors;
  const play = useHaptics();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.gutter }}>
      <View role="radiogroup" aria-label={label} style={{ flexDirection: "row", gap: space[2] }}>
        {shownWindows(windows).map((w) => {
          const on = w.value === value;
          const text = w.value === "day" && dayLabel && on ? dayLabel : w.label;
          const fg = on ? c.bg : c.text;
          return (
            <Pressable key={w.value} role="radio" aria-checked={on} aria-label={`${text}. ${w.means}`}
              onPress={() => { play("selection"); if (w.value === "day" && onPickDay) onPickDay(); else onChange(w.value); }}
              style={{ minHeight: TAP_MIN, minWidth: TAP_MIN, justifyContent: "center", alignSelf: "flex-start" }}>
              <View style={{ height: 34, borderRadius: tokens.radius.pill, paddingHorizontal: 14, justifyContent: "center", backgroundColor: on ? c.text : c.fill }}>
                <Text variant="body" color="inherit" weight={on ? 600 : undefined} style={{ color: fg }}>{text}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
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

const WHY_VISIBLE = 20;

/** At most two short reasons, then "Why this?". */
export function WhyLine({ reasons, onWhy, shared, personalised, locationOn }: WhyLineProps) {
  const c = useTheme().colors;
  const shown = shownReasons(reasons, { shared, personalised, locationOn }).slice(0, MAX_CARD_REASONS);
  return (
    <View style={{ gap: 2 }}>
      {shown.map((r, i) => (
        <View key={`${r.code ?? r.text}-${i}`} style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}>
          <View aria-hidden style={{ width: 5, height: 5, borderRadius: tokens.radius.pill, marginTop: 6, backgroundColor: c["primary-text"] }} />
          <Text variant="caption" color="text-2" style={{ flex: 1 }}>{r.text}</Text>
        </View>
      ))}
      {onWhy ? (
        <Pressable role="button" aria-label="Why this?" onPress={onWhy} hitSlop={slopFor(WHY_VISIBLE)}
          style={{ minHeight: WHY_VISIBLE, alignSelf: "flex-start", justifyContent: "center" }}>
          <Text variant="caption" color="primary-text" weight={600}>Why this?</Text>
        </Pressable>
      ) : null}
    </View>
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

const LINK_VISIBLE = 18;

/** "Found on [source], checked 2h ago", with a link out. */
export function ExploreSourceLine({ source, checked, href: rawHref }: ExploreSourceLineProps) {
  const href = safeHref(rawHref);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space[2] }}>
      <Text variant="caption" color="text-muted">{sourceText(source, checked)}</Text>
      {href ? (
        <Pressable role="link" aria-label={`Open source: ${source}`} onPress={() => { Linking.openURL(href).catch(() => undefined); }} hitSlop={{ ...slopFor(LINK_VISIBLE), left: 8, right: 8 }}
          style={{ minHeight: LINK_VISIBLE, justifyContent: "center" }}>
          <Text variant="caption" color="primary-text" weight={600}>Open source</Text>
        </Pressable>
      ) : null}
    </View>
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
  const c = useTheme().colors;
  const shown = shownReasons(reasons, { shared, personalised, locationOn });
  return (
    <Sheet open={open} title="Why this?" onClose={onClose} inline={inline}>
      <View style={{ gap: space[4], paddingHorizontal: space.gutter, paddingTop: space[2], paddingBottom: space[2] }}>
        <View style={{ gap: space[2] }}>
          {shown.length === 0 ? <Text variant="body" color="text-2">Nothing special: it fits what you picked.</Text> : null}
          {shown.map((r, i) => (
            <View key={`${r.code ?? r.text}-${i}`} style={{ flexDirection: "row", gap: space[2], alignItems: "flex-start" }}>
              <View aria-hidden style={{ width: 6, height: 6, borderRadius: tokens.radius.pill, marginTop: 7, backgroundColor: c["primary-text"] }} />
              <Text variant="body" style={{ flex: 1 }}>{r.text}</Text>
            </View>
          ))}
        </View>
        {sources.length > 0 ? (
          <View style={{ gap: space[2] }}>
            <Text variant="overline" color="text-muted">Where this comes from</Text>
            {sources.map((s, i) => <ExploreSourceLine key={`${s.name}-${i}`} source={s.name} checked={s.checked} href={s.href} />)}
          </View>
        ) : null}
        {onPersonalisedChange && shared === false ? (
          <Switch checked={personalised} onChange={onPersonalisedChange} label={personalisationLabel} description={personalisationHelp} />
        ) : null}
        {onNotForMe ? <Button kind="tinted" onPress={() => { onNotForMe(); onClose(); }}>Not for me</Button> : null}
      </View>
    </Sheet>
  );
}
