import { Chip, ChipRow, IconButton, TextField } from "@tonightly/ui-native";
import { forwardRef, useImperativeHandle, useState } from "react";
import { View } from "react-native";

export interface ComposerHandle {
  /** Puts text in the field and focuses it. `fresh`: sending it starts a new Ask, not a follow-up. */
  edit(text: string, o?: { fresh?: boolean }): void;
}

/** The bottom bar: Tilly's follow-up chips, then poster, the field and the microphone (prototype "Tilly chat"). */
export const Composer = forwardRef<ComposerHandle, {
  chips: string[];
  busy: boolean;
  placeholder: string;
  onSend: (text: string, o: { fresh: boolean }) => void;
  onChip: (text: string) => void;
  onVoice: () => void;
  onPoster: () => void;
  autoFocus?: boolean;
}>(function Composer({ chips, busy, placeholder, onSend, onChip, onVoice, onPoster, autoFocus }, ref) {
  const [text, setText] = useState("");
  // The kit's field takes no ref: a new key mounts it again with the keyboard up.
  const [focusKey, setFocusKey] = useState(0);
  const [fresh, setFresh] = useState(false);
  useImperativeHandle(ref, () => ({
    edit(t: string, o?: { fresh?: boolean }) {
      setText(t);
      setFresh(Boolean(o?.fresh));
      setFocusKey((k) => k + 1);
    },
  }));
  // A new Ask while one is running replaces it (the old one says it stopped).
  const send = () => {
    const t = text.trim();
    if (t.length < 2) return;
    onSend(t, { fresh });
    setText("");
    setFresh(false);
  };
  return (
    <View style={{ gap: 10 }}>
      {chips.length ? (
        <ChipRow scroll label="Follow-ups">
          {chips.map((c) => <Chip key={c} size="sm" onPress={busy ? undefined : () => {
            // A chip is a follow-up: an unsent edit of the question is dropped.
            setFresh(false);
            setText("");
            onChip(c);
          }}>{c}</Chip>)}
        </ChipRow>
      ) : null}
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <IconButton icon="plus" label="Send a poster, link or invite" onPress={onPoster} size={44} />
        <View style={{ flex: 1 }}>
          <TextField
            key={focusKey}
            label="Ask Tilly"
            hideLabel
            placeholder={placeholder}
            value={text}
            onChangeText={(v) => {
              setText(v);
              if (!v) setFresh(false);
            }}
            onSubmitEditing={send}
            returnKeyType="send"
            enterKeyHint="send"
            maxLength={200}
            autoFocus={autoFocus || focusKey > 0}
            testID="ask-input"
            trailing={text.trim().length >= 2 ? <IconButton icon="sparkle" iconWeight="fill" label="Ask Tilly" variant="primary" size={36} onPress={send} /> : null}
          />
        </View>
        <IconButton icon="microphone" iconWeight="fill" label="Ask by voice" variant="primary" size={48} onPress={onVoice} />
      </View>
    </View>
  );
});
