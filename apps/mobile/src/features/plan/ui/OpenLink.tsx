/** "Open a plan link": paste the link a friend sent, for when the phone opened it in a browser (plan/25). */
import { Button, Icon, Sheet, Text, TextField } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { pathFromLink } from "@/src/shell/links";
import { IconTile, Row } from "./parts";

/** The plan's page for a pasted message or link of ours, or null. Whole messages work: the link is found in them. */
export function planPathIn(text: string): string | null {
  for (const word of text.trim().split(/\s+/)) {
    const path = pathFromLink(word);
    if (path?.startsWith("/p/")) return path;
  }
  return null;
}

export function OpenLink() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [bad, setBad] = useState(false);
  const go = () => {
    const path = planPathIn(text);
    if (!path) return setBad(true);
    setOpen(false);
    setText("");
    router.push(path as never);
  };
  return (
    <>
      <Row left={<IconTile icon="link" />} title="Open a plan link" detail="Paste the link a friend sent you" onPress={() => setOpen(true)} testID="open-link" right={<Icon name="caret-right" size={18} />} />
      <Sheet open={open} title="Open a plan link" onClose={() => setOpen(false)}>
        <View style={{ gap: 12 }}>
          <Text variant="body" color="text-2">Copy the link from your chat and paste it here.</Text>
          <TextField label="Plan link" value={text} onChangeText={(t: string) => { setText(t); setBad(false); }} autoCapitalize="none" autoCorrect={false} testID="open-link-input" error={bad ? "That isn't a Plansy plan link." : undefined} />
          <Button full disabled={!text.trim()} onPress={go} testID="open-link-go">Open it</Button>
        </View>
      </Sheet>
    </>
  );
}
