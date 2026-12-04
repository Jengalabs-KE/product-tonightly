/** The community rules, short and plain, with "I agree" and "Not now". Nothing here is a rule that is not in the rules document. */
import { Button, Sheet, Text } from "@tonightly/ui-native";
import { View } from "react-native";
import { itemText, RULES_CLOSING, RULES_INTRO, RULES_ITEMS, RULES_LABEL, RULES_TITLE } from "./rules";

export function RulesSheet({ open, busy, onAgree, onNotNow }: { open: boolean; busy: boolean; onAgree: () => void; onNotNow: () => void }) {
  return (
    <Sheet open={open} title={RULES_TITLE} onClose={onNotNow}>
      <View style={{ gap: 12 }} testID="rules-sheet">
        <Text variant="body" color="text-2">{RULES_INTRO}</Text>
        <Text variant="overline" color="muted" heading>{RULES_LABEL}</Text>
        <View style={{ gap: 8 }}>
          {RULES_ITEMS.map((item) => (
            <View key={item.id} style={{ flexDirection: "row", gap: 8 }} testID={`rule-${item.id}`}>
              <Text variant="body" color="text-2">•</Text>
              <Text variant="body" style={{ flex: 1 }}>{itemText(item)}</Text>
            </View>
          ))}
        </View>
        <Text variant="body" color="text-2">{RULES_CLOSING}</Text>
        <Button full loading={busy} disabled={busy} onPress={onAgree} testID="rules-agree">I agree</Button>
        <Button full variant="ghost" disabled={busy} onPress={onNotNow} testID="rules-not-now">Not now</Button>
      </View>
    </Sheet>
  );
}
