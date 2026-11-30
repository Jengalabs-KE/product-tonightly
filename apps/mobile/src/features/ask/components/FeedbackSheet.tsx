import { Button, Chip, ChipRow, Notice, SegmentedControl, Sheet, Text, TextField } from "@tonightly/ui-native";
import { useState } from "react";
import { View } from "react-native";
import type { AskFeedback, AskOption } from "../model/contract";
import { KeyboardSpace } from "./keyboard";

/**
 * "Wrong or missing? Tell us" (docs/product/17, step 8). Missing places and events feed discovery;
 * a wrong card goes to the verification queue with the card it is about.
 */
type Props = {
  open: boolean;
  onClose: () => void;
  runId: string | undefined;
  options: AskOption[];
  send: (f: AskFeedback) => Promise<void>;
};

/** Mounted only while open, so every opening starts clean. */
export function FeedbackSheet(p: Props) {
  return p.open ? <FeedbackBody {...p} /> : null;
}

function FeedbackBody({ onClose, runId, options, send }: Props) {
  const [kind, setKind] = useState<"missing" | "wrong">("missing");
  const [refId, setRefId] = useState<string | undefined>();
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");

  const ok = note.trim().length >= 3 && (kind === "missing" || refId) && runId;

  async function submit() {
    if (!ok) return;
    setState("sending");
    try {
      await send({ runId: runId!, kind, refId: kind === "wrong" ? refId : undefined, note: note.trim().slice(0, 300) });
      setState("sent");
    } catch {
      setState("failed");
    }
  }

  return (
    <Sheet open title="Wrong or missing?" onClose={onClose}>
      {state === "sent" ? (
        <View style={{ gap: 14 }} testID="feedback-sent">
          <Text variant="body" color="text-2">Thanks. Our team checks every one, and Tilly learns where to look next.</Text>
          <Button variant="secondary" onPress={onClose}>Done</Button>
        </View>
      ) : (
        <View style={{ gap: 14 }} testID="feedback-form">
          <SegmentedControl label="What happened" options={[{ value: "missing", label: "Something's missing" }, { value: "wrong", label: "Something's wrong" }]} value={kind} onChange={(v) => setKind(v === "wrong" ? "wrong" : "missing")} />
          {kind === "wrong" ? (
            options.length ? (
              <View style={{ gap: 6 }}>
                <Text variant="caption" color="muted" weight={700}>Which one?</Text>
                <ChipRow label="Which one?">
                  {options.slice(0, 8).map((o) => <Chip key={o.refId} size="sm" selected={refId === o.refId} onPress={() => setRefId(o.refId)}>{o.title}</Chip>)}
                </ChipRow>
              </View>
            ) : <Text variant="caption" color="muted">There are no results here to correct. Tell us what's missing instead.</Text>
          ) : null}
          <TextField
            label={kind === "missing" ? "What should Tilly have found?" : "What's wrong with it?"}
            placeholder={kind === "missing" ? "Salsa at Kanzi on Thursdays, 8pm" : "It closed in October"}
            value={note}
            onChangeText={setNote}
            maxLength={300}
            multiline
            testID="feedback-note"
          />
          <Text variant="caption" color="muted">Don't include anyone's phone number or other personal details.</Text>
          {state === "failed" ? <Notice tone="warning" icon="warning-circle">That didn't send. Try again in a moment.</Notice> : null}
          <Button full disabled={!ok} loading={state === "sending"} onPress={() => void submit()} testID="feedback-send">Send</Button>
          <KeyboardSpace />
        </View>
      )}
    </Sheet>
  );
}
