/**
 * The host's guest list (docs/product/09): each guest's name, answer, plus-ones and answers to the host's
 * questions, with "Let in" and "Not this time". Only a host's page draws it.
 */
import { Button, Card, Notice, Sheet, Text } from "@tonightly/ui-native";
import { useState } from "react";
import { View } from "react-native";
import { liveOnWeb } from "../../plan/ui/say";
import { answerText, choices, guestName, standingOf, standingText, type Guest } from "../logic/guests";
import type { Guests } from "../logic/useGuests";

/** `open`: the party is still to come, so a guest can be decided on. */
export function GuestList({ q, questions, open }: { q: Guests; questions: readonly string[]; open: boolean }) {
  const [off, setOff] = useState<Guest | null>(null);
  if (!q.guests) {
    return q.failed ? (
      <View testID="party-guests-error" style={{ gap: 8 }}>
        <Notice tone="warning">{`We can't show your guests. ${q.failed}`}</Notice>
        <Button variant="secondary" size="sm" onPress={() => void q.load()}>Try again</Button>
      </View>
    ) : <Text variant="caption" color="muted" testID="party-guests-loading">Getting your guests…</Text>;
  }
  return (
    <View style={{ gap: 10 }} testID="party-guests">
      {q.gone ? <View aria-live={liveOnWeb()} testID="party-guest-gone"><Notice>{q.gone}</Notice></View> : null}
      {q.guests.length === 0 ? <Text variant="caption" color="muted" testID="party-guests-empty">Nobody has answered yet. Share the link to invite people.</Text> : null}
      {q.guests.map((g) => (
        // Somebody let in may have the address already, so taking them off the list asks first.
        <GuestRow key={g.userId} g={g} q={q} questions={questions} open={open} onNo={() => (standingOf(g) === "let_in" ? setOff(g) : void q.decide(g, false))} />
      ))}
      <Sheet open={!!off} title={off ? `Take ${guestName(off)} off the list?` : ""} onClose={() => setOff(null)}>
        <View style={{ gap: 12 }}>
          <Text variant="body" color="text-2">{`${off?.answer === "cant" ? "" : "They're told you can't fit them in. "}The address goes from their page, but they may have seen it already.`}</Text>
          <Button variant="danger" full testID="party-take-off" onPress={() => {
            // The guest as the list has them now: the sheet may have been open for a while.
            const now = q.guests?.find((x) => x.userId === off?.userId);
            setOff(null);
            if (now) void q.decide(now, false);
          }}>Take off the list</Button>
          <Button variant="ghost" full onPress={() => setOff(null)}>Keep on the list</Button>
        </View>
      </Sheet>
    </View>
  );
}

function GuestRow({ g, q, questions, open, onNo }: { g: Guest; q: Guests; questions: readonly string[]; open: boolean; onNo: () => void }) {
  const name = guestName(g);
  const can = choices(g);
  const busy = q.busy.has(g.userId);
  // The questions in the host's order, then an answer to one the host has since changed.
  const asked = [...questions, ...Object.keys(g.answers).filter((k) => !questions.includes(k))].filter((k) => g.answers[k]?.trim());
  const where = standingText(g);
  return (
    <View testID={`party-guest-${g.userId}`}>
      <Card flat style={{ padding: 16, gap: 10 }}>
        <View style={{ gap: 2 }}>
          <Text variant="label">{name}</Text>
          <Text variant="caption" color="muted">{[answerText(g), where].filter(Boolean).join(" · ")}</Text>
        </View>
        {asked.map((k) => (
          <View key={k} style={{ gap: 2 }}>
            <Text variant="caption" color="muted">{k}</Text>
            <Text variant="body">{g.answers[k]!}</Text>
          </View>
        ))}
        {open && (can.letIn || can.notThisTime) ? (
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
            {can.letIn ? <Button size="sm" disabled={busy} label={`Let ${name} in`} onPress={() => void q.decide(g, true)} testID={`party-let-in-${g.userId}`}>Let in</Button> : null}
            {can.notThisTime ? <Button size="sm" variant="secondary" disabled={busy} label={`Not this time, ${name}`} onPress={onNo} testID={`party-not-${g.userId}`}>Not this time</Button> : null}
          </View>
        ) : null}
        {q.notes[g.userId] ? <View aria-live={liveOnWeb()}><Text variant="caption" color="warning" testID={`party-guest-note-${g.userId}`}>{q.notes[g.userId]!}</Text></View> : null}
      </Card>
    </View>
  );
}
