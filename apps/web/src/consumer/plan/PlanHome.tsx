"use client";
// The plan home (screen 23): one page that walks the crew from time, to pitches and votes, to
// "It's on" and the night. Private answers (budget, no-gos, who voted what) never show to others.
import { useState, type ComponentProps } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ApiCallError } from "@tonightly/contracts";
import { Button, LoadingState, Text } from "@tonightly/ui-web/v2";
import { errorText, useSession } from "../session/SessionProvider";
import { Chat } from "./Chat";
import { Decided, LockPanel } from "./Decided";
import { ActionButton, ErrorState, Heading, LinkButton, Notice, Sheet } from "./kit";
import { Pitches, type PitchesInitial } from "./Pitches";
import { PlanHeader } from "./PlanHeader";
import { DeadlineControl, Invite, PendingJoins, PrivateNeeds, TimeAnswer, type PrivateNeedsInitial, type TimeAnswerInitial } from "./PlanSections";
import { usePlan, type PlanData } from "./usePlan";
import { isOpen } from "./words";

/** A state to start the page in, part by part. Tests and the screenshot script use it to draw a
 * state without the API. The pages never pass it. */
export type PlanHomeInitial = {
  data?: PlanData;
  error?: ApiCallError | Error;
  confirm?: "cancel" | "leave";
  time?: TimeAnswerInitial;
  needs?: PrivateNeedsInitial;
  pitches?: PitchesInitial;
  lock?: ComponentProps<typeof LockPanel>["initial"];
  decided?: ComponentProps<typeof Decided>["initial"];
  deadline?: ComponentProps<typeof DeadlineControl>["initial"];
  chat?: ComponentProps<typeof Chat>["initial"];
};

export function PlanHome({ planId, initial }: { planId: string; initial?: PlanHomeInitial }) {
  const { state, api } = useSession();
  const router = useRouter();
  const sp = useSearchParams();
  const justMade = sp.get("invite") === "1";
  const pitchFailed = sp.get("pitch") === "failed";
  const live = usePlan(planId);
  const { reload, patch } = live;
  const data = live.data ?? initial?.data ?? null;
  const error = live.error ?? initial?.error ?? null;
  const [confirmLeave, setConfirmLeave] = useState<"cancel" | "leave" | null>(initial?.confirm ?? null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const meId = state.status === "signed-in" ? state.me.id : "";

  const missing = !!error && error instanceof ApiCallError && (error.code === "not_found" || error.code === "forbidden");
  // Not found also after it has loaded: removed from the plan, or the plan is gone.
  if (error && (!data || missing)) {
    return (
      <div className="plw-page plw-narrow">
        {missing ? (
          <div className="plw-stack plw-pad">
            <Heading level={1} variant="title-2">We can&apos;t find that plan</Heading>
            <Text variant="body" color="2" as="p">It may have ended, or you&apos;re not in it. Ask the organiser for the link.</Text>
            <div><LinkButton href="/plans">Your plans</LinkButton></div>
          </div>
        ) : (
          <ErrorState kind={error instanceof ApiCallError && error.code === "network" ? "network" : "broke"} onAction={() => void reload()} />
        )}
      </div>
    );
  }
  if (!data) return <div className="plw-page"><LoadingState label="Loading the plan" /></div>;

  const { plan } = data;
  const open = isOpen(plan.status);
  const organiser = plan.myRole === "organiser";
  const decided = !open && data.result;

  const leave = async () => {
    setBusy(true);
    setActionError(null);
    try {
      if (confirmLeave === "cancel") await api.call("cancelPlan", { params: { planId: plan.id } });
      else await api.call("removeMember", { params: { planId: plan.id, userId: meId } });
      setConfirmLeave(null);
      if (confirmLeave === "leave") router.push("/plans");
      else await reload();
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="plw-page plw-wide">
      <PlanHeader plan={plan} pitchCount={data.pitches.length} onChange={() => void reload()} />
      {plan.status === "cancelled" ? <Notice tone="warning">This plan was called off.</Notice> : null}
      {plan.status === "expired" ? <Notice tone="plain">This plan ended without a decision.</Notice> : null}
      {justMade && open && organiser ? <Notice tone="success">Your plan is ready. Share the link so the crew can pitch and vote.</Notice> : null}
      {pitchFailed && open && organiser ? <Notice tone="warning">The spot you started from didn&apos;t go in as a pitch. Pitch it again, or another, below.</Notice> : null}

      {decided ? <Decided data={data} onChange={() => void reload()} initial={initial?.decided} /> : null}
      {open && organiser ? <Invite plan={plan} /> : null}
      <PendingJoins plan={plan} onChange={() => void reload()} />
      {open ? <TimeAnswer plan={plan} meId={meId} tick={data.tick} onChange={() => void reload()} initial={initial?.time} /> : null}
      {open && plan.myState !== "out" ? <PrivateNeeds plan={plan} initial={initial?.needs} /> : null}
      {plan.status !== "cancelled" ? <Pitches data={data} onChange={() => void reload()} patch={patch} initial={initial?.pitches} /> : null}
      <LockPanel key={plan.status} data={data} onChange={() => void reload()} initial={initial?.lock} />
      {open ? <DeadlineControl plan={plan} onChange={() => void reload()} initial={initial?.deadline} /> : null}
      {open && !organiser ? <Invite plan={plan} /> : null}
      <Chat plan={plan} meId={meId} tick={data.tick} initial={initial?.chat} />

      {open || plan.status === "locked" ? (
        <div className="plw-row plw-center plw-pad">
          {organiser ? <ActionButton kind="plain" danger onClick={() => setConfirmLeave("cancel")}>Call the plan off</ActionButton> : null}
          <Button kind="plain" onClick={() => setConfirmLeave("leave")}>Leave this plan</Button>
        </div>
      ) : null}

      <Sheet open={!!confirmLeave} title={confirmLeave === "cancel" ? "Call the plan off?" : "Leave this plan?"} onClose={() => setConfirmLeave(null)}>
        <Text variant="body" color="2" as="p">
          {confirmLeave === "cancel"
            ? "Everyone in the plan is told it's off. This can't be undone, but you can start a new plan any time."
            : organiser ? "The plan passes to the person who joined first. Your pitches and votes stop counting." : "Your pitches and votes stop counting. You can rejoin from the link while the plan is open."}
        </Text>
        {actionError ? <Notice tone="error">{actionError}</Notice> : null}
        <div className="plw-row">
          <ActionButton onClick={() => void leave()} loading={busy}>{confirmLeave === "cancel" ? "Call it off" : "Leave"}</ActionButton>
          <Button kind="plain" onClick={() => setConfirmLeave(null)}>Keep it</Button>
        </div>
      </Sheet>
    </div>
  );
}
