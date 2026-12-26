import { Icon, IconButton, radius, space, TAP, Text, useTheme, type IconName } from "../me/kit";
import type { ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";
import { gutterFor, Screen } from "@/src/shell/Screen";
import { Pressable, tileColumns } from "@/src/ui";
import { ALLERGENS } from "./model";

/** Back, four progress bars, Skip (prototype `obHead`). */
export function StepHeader({ step, onBack, onSkip }: { step: 1 | 2 | 3 | 4; onBack?: () => void; onSkip: () => void }) {
  const c = useTheme().colors;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[3], minHeight: TAP }}>
      {onBack ? <IconButton icon="caret-left" label="Back" onPress={onBack} /> : <View style={{ width: TAP }} />}
      <View role="progressbar" aria-label={`Step ${step} of 4`} aria-valuemin={1} aria-valuemax={4} aria-valuenow={step} style={{ flex: 1, flexDirection: "row", gap: space[1] }}>
        {[1, 2, 3, 4].map((i) => (
          <View key={i} style={{ flex: 1, height: space[1], borderRadius: radius.pill, backgroundColor: i <= step ? c.primary : c["fill-2"] }} />
        ))}
      </View>
      <Pressable role="button" feedback="dim" onPress={onSkip} hitSlop={space[3]} style={{ minWidth: TAP, minHeight: TAP, justifyContent: "center", alignItems: "flex-end" }} testID="onboarding-skip">
        <Text variant="label" color="primary">Skip</Text>
      </Pressable>
    </View>
  );
}

/** A step page: header, title, lead line, body, and the sticky Next bar. */
export function StepPage({ step, title, lead, onBack, onSkip, bottom, children, testID }: {
  step: 1 | 2 | 3 | 4;
  title: string;
  lead: string;
  onBack?: () => void;
  onSkip: () => void;
  bottom: ReactNode;
  children: ReactNode;
  testID?: string;
}) {
  return (
    <Screen bottom={bottom} testID={testID}>
      <StepHeader step={step} onBack={onBack} onSkip={onSkip} />
      <Text variant="title-1" heading style={{ marginTop: space[3] }}>{title}</Text>
      <Text variant="body-lg" color="text-2" style={{ marginTop: space[1] }}>{lead}</Text>
      <View style={{ marginTop: space[6] }}>{children}</View>
    </Screen>
  );
}

export function SectionLabel({ children }: { children: string }) {
  return <Text variant="footnote" color="muted" weight={600} style={{ marginTop: space[6], marginBottom: space[3] }}>{children}</Text>;
}

/** A tappable row card with an icon tile and a radio mark (persona). The selected card takes the soft tint and a ring. */
export function ChoiceCard({ title, detail, icon, tone, selected, onPress, testID }: {
  title: string;
  detail: string;
  icon: IconName;
  tone: "primary" | "secondary" | "accent" | "success";
  selected: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const c = useTheme().colors;
  // One calm tile colour for every choice: the soft tint, or a neutral fill for the quiet option.
  const bg = tone === "secondary" ? c.fill : c["primary-soft"];
  const fg = tone === "secondary" ? c["text-2"] : c["primary-text"];
  return (
    <Pressable role="radio" aria-checked={selected} aria-label={`${title}. ${detail}`} feedback="dim" haptic={selected ? undefined : "selection"} onPress={onPress} testID={testID}
      style={{ flexDirection: "row", alignItems: "center", gap: space[3], padding: space[4], minHeight: TAP, borderRadius: radius.lg,
        backgroundColor: selected ? c["primary-soft"] : c.card, borderWidth: selected ? 2 : 0.5, borderColor: selected ? c.primary : c.hair }}>
      <View style={{ width: space[12], height: space[12], borderRadius: radius.md, backgroundColor: selected ? c.card : bg, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={24} weight="fill" color={fg} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="headline">{title}</Text>
        <Text variant="footnote" color="muted" style={{ marginTop: space[0] }}>{detail}</Text>
      </View>
      <View style={{ width: space[6], height: space[6], borderRadius: radius.pill, alignItems: "center", justifyContent: "center",
        backgroundColor: selected ? c.primary : "transparent", borderWidth: selected ? 0 : 2, borderColor: c["text-muted"] }}>
        {selected ? <Icon name="check" size={14} weight="bold" color={c["on-primary"]} /> : null}
      </View>
    </Pressable>
  );
}

/** Allergen tile: three to a row; selected tiles turn the error tone, with a word, not colour alone. */
export function AllergenTile({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const c = useTheme().colors;
  const win = useWindowDimensions();
  const columns = tileColumns(ALLERGENS.map((a) => a.label), win.width - gutterFor(win.width) * 2, win.fontScale, 12);
  return (
    <Pressable role="checkbox" aria-checked={selected} aria-label={label} haptic="selection" onPress={onPress} testID={`allergen-${label}`}
      style={{ flexBasis: columns === 3 ? "30%" : columns === 2 ? "45%" : "100%", flexGrow: 1, minHeight: TAP, alignItems: "center", gap: space[1], paddingVertical: space[3], paddingHorizontal: space[1], borderRadius: radius.lg,
        backgroundColor: selected ? c.fill : c.card, borderWidth: selected ? 2 : 0.5, borderColor: selected ? c.error : c.hair }}>
      <Icon name={selected ? "warning-circle" : "plus"} size={24} weight={selected ? "fill" : "regular"} color={selected ? c.error : c["text-2"]} />
      <Text variant="label">{label}</Text>
      {selected ? <Text variant="caption" color="error" weight={600}>Allergic</Text> : null}
    </Pressable>
  );
}

/** An unticked box with its words (C-SEN needs a separate tick). */
export function Checkbox({ checked, onChange, label, testID }: { checked: boolean; onChange: (v: boolean) => void; label: string; testID?: string }) {
  const c = useTheme().colors;
  return (
    <Pressable role="checkbox" aria-checked={checked} aria-label={label} feedback="dim" haptic="selection" onPress={() => onChange(!checked)} testID={testID}
      style={{ flexDirection: "row", gap: space[3], alignItems: "flex-start", minHeight: TAP, paddingVertical: space[1] }}>
      <View style={{ width: space[6], height: space[6], borderRadius: radius.xs, marginTop: space[0], alignItems: "center", justifyContent: "center",
        backgroundColor: checked ? c.primary : c.card, borderWidth: 2, borderColor: checked ? c.primary : c["text-muted"] }}>
        {checked ? <Icon name="check" size={14} weight="bold" color={c["on-primary"]} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="label">{label}</Text>
      </View>
    </Pressable>
  );
}
