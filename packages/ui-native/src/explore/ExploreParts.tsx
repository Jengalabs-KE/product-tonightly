// The shared Explore parts (pex40): the time switch, the kind chips, the why line, the why sheet and the source line.
// Same names and props as @tonightly/ui-web, with onPress instead of onClick. Words and rules: docs/product/20-explore-and-things-to-do.md.
import { Linking, Pressable, ScrollView, View } from "react-native";
import { useTheme } from "../theme";
import { Chip } from "../components/Chip";
import { Sheet } from "../components/Sheet";
import { Button } from "../components/Button";
import { Toggle } from "../components/Misc";
import { Text } from "../components/Text";
import {
  EXPLORE_KINDS, EXPLORE_WINDOWS, MAX_CARD_REASONS, PERSONALISATION_HELP, PERSONALISATION_LABEL, safeHref, shownReasons, sourceText,
  type ExploreKind, type ExploreReason, type ExploreSource, type ExploreWindow,
} from "./model";
import { TAP_MIN, slopFor } from "./tap";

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
  const c = useTheme().colors;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 2 }}>
      <View role="radiogroup" aria-label={label} style={{ flexDirection: "row", gap: 8 }}>
        {EXPLORE_WINDOWS.map((w) => {
          const on = w.value === value;
          const text = w.value === "day" && dayLabel && on ? dayLabel : w.label;
          return (
            <Pressable key={w.value} role="radio" aria-checked={on} aria-label={`${text}. ${w.means}`}
              onPress={() => (w.value === "day" && onPickDay ? onPickDay() : onChange(w.value))}
              style={({ pressed }) => [{
                minHeight: TAP_MIN, minWidth: TAP_MIN, paddingHorizontal: 16, borderRadius: 999, alignItems: "center", justifyContent: "center",
                backgroundColor: on ? c.primary : c.surface, borderWidth: 1, borderColor: on ? "transparent" : c.line,
              }, pressed && { opacity: 0.85 }]}>
              <Text variant="label" color="inherit" weight={700} style={{ color: on ? c["on-primary"] : c.text }}>{text}</Text>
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
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 2 }}>
      <View role="group" aria-label={label} style={{ flexDirection: "row", gap: 8 }}>
        <Chip selected={value.length === 0} onPress={() => onChange([])}>All kinds</Chip>
        {kinds.map((k) => (
          <Chip key={k.id} selected={value.includes(k.id)} onPress={() => toggle(k.id)}>{k.label}</Chip>
        ))}
      </View>
    </ScrollView>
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
          <View aria-hidden style={{ width: 5, height: 5, borderRadius: 3, marginTop: 7, backgroundColor: c["primary-text"] }} />
          <Text variant="caption" color="text-2" style={{ flex: 1 }}>{r.text}</Text>
        </View>
      ))}
      {onWhy ? (
        <Pressable role="button" aria-label="Why this?" onPress={onWhy} hitSlop={slopFor(WHY_VISIBLE)}
          style={{ minHeight: WHY_VISIBLE, alignSelf: "flex-start", justifyContent: "center" }}>
          <Text variant="caption" color="primary" weight={700}>Why this?</Text>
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
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8 }}>
      <Text variant="caption" color="muted">{sourceText(source, checked)}</Text>
      {href ? (
        <Pressable role="link" aria-label={`Open source: ${source}`} onPress={() => { Linking.openURL(href).catch(() => undefined); }} hitSlop={{ ...slopFor(LINK_VISIBLE), left: 8, right: 8 }}
          style={{ minHeight: LINK_VISIBLE, justifyContent: "center" }}>
          <Text variant="caption" color="primary" weight={700}>Open source</Text>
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
      <View style={{ gap: 18 }}>
        <View style={{ gap: 8 }}>
          {shown.length === 0 ? <Text variant="body" color="text-2">Nothing special: it fits what you picked.</Text> : null}
          {shown.map((r, i) => (
            <View key={`${r.code ?? r.text}-${i}`} style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
              <View aria-hidden style={{ width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: c["primary-text"] }} />
              <Text variant="body" style={{ flex: 1 }}>{r.text}</Text>
            </View>
          ))}
        </View>
        {sources.length > 0 ? (
          <View style={{ gap: 8 }}>
            <Text variant="overline" color="muted">Where this comes from</Text>
            {sources.map((s, i) => <ExploreSourceLine key={`${s.name}-${i}`} source={s.name} checked={s.checked} href={s.href} />)}
          </View>
        ) : null}
        {onPersonalisedChange && shared === false ? (
          <Toggle checked={personalised} onChange={onPersonalisedChange} label={personalisationLabel} description={personalisationHelp} />
        ) : null}
        {onNotForMe ? <Button variant="secondary" onPress={() => { onNotForMe(); onClose(); }}>Not for me</Button> : null}
      </View>
    </Sheet>
  );
}
