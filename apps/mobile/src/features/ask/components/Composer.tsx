import { forwardRef, useImperativeHandle, useState, type ReactNode } from "react";
import { View } from "react-native";
import { Chip, ChipRow, Field, IconButton, space } from "@/src/ui";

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
  /** pb2b: a quiet line above the field ("2 asks left today"). */
  line?: ReactNode;
  /** pb2b: no asks left today. The field still shows; sending opens the limit sheet instead. */
  sendOff?: boolean;
  onBlocked?: () => void;
}>(function Composer({ chips, busy, placeholder, onSend, onChip, onVoice, onPoster, autoFocus, line, sendOff, onBlocked }, ref) {
  const [text, setText] = useState("");
  // A new key mounts the field again with the keyboard up.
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
    if (sendOff) {
      onBlocked?.();
      return;
    }
    onSend(t, { fresh });
    setText("");
    setFresh(false);
  };
  return (
    <View style={{ gap: space[3] }}>
      {line ?? null}
      {chips.length ? (
        // The bar already has the page gutter; the chip row brings its own, so step out of it.
        <View style={{ marginHorizontal: -space.gutter }}>
          <ChipRow scroll label="Follow-ups">
            {chips.map((c) => <Chip key={c} onPress={busy ? undefined : () => {
              // A chip is a follow-up: an unsent edit of the question is dropped.
              setFresh(false);
              setText("");
              onChip(c);
            }}>{c}</Chip>)}
          </ChipRow>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", gap: space[2], alignItems: "center" }}>
        <IconButton icon="plus" label="Send a poster, link or invite" onPress={onPoster} />
        <View style={{ flex: 1 }}>
          <Field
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
            trailing={text.trim().length >= 2 && !sendOff ? <IconButton icon="sparkle" label="Ask Tilly" onPress={send} /> : null}
          />
        </View>
        <IconButton icon="microphone" filled label="Ask by voice" onPress={onVoice} />
      </View>
    </View>
  );
});
