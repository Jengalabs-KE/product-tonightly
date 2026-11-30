import { Button, Icon, IconButton, Text, useTheme, type IconName } from "@tonightly/ui-native";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Screen } from "@/src/shell/Screen";
import type { ConsentWords } from "./consents";

/** Back, four progress bars, Skip (prototype `obHead`). */
export function StepHeader({ step, onBack, onSkip }: { step: 1 | 2 | 3 | 4; onBack?: () => void; onSkip: () => void }) {
  const c = useTheme().colors;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 44 }}>
      {onBack ? <IconButton icon="caret-left" label="Back" onPress={onBack} /> : <View style={{ width: 40 }} />}
      <View role="progressbar" aria-label={`Step ${step} of 4`} aria-valuemin={1} aria-valuemax={4} aria-valuenow={step} style={{ flex: 1, flexDirection: "row", gap: 6 }}>
        {[1, 2, 3, 4].map((i) => (
          <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? c.primary : c.line }} />
        ))}
      </View>
      <Pressable role="button" onPress={onSkip} hitSlop={10} style={{ minWidth: 40, minHeight: 44, justifyContent: "center", alignItems: "flex-end" }} testID="onboarding-skip">
        <Text variant="label" color="muted">Skip</Text>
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
      <Text variant="title-1" heading style={{ marginTop: 14 }}>{title}</Text>
      <Text variant="body" color="text-2" style={{ marginTop: 6 }}>{lead}</Text>
      <View style={{ marginTop: 22 }}>{children}</View>
    </Screen>
  );
}

export function SectionLabel({ children }: { children: string }) {
  return <Text variant="overline" color="muted" style={{ marginTop: 22, marginBottom: 10 }}>{children}</Text>;
}

/** A tappable row card with a coloured icon tile and a radio mark (persona). */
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
  const bg = { primary: c.primary, secondary: c.secondary, accent: c.accent, success: c.success }[tone];
  const fg = { primary: c["on-primary"], secondary: c["on-secondary"], accent: c["on-accent"], success: c["on-success"] }[tone];
  return (
    <Pressable role="radio" aria-checked={selected} aria-label={`${title}. ${detail}`} onPress={onPress} testID={testID}
      style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 20,
        backgroundColor: selected ? c["primary-soft"] : c.surface, borderWidth: selected ? 2 : 1, borderColor: selected ? c.primary : c.line }, pressed && { opacity: 0.9 }]}>
      <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={28} weight="fill" color={fg} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="title-3">{title}</Text>
        <Text variant="caption" color="muted" style={{ marginTop: 2 }}>{detail}</Text>
      </View>
      <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center",
        backgroundColor: selected ? c.primary : "transparent", borderWidth: selected ? 0 : 2, borderColor: c.line }}>
        {selected ? <Icon name="check" size={15} weight="bold" color={c["on-primary"]} /> : null}
      </View>
    </Pressable>
  );
}

/** Allergen tile: three to a row; selected tiles turn the error tone, with a word, not colour alone. */
export function AllergenTile({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const c = useTheme().colors;
  return (
    <Pressable role="checkbox" aria-checked={selected} aria-label={label} onPress={onPress} testID={`allergen-${label}`}
      style={({ pressed }) => [{ flexBasis: "30%", flexGrow: 1, alignItems: "center", gap: 6, paddingTop: 14, paddingBottom: 12, paddingHorizontal: 4, borderRadius: 18,
        backgroundColor: selected ? c["error-soft"] : c.surface, borderWidth: selected ? 2 : 1, borderColor: selected ? c.error : c.line }, pressed && { opacity: 0.9 }]}>
      <Icon name={selected ? "warning-circle" : "plus"} size={26} weight={selected ? "fill" : "regular"} color={selected ? c["error-strong"] : c["text-2"]} />
      <Text variant="label" style={{ fontSize: 13 }}>{label}</Text>
      {selected ? <Text variant="caption" color="error" weight={700} style={{ fontSize: 11 }}>Allergic</Text> : null}
    </Pressable>
  );
}

/** An unticked box with its words (C-SEN needs a separate tick). */
export function Checkbox({ checked, onChange, label, testID }: { checked: boolean; onChange: (v: boolean) => void; label: string; testID?: string }) {
  const c = useTheme().colors;
  return (
    <Pressable role="checkbox" aria-checked={checked} aria-label={label} onPress={() => onChange(!checked)} testID={testID}
      style={{ flexDirection: "row", gap: 12, alignItems: "flex-start", minHeight: 44, paddingVertical: 4 }}>
      <View style={{ width: 24, height: 24, borderRadius: 7, marginTop: 1, alignItems: "center", justifyContent: "center",
        backgroundColor: checked ? c.primary : c.surface, borderWidth: 2, borderColor: checked ? c.primary : c["text-muted"] }}>
        {checked ? <Icon name="check" size={15} weight="bold" color={c["on-primary"]} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="label">{label}</Text>
      </View>
    </Pressable>
  );
}

/** One consent ask: title, the exact words, and Yes and No as equal buttons (docs/legal/07 rule 3). */
export function ConsentCard({ words, icon, answer, busy, onAnswer, note }: {
  words: ConsentWords;
  icon: IconName;
  answer: boolean | null;
  busy?: boolean;
  onAnswer: (yes: boolean) => void;
  /** Replaces the line shown after an answer; `ok: false` when the phone refused after a yes. */
  note?: { text: string; ok: boolean } | null;
}) {
  const c = useTheme().colors;
  return (
    <View style={{ padding: 18, borderRadius: 20, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, gap: 10 }} testID={`consent-${words.type}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c["primary-soft"], alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} size={24} weight="fill" color={c["primary-text"]} />
        </View>
        <Text variant="title-3" heading style={{ flex: 1 }}>{words.title}</Text>
      </View>
      <Text variant="body" color="text-2">{words.body}</Text>
      {answer === null ? (
        <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
          <View style={{ flex: 1 }}>
            <Button variant="secondary" size="sm" full disabled={busy} onPress={() => onAnswer(true)} testID={`consent-${words.type}-yes`}>{words.yes}</Button>
          </View>
          <View style={{ flex: 1 }}>
            <Button variant="secondary" size="sm" full disabled={busy} onPress={() => onAnswer(false)} testID={`consent-${words.type}-no`}>{words.no}</Button>
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }} accessible role="status">
          <Icon name={answer && note?.ok !== false ? "check-circle" : "info"} size={18} weight="fill" color={answer && note?.ok !== false ? c.success : c["text-muted"]} />
          <Text variant="caption" color="text-2" style={{ flex: 1 }}>{note?.text ?? (answer ? "Done. Change it any time in Settings." : words.ifNo)}</Text>
        </View>
      )}
    </View>
  );
}
