<<<<<<< HEAD
import { View } from "react-native";
import type { ConsentWords } from "./consents";
import { Button, Icon, Surface, Text, radius, space, useTheme, type IconName } from "./ui";
=======
import { ICONS, Icon, Text, tokens, useTheme, type IconName } from "@tonightly/ui-native/v2";
import { View } from "react-native";
import type { ConsentWords } from "./consents";
import { TintedButton } from "./standIns";

const space = tokens.space;

/** Icons callers ask for that the v2 kit does not draw yet, and the kit icon used instead. */
const STAND_IN: Record<string, IconName> = { "device-mobile": "users" };

/** The kit icon for a name: itself, its stand-in, or the info icon. */
export function consentIcon(name: string): IconName {
  if (name in ICONS) return name as IconName;
  return STAND_IN[name] ?? "info";
}
>>>>>>> origin/main

/** One consent ask: title, the exact words, and Yes and No as equal buttons (docs/legal/07 rule 3). */
export function ConsentCard({ words, icon, answer, busy, onAnswer, note }: {
  words: ConsentWords;
  /** A kit icon name; older names are mapped (see STAND_IN). */
  icon: string;
  answer: boolean | null;
  busy?: boolean;
  onAnswer: (yes: boolean) => void;
  /** Replaces the line shown after an answer; `ok: false` when the phone refused after a yes. */
  note?: { text: string; ok: boolean } | null;
}) {
  const c = useTheme().colors;
  const saved = answer && note?.ok !== false;
  return (
<<<<<<< HEAD
    <Surface style={{ padding: space[4], gap: space[3] }} testID={`consent-${words.type}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
        <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: c["primary-soft"], alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} size={22} fill color={c["primary-text"]} />
=======
    // An in-page card: surface and a hairline, no elevation.
    <View style={{ padding: space[4], gap: space[3], borderRadius: tokens.radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line }} testID={`consent-${words.type}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
        <View style={{ width: space[10], height: space[10], borderRadius: tokens.radius.md, backgroundColor: c["surface-2"], alignItems: "center", justifyContent: "center" }}>
          <Icon name={consentIcon(icon)} size={space[6]} fill color={c["primary-text"]} />
>>>>>>> origin/main
        </View>
        <Text variant="title-3" heading style={{ flex: 1 }}>{words.title}</Text>
      </View>
      <Text variant="body" color="text-2">{words.body}</Text>
      {answer === null ? (
<<<<<<< HEAD
        <View style={{ flexDirection: "row", gap: space[2], marginTop: space[1] }}>
          <View style={{ flex: 1 }}>
            <Button kind="tinted" size="sm" full disabled={busy} onPress={() => onAnswer(true)} testID={`consent-${words.type}-yes`}>{words.yes}</Button>
          </View>
          <View style={{ flex: 1 }}>
            <Button kind="tinted" size="sm" full disabled={busy} onPress={() => onAnswer(false)} testID={`consent-${words.type}-no`}>{words.no}</Button>
=======
        // Yes and No carry equal weight: the same kind, size and width.
        <View style={{ flexDirection: "row", gap: space[2], marginTop: space[1] }}>
          <View style={{ flex: 1 }}>
            <TintedButton disabled={busy} onPress={() => onAnswer(true)} testID={`consent-${words.type}-yes`}>{words.yes}</TintedButton>
          </View>
          <View style={{ flex: 1 }}>
            <TintedButton disabled={busy} onPress={() => onAnswer(false)} testID={`consent-${words.type}-no`}>{words.no}</TintedButton>
>>>>>>> origin/main
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: space[2], alignItems: "center" }} accessible role="status">
<<<<<<< HEAD
          <Icon name={saved ? "check-circle" : "info"} size={18} fill color={saved ? c.success : c["text-muted"]} />
=======
          <Icon name={saved ? "check-circle" : "info"} size={space[4]} fill color={saved ? c.success : c["text-muted"]} />
>>>>>>> origin/main
          <Text variant="footnote" color="text-2" style={{ flex: 1 }}>{note?.text ?? (answer || !words.ifNo ? "Saved. Change it any time in Settings." : words.ifNo)}</Text>
        </View>
      )}
    </Surface>
  );
}
