import type { Analytics } from "@tonightly/analytics";
import type { Client } from "@tonightly/contracts";
import { Button, Icon, type IconName, radius, space, TAP, Text, useTheme } from "../me/kit";
import { View } from "react-native";
import { PLATFORM } from "@/src/shell/config";
import { sendYes } from "../me/data/choices";
import type { AskWords } from "./consents";

/**
 * Records one answer with its exact wording version (docs/legal/07 rule 8) and tracks the type only.
 * `where` names the screen: "settings", "take".
 */
export async function recordAnswer(d: { api: Client; analytics: Analytics }, words: AskWords, granted: boolean, where: string): Promise<void> {
  const answered = granted ? sendYes("consent", words.type) : null;
  let saved = false;
  try {
    await d.api.call("recordConsent", { body: { type: words.type, granted, wordingVersion: words.version, surface: `${PLATFORM}.${where}` } });
    saved = true;
  } finally {
    answered?.(saved);
  }
  d.analytics.track(granted ? "consent_given" : "consent_declined", { type: words.type });
}

/** One ask: title, the exact words, Yes and No as equal buttons (rule 3). Same look as the shell's card. */
export function ConsentAsk({ words, icon, busy, onAnswer }: { words: AskWords; icon: IconName; busy?: boolean; onAnswer: (yes: boolean) => void }) {
  const c = useTheme().colors;
  return (
    <View style={{ padding: space[5], borderRadius: radius.lg, backgroundColor: c.card, borderWidth: 0.5, borderColor: c.hair, gap: space[3] }} testID={`ask-${words.type}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
        <View style={{ width: TAP, height: TAP, borderRadius: radius.md, backgroundColor: c["primary-soft"], alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} size={24} weight="fill" color={c["primary-text"]} />
        </View>
        <Text variant="title-3" heading style={{ flex: 1 }}>{words.title}</Text>
      </View>
      <Text variant="body" color="text-2">{words.body}</Text>
      <View style={{ flexDirection: "row", gap: space[2], marginTop: space[1] }}>
        <View style={{ flex: 1 }}>
          <Button variant="secondary" size="sm" full style={{ flexGrow: 1 }} disabled={busy} onPress={() => onAnswer(true)} testID={`ask-${words.type}-yes`}>{words.yes}</Button>
        </View>
        <View style={{ flex: 1 }}>
          <Button variant="secondary" size="sm" full style={{ flexGrow: 1 }} disabled={busy} onPress={() => onAnswer(false)} testID={`ask-${words.type}-no`}>{words.no}</Button>
        </View>
      </View>
    </View>
  );
}
