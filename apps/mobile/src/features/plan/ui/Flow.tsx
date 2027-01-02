/**
 * The group flow panel on the Huddle (pb4, on ps34's logic): join and pitch, the wait for votes,
 * and Simply decide, where the organiser gets a strong suggestion and a rejection brings up the
 * second best. Only the organiser confirms or picks; the group can only turn an option down.
 */
import { DECIDES_AT_CLOSE_LINE, skipsConfirm } from "@tonightly/contracts";
import { Card, Notice, Text } from "@tonightly/ui-native";
import { Button } from "./Button";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useApi } from "@/src/shell/Shell";
import { inJoinAndPitch, isSimplyDecide, joinAndPitchLine, loopResultOf, organiserNext, waitingLine } from "../logic/flow";
import { SECTION } from "./parts";
import { usePlanActions } from "./useFlowActions";
import type { PlanBundle, UsePlan } from "../data/usePlan";

export function FlowPanel({ q, d }: { q: UsePlan; d: PlanBundle }) {
  const router = useRouter();
  const plan = d.plan;
  const r = loopResultOf(plan);
  const organiser = plan.myRole === "organiser";
  const [pickOpen, setPickOpen] = useState(false);
  const { busy, err, run } = usePlanActions(q);
  const api = useApi();
  if (!plan.loop || !r || plan.status === "cancelled") return null;

  const byId = new Map(d.pitches.map((p) => [p.id, p]));
  const nameOfPitch = (id: string | null | undefined) => (id ? byId.get(id)?.target?.name ?? "this place" : "this place");

  if (inJoinAndPitch(plan)) {
    return (
      <View style={{ gap: 8 }} testID="join-pitch">
        <Notice tone="dusk" icon="clock">{joinAndPitchLine(plan)}</Notice>
        <Button variant="secondary" icon="plus" onPress={() => router.push(`/plan/${plan.id}/pitch` as never)} testID="join-pitch-add">Add a place</Button>
        {organiser ? (
          <Button variant="ghost" loading={busy === "open"} onPress={() => void run("open", () => api.call("updatePlan", { params: { planId: plan.id }, body: { pitchUntil: null } }))} testID="open-vote-now">Open the vote now</Button>
        ) : null}
        {err ? <Notice tone="error">{err}</Notice> : null}
      </View>
    );
  }

  const wait = waitingLine(plan);
  const simple = isSimplyDecide(plan);
  const nextStep = organiserNext(plan);
  const suggestion = r.winner;
  const canTurnDown = simple && plan.myState === "in" && !!suggestion && plan.status !== "locked";

  return (
    <View style={{ gap: 8 }} testID="flow-panel">
      {!simple && wait ? <Notice tone="plain" icon="clock">{wait}</Notice> : null}
      {organiser && skipsConfirm(plan.loop) ? <View testID="decides-at-close"><Notice tone="plain" icon="clock">{DECIDES_AT_CLOSE_LINE}</Notice></View> : null}
      {simple && suggestion ? (
        <View testID="suggestion"><Card style={{ padding: 14, gap: 6 }}>
          <Text variant="caption" weight={600} color="muted" style={SECTION}>{organiser ? "Our pick for you" : "The suggestion"}</Text>
          <Text variant="title-3" testID="suggestion-name">{suggestion.name}</Text>
          {r.reason ? <Text variant="caption" color="text-2" testID="suggestion-reason">{r.reason}</Text> : null}
          {r.runnerUp ? <Text variant="caption" color="muted" testID="suggestion-second">{`Second best: ${r.runnerUp.name}`}</Text> : null}
          {organiser && nextStep !== "wait" ? (
            <Button key={`go ${suggestion.pitchId}`} loading={busy === "confirm"} onPress={() => void run("confirm", () => api.call("lockPlan", { params: { planId: plan.id } }), `/plan/${plan.id}/result?deciding=1`)} testID="suggestion-confirm">Go with this</Button>
          ) : null}
          {canTurnDown ? (
            <Button key={`no ${suggestion.pitchId}`} variant="secondary" loading={busy === "reject"} onPress={() => void run("reject", () => api.call("rejectOption", { params: { planId: plan.id, pitchId: suggestion.pitchId } }))} testID="suggestion-reject">Not this one</Button>
          ) : null}
          {!organiser ? <Text variant="caption" color="muted">Only the organiser decides.</Text> : null}
        </Card></View>
      ) : null}
      {simple && !suggestion && nextStep === "new_options" ? (
        <View testID="no-second-best"><Card style={{ padding: 14, gap: 8 }}>
          <Text variant="title-3">No other place left.</Text>
          <Text variant="body" color="text-2">Every place was turned down. {organiser ? "Add more places, open it to a vote or pick one yourself." : "The organiser will add more places or pick one."}</Text>
          {organiser ? (
            <>
              <Button variant="secondary" icon="plus" onPress={() => router.push(`/plan/${plan.id}/pitch` as never)} testID="new-options-pitch">Add places</Button>
              {r.next.also.includes("open_vote") ? (
                <Button variant="secondary" loading={busy === "open-vote"} onPress={() => void run("open-vote", () => api.call("updatePlan", { params: { planId: plan.id }, body: { mode: "open" } }))} testID="new-options-vote">Open it to a vote</Button>
              ) : null}
              {r.next.also.includes("just_pick") && d.pitches.some((p) => p.status === "active" && p.target) ? (
                <>
                  <Button variant="ghost" onPress={() => setPickOpen((v) => !v)} testID="new-options-pick">Pick one myself</Button>
                  {pickOpen ? d.pitches.filter((p) => p.status === "active" && p.target).map((p) => (
                    <Button key={p.id} variant="secondary" size="sm" loading={busy === p.id} testID={`just-pick-${p.id}`}
                      onPress={() => void run(p.id, () => api.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId: p.id, how: "pick" } } }), `/plan/${plan.id}/result?deciding=1`)}>{nameOfPitch(p.id)}</Button>
                  )) : null}
                </>
              ) : null}
            </>
          ) : null}
        </Card></View>
      ) : null}
      {!simple && organiser && r.ready && nextStep === "confirm" && r.winner ? (
        <Button key={r.winner.pitchId} onPress={() => void run("confirm", () => api.call("lockPlan", { params: { planId: plan.id } }), `/plan/${plan.id}/result?deciding=1`)} loading={busy === "confirm"} testID="flow-confirm">{`Confirm ${r.winner.name}`}</Button>
      ) : null}
      {err ? <Notice tone="error">{err}</Notice> : null}
    </View>
  );
}

