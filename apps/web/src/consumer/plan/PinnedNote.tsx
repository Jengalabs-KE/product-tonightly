"use client";
// T37: the organiser's pinned note (prototype v3 `orgNote`). Everyone in the plan reads it at the top.
// The organiser writes, changes or clears it; the people Going and Maybe are told it is there. The
// alert never carries the words: they are read here, in the plan.
import { useState } from "react";
import { Text } from "@tonightly/ui-web/v2";
import { errorText, useSession } from "../session/SessionProvider";
import { clock, dayLabel } from "../lib/format";
import { ActionButton, Heading, Notice } from "./kit";
import type { Plan } from "./words";

export const NOTE_MAX = 280;

/** "Told 3 people." after a save, or the plain words when nobody needed telling. */
export function toldText(alerted: number, cleared: boolean): string {
  if (cleared) return "Note removed.";
  if (alerted === 0) return "Note pinned. Nobody is Going or Maybe yet, so nobody was told.";
  return `Note pinned. ${alerted === 1 ? "1 person who is" : `${alerted} people who are`} Going or Maybe ${alerted === 1 ? "was" : "were"} told.`;
}

export type PinnedNoteInitial = { editing?: boolean; draft?: string; msg?: { tone: "success" | "error"; text: string } };

export function PinnedNote({ plan, onChange, initial }: { plan: Plan; onChange: () => void; initial?: PinnedNoteInitial }) {
  const { api } = useSession();
  const note = plan.loop?.pinnedNote ?? null;
  const organiser = plan.myRole === "organiser";
  const closed = ["cancelled", "expired", "happened"].includes(plan.status);
  const [editing, setEditing] = useState(initial?.editing ?? false);
  const [draft, setDraft] = useState(initial?.draft ?? note?.text ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(initial?.msg ?? null);
  // Only plans on the group loop have a note.
  if (!plan.loop || (!note && (!organiser || closed))) return null;

  const save = async (text: string | null) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.call("pinPlanNote", { params: { planId: plan.id }, body: { text } });
      setMsg({ tone: "success", text: toldText(r.alerted, r.note === null) });
      setEditing(false);
      onChange();
    } catch (e) {
      setMsg({ tone: "error", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  const left = NOTE_MAX - draft.trim().length;

  return (
    <section className="plw-card" aria-labelledby="note-h" data-testid="pinned-note">
      <Heading id="note-h">{organiser ? "Your note to the group" : "Note from the organiser"}</Heading>
      {note && !editing ? (
        <>
          <Text variant="body-lg" as="p" style={{ whiteSpace: "pre-line" }}>{note.text}</Text>
          <p className="t-footnote c-muted plw-card-note">Pinned {dayLabel(note.at)}, {clock(note.at)}</p>
        </>
      ) : null}
      {organiser && !closed && !editing ? (
        <div className="plw-row plw-card-body">
          <ActionButton kind="tinted" onClick={() => { setDraft(note?.text ?? ""); setEditing(true); }}>{note ? "Change the note" : "Pin a note"}</ActionButton>
          {note ? <ActionButton kind="plain" loading={busy} onClick={() => void save(null)}>Remove it</ActionButton> : null}
        </div>
      ) : null}
      {organiser && editing ? (
        <form className="plw-card-body plw-stack" onSubmit={(e) => { e.preventDefault(); void save(draft.trim() || null); }}>
          <label htmlFor="note-text" className="t-footnote c-muted">
            Budget, dress code, where to meet. The people Going and Maybe are told there is a note; it shows here.
          </label>
          <textarea id="note-text" className="plw-select t-body-lg" rows={3} maxLength={NOTE_MAX} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <p className="t-footnote c-muted" aria-live="polite">{left} characters left</p>
          <div className="plw-row">
            <ActionButton type="submit" kind="tinted" loading={busy} disabled={!draft.trim() || left < 0}>Pin it</ActionButton>
            <ActionButton kind="plain" onClick={() => setEditing(false)}>Cancel</ActionButton>
          </div>
        </form>
      ) : null}
      {msg ? <div className="plw-gap-top"><Notice tone={msg.tone}>{msg.text}</Notice></div> : null}
    </section>
  );
}
