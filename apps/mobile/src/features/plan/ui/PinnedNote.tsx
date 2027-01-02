/**
 * T37: the organiser's pinned note on the plan home (prototype v3 `orgNote`, "Note from Amani").
 * Everyone in the plan reads it here. The organiser pins, changes or removes it; the people Going and
 * Maybe are told there is a note, never its words (those stay in the app).
 */
import { Card, Icon, Notice, Text, TextField, useTheme } from "@tonightly/ui-native";
import { Button } from "./Button";
import { useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { useApi } from "@/src/shell/Shell";
import { dayOf, dayText } from "../logic/time";
import type { PlanBundle, UsePlan } from "../data/usePlan";

export const NOTE_MAX = 280;

/** What the organiser hears after a save. */
export function toldText(alerted: number, cleared: boolean): string {
  if (cleared) return "Note removed.";
  if (alerted === 0) return "Note pinned. Nobody is Going or Maybe yet, so nobody was told.";
  return `Note pinned. ${alerted === 1 ? "1 person who is" : `${alerted} people who are`} Going or Maybe ${alerted === 1 ? "was" : "were"} told.`;
}

export function PinnedNote({ q, d, organiserName }: { q: UsePlan; d: PlanBundle; organiserName: string | null }) {
  const api = useApi();
  const c = useTheme().colors;
  const plan = d.plan;
  const note = plan.loop?.pinnedNote ?? null;
  const iOrganise = plan.myRole === "organiser";
  const closed = ["cancelled", "expired", "happened"].includes(plan.status);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  if (!plan.loop || (!note && (!iOrganise || closed))) return null;

  const save = async (text: string | null) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.call("pinPlanNote", { params: { planId: plan.id }, body: { text } });
      setMsg({ tone: "success", text: toldText(r.alerted, r.note === null) });
      setEditing(false);
      await q.refresh();
    } catch (e) {
      setMsg({ tone: "error", text: messageFor(e) });
    } finally {
      setBusy(false);
    }
  };
  const left = NOTE_MAX - draft.trim().length;

  return (
    <View style={{ marginTop: 14 }} testID="pinned-note">
      <Card flat style={{ padding: 14, gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon name="pencil-simple-line" size={16} color={c["text-muted"]} />
          <Text variant="label">{iOrganise ? "Your note to the group" : `Note from ${organiserName ?? "the organiser"}`}</Text>
        </View>
        {note && !editing ? (
          <>
            <Text testID="pinned-note-text">{note.text}</Text>
            <Text variant="caption" color="muted">Pinned {dayText(dayOf(new Date(note.at)))}</Text>
          </>
        ) : null}
        {iOrganise && !closed && !editing ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button variant="secondary" size="sm" onPress={() => { setDraft(note?.text ?? ""); setEditing(true); }} testID="note-edit">{note ? "Change the note" : "Pin a note"}</Button>
            {note ? <Button variant="ghost" size="sm" loading={busy} onPress={() => void save(null)} testID="note-remove">Remove it</Button> : null}
          </View>
        ) : null}
        {iOrganise && editing ? (
          <View style={{ gap: 8 }}>
            <TextField
              label="Note to the group"
              hint="Budget, dress code, where to meet. The people Going and Maybe are told there is a note."
              value={draft}
              onChangeText={setDraft}
              maxLength={NOTE_MAX}
              multiline
              outline
              testID="note-input"
            />
            <Text variant="caption" color="muted">{left} characters left</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button size="sm" loading={busy} disabled={!draft.trim() || left < 0} onPress={() => void save(draft.trim())} testID="note-save">Pin it</Button>
              <Button variant="ghost" size="sm" onPress={() => setEditing(false)}>Cancel</Button>
            </View>
          </View>
        ) : null}
        {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      </Card>
    </View>
  );
}
