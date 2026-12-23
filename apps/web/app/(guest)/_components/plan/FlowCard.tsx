"use client";

import { useState } from "react";
import { DECIDES_AT_CLOSE_LINE, skipsConfirm } from "@tonightly/contracts";
import { Button, Notice, Text } from "@tonightly/ui-web";
import { call } from "../../_lib/api";
import { errorText } from "../../_lib/errors";
import { inJoinAndPitch, isSimplyDecide, joinAndPitchLine, loopResultOf, organiserNext, waitingLine } from "../../_lib/flow";
import type { Pitch, Plan } from "../../_lib/types";
import type { PlanData, Track } from "./PlanHome";

export type FlowAct = "open" | "confirm" | "reject" | "open-vote" | string;

/** The flow card as pictures only: what shows for join and pitch, the wait, and Simply decide. */
export function FlowView({ plan, pitches, busy, err, onAct, now }: {
  plan: Plan;
  pitches: Pitch[];
  busy: FlowAct | null;
  err: string | null;
  onAct: (act: FlowAct, run: () => Promise<unknown>) => void;
  now?: Date;
}) {
  const r = loopResultOf(plan);
  const [pickOpen, setPickOpen] = useState(false);
  if (!plan.loop || !r || plan.status === "cancelled") return null;
  const organiser = plan.myRole === "organiser";
  const planId = plan.id;

  if (inJoinAndPitch(plan, now?.getTime())) {
    return (
      <section className="g-card" data-testid="join-pitch" aria-labelledby="g-flow-title">
        <Text variant="overline" color="primary" as="p">Join and pitch</Text>
        <Text variant="title-3" as="h2" id="g-flow-title">Add places first</Text>
        <div className="g-gap-sm"><Notice tone="dusk" icon="clock">{joinAndPitchLine(plan, now)}</Notice></div>
        {organiser ? (
          <div className="g-gap-md">
            <Button variant="ghost" loading={busy === "open"} data-testid="open-vote-now" onClick={() => onAct("open", () => call("updatePlan", { params: { planId }, body: { pitchUntil: null } }))}>Open the vote now</Button>
          </div>
        ) : null}
        {err ? <p className="g-error" role="alert">{err}</p> : null}
      </section>
    );
  }

  const wait = waitingLine(plan, now);
  const simple = isSimplyDecide(plan);
  const next = organiserNext(plan);
  const pick = r.winner;
  const canTurnDown = simple && plan.myState === "in" && !!pick && plan.status !== "locked";
  const live = pitches.filter((p) => p.status === "active" && p.target);

  if (!simple && !wait && !(organiser && r.ready && next === "confirm" && pick)) return null;
  if (simple && !pick && next !== "new_options") return null;

  return (
    <section className="g-card" data-testid="flow-panel" aria-labelledby="g-flow-title">
      {simple ? <Text variant="overline" color="primary" as="p">{organiser ? "Our pick for you" : "The suggestion"}</Text> : <Text variant="overline" color="primary" as="p" id="g-flow-title">Deciding</Text>}
      {!simple && wait ? <div data-testid="waiting-line"><Text variant="caption" color="text-2" as="p">{wait}</Text></div> : null}
      {organiser && skipsConfirm(plan.loop, now?.getTime()) ? <div data-testid="decides-at-close"><Text variant="caption" color="text-2" as="p">{DECIDES_AT_CLOSE_LINE}</Text></div> : null}
      {simple && pick ? (
        <div data-testid="suggestion">
          <div data-testid="suggestion-name"><Text variant="title-3" as="h2" id="g-flow-title">{pick.name}</Text></div>
          {r.reason ? <div data-testid="suggestion-reason"><Text variant="caption" color="text-2" as="p">{r.reason}</Text></div> : null}
          {r.runnerUp ? <div data-testid="suggestion-second"><Text variant="caption" color="muted" as="p">{`Second best: ${r.runnerUp.name}`}</Text></div> : null}
          <div className="g-row g-gap-md">
            {organiser && next !== "wait" ? (
              <Button loading={busy === "confirm"} data-testid="suggestion-confirm" onClick={() => onAct("confirm", () => call("lockPlan", { params: { planId } }))}>Go with this</Button>
            ) : null}
            {canTurnDown ? (
              <Button variant="secondary" loading={busy === "reject"} data-testid="suggestion-reject" onClick={() => onAct("reject", () => call("rejectOption", { params: { planId, pitchId: pick.pitchId } }))}>Not this one</Button>
            ) : null}
          </div>
          {!organiser ? <Text variant="caption" color="muted" as="p" className="g-gap-xs">Only the organiser decides.</Text> : null}
        </div>
      ) : null}
      {simple && !pick && next === "new_options" ? (
        <div data-testid="no-second-best">
          <Text variant="title-3" as="h2" id="g-flow-title">No other place left.</Text>
          <Text as="p" color="text-2" className="g-gap-xs">Every place was turned down. {organiser ? "Add more places, open it to a vote or pick one yourself." : "The organiser will add more places or pick one."}</Text>
          {organiser ? (
            <div className="g-gap-md">
              {r.next.also.includes("open_vote") ? (
                <Button variant="secondary" loading={busy === "open-vote"} data-testid="new-options-vote" onClick={() => onAct("open-vote", () => call("updatePlan", { params: { planId }, body: { mode: "open" } }))}>Open it to a vote</Button>
              ) : null}
              {r.next.also.includes("just_pick") && live.length ? (
                <>
                  <Button variant="ghost" data-testid="new-options-pick" onClick={() => setPickOpen((v) => !v)}>Pick one myself</Button>
                  {pickOpen ? live.map((p) => (
                    <Button key={p.id} variant="secondary" size="sm" loading={busy === p.id} data-testid={`just-pick-${p.id}`}
                      onClick={() => onAct(p.id, () => call("updatePlan", { params: { planId }, body: { lock: { pitchId: p.id, how: "pick" } } }))}>{p.target?.name}</Button>
                  )) : null}
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      {!simple && organiser && r.ready && next === "confirm" && pick ? (
        <div className="g-gap-md"><Button loading={busy === "confirm"} data-testid="flow-confirm" onClick={() => onAct("confirm", () => call("lockPlan", { params: { planId } }))}>{`Confirm ${pick.name}`}</Button></div>
      ) : null}
      {err ? <p className="g-error" role="alert">{err}</p> : null}
    </section>
  );
}

/** The flow card on the plan home: runs each write through `track` so polling cannot undo it. */
export function FlowCard({ data, track }: { data: PlanData; track: Track }) {
  const [busy, setBusy] = useState<FlowAct | null>(null);
  const [err, setErr] = useState<string | null>(null);
  function onAct(act: FlowAct, run: () => Promise<unknown>) {
    setBusy(act);
    setErr(null);
    track(run()).catch((e) => setErr(errorText(e))).finally(() => setBusy(null));
  }
  return <FlowView plan={data.plan} pitches={data.pitches} busy={busy} err={err} onAct={onAct} />;
}
