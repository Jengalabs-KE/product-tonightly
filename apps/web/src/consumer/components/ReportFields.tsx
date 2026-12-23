"use client";
// The fields of a report to our team: one row of choices, one line of words, then Send. "Report a
// problem" (PlaceActions.tsx) and the testers' feedback button (../feedback) both draw this.
import type { ReactNode } from "react";
import { Button, Chip, ChipRow, Notice, Text, TextField } from "@tonightly/ui-web";

export function ReportFields<K extends string>({ choices, note, hint, error, send, wordsFirst, children }: {
  choices: { label: string; options: ReadonlyArray<{ key: K; label: string }>; selected: K | null; onSelect: (key: K) => void };
  note: { label: string; value: string; onChange: (value: string) => void; max: number };
  hint: string;
  error: string | null;
  send: { label: string; busy: boolean; disabled: boolean; onSend: () => void };
  /** The words come before the choices, when the choices are the optional part. */
  wordsFirst?: boolean;
  /** Anything more, under the hint. */
  children?: ReactNode;
}) {
  const row = (
    <ChipRow label={choices.label}>
      {choices.options.map((o) => <Chip key={o.key} selected={choices.selected === o.key} onClick={() => choices.onSelect(o.key)}>{o.label}</Chip>)}
    </ChipRow>
  );
  return (
    <div className="c-stack">
      {wordsFirst ? null : row}
      <TextField label={note.label} value={note.value} onChange={(e) => note.onChange(e.target.value)} maxLength={note.max} outline />
      {wordsFirst ? row : null}
      <Text variant="caption" color="muted" as="p">{hint}</Text>
      {children}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button onClick={send.onSend} loading={send.busy} disabled={send.disabled}>{send.label}</Button>
    </div>
  );
}
