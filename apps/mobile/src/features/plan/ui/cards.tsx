/** The plan card, the hold sheet (31a) and the "Just pick" question. All words come from logic/copy.ts. */
import { Button, Card, Notice, Sheet, Text } from "@tonightly/ui-native";
import { View } from "react-native";
import { HOLD_SHEET, holdMessages, clockAt, justPickAsk, type HoldFacts } from "../logic/copy";
import type { ActionKey, CardState } from "../logic/cards";

export const ACTION_LABEL: Record<ActionKey, string> = {
  lock_leader: "Lock it", just_pick: "Just pick", book: "Book it", next_place: "Pick the next place", call_script: "Call them", walk_ins: "See walk-in places",
  take_over: "Take over", approve: "Confirm the table", yes: "Yes", no: "No", another_time: "Another time", still_waiting: "Still waiting", wrong_number: "Wrong number",
  im_in: "I'm in", go_anyway: "Go anyway", move: "Move it", cancel: "Call it off", keep_table: "Keep it", set_head_count: "Set the head count",
  send_new_count: "Send the new number", self_route: "Message or call them", ask_repick: "Ask for another place", see_options: "See 2 new options",
  give_final_number: "Give them the number", went: "Yes, we went", didnt_go: "No, we didn't", leave_take: "Leave a Take", same_again: "Same again", open_vote: "More options", stop_hold: "Stop holding",
};

/** One card of the plan. Only the actions this screen can really do are shown (`can`). */
export function PlanCard({ card, can, onAction, busy }: { card: CardState; can: ReadonlySet<ActionKey>; onAction: (a: ActionKey) => void; busy?: ActionKey | null }) {
  const actions = card.actions.filter((a) => can.has(a));
  return (
    <View testID={`card-${card.kind}`}><Card flat style={{ padding: 14, gap: 8 }}>
      <Notice tone={card.tone === "plain" ? "plain" : card.tone}>{`${card.title}. ${card.line}`}</Notice>
      {actions.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {actions.map((a, i) => (
            <Button key={a} size="sm" variant={i === 0 ? "primary" : "secondary"} loading={busy === a} onPress={() => onAction(a)} testID={`card-${card.kind}-${a}`}>{ACTION_LABEL[a]}</Button>
          ))}
        </View>
      ) : null}
    </Card></View>
  );
}

/**
 * The hold sheet (31a): venue, time, head count, the confirm-by time (K7), and word for word the
 * messages that may follow (plan/12 2.3 and 2.4). The tap gives the standing approval for those.
 */
export function HoldSheet({ open, onClose, facts, onAsk, busy, error, testMode }: { open: boolean; onClose: () => void; facts: HoldFacts; onAsk: () => void; busy?: boolean; error?: string | null; testMode?: boolean }) {
  const m = holdMessages(facts);
  const order = ["hold", "confirm", "release", "extend", "cancel"] as const;
  return (
    <Sheet open={open} title={HOLD_SHEET.title} onClose={onClose}>
      <View style={{ gap: 12 }} testID="hold-sheet">
        <View>
          <Text variant="label" testID="hold-venue">{facts.venue}</Text>
          <Text variant="body" color="text-2" testID="hold-when">{`${facts.headCount} people · ${clockAt(facts.slot)}`}</Text>
          <Text variant="title-3" color="primary" testID="hold-k7">{HOLD_SHEET.confirmBy(clockAt(facts.confirmBy))}</Text>
        </View>
        <Notice tone="dusk" icon="info">{HOLD_SHEET.nothingSent}</Notice>
        <Text variant="label">{HOLD_SHEET.later}</Text>
        {order.map((k) => (
          <Card key={k} flat style={{ padding: 12, gap: 4 }}>
            <Text variant="caption" color="muted">{HOLD_SHEET.labels[k]}</Text>
            <Text variant="body" testID={`hold-msg-${k}`}>{m[k]}</Text>
          </Card>
        ))}
        {testMode ? <Notice tone="plain">Test mode: nothing is sent.</Notice> : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button full loading={busy} onPress={onAsk} testID="hold-ask">{HOLD_SHEET.tap}</Button>
        <Button variant="ghost" full onPress={onClose}>{HOLD_SHEET.notNow}</Button>
      </View>
    </Sheet>
  );
}

/** "Just pick" against the vote asks first (plan/12 1.9). */
export function JustPickSheet({ open, onClose, leader, leaderIn, pick, onConfirm, busy }: { open: boolean; onClose: () => void; leader: string | null; leaderIn: number; pick: string; onConfirm: () => void; busy?: boolean }) {
  return (
    <Sheet open={open} title="Just pick" onClose={onClose}>
      <View style={{ gap: 12 }} testID="just-pick-sheet">
        <Text variant="body" color="text-2">{leader && leader !== pick ? justPickAsk({ leader, leaderIn, pick }) : `Lock on ${pick}? Everyone is told.`}</Text>
        <Button full loading={busy} onPress={onConfirm} testID="just-pick-confirm">{`Pick ${pick}`}</Button>
        <Button variant="ghost" full onPress={onClose}>Keep voting</Button>
      </View>
    </Sheet>
  );
}
