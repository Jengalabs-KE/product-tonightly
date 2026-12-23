// The fields of a report to our team: one row of choices, one box for words, then Send. "Report a
// problem" (sheets.tsx) and the testers' feedback button (../feedback) both draw this.
import type { ReactNode } from "react";
import { Button, Chip, ChipRow, Field, Notice, Text } from "@/src/ui";

export function ReportFields<K extends string>({ choices, note, hint, error, send, wordsFirst, children }: {
  choices: { label: string; options: ReadonlyArray<{ key: K; label: string }>; selected: K | null; onSelect: (key: K) => void };
  note: { label: string; value: string; onChange: (value: string) => void; max: number; testID: string };
  hint: string;
  error: string | null;
  send: { label: string; busy: boolean; disabled: boolean; onSend: () => void; testID: string };
  /** The words come before the choices, when the choices are the optional part. */
  wordsFirst?: boolean;
  /** Anything more, under the hint. */
  children?: ReactNode;
}) {
  const row = (
    <ChipRow label={choices.label}>
      {choices.options.map((o) => <Chip key={o.key} selected={choices.selected === o.key} onPress={() => choices.onSelect(o.key)}>{o.label}</Chip>)}
    </ChipRow>
  );
  return (
    <>
      {wordsFirst ? null : row}
      <Field label={note.label} value={note.value} onChangeText={note.onChange} maxLength={note.max} multiline testID={note.testID} />
      {wordsFirst ? row : null}
      <Text variant="footnote" color="text-muted">{hint}</Text>
      {children}
      {error ? <Notice tone="error" icon="warning-circle">{error}</Notice> : null}
      <Button full disabled={send.disabled} loading={send.busy} onPress={send.onSend} testID={send.testID}>{send.label}</Button>
    </>
  );
}
