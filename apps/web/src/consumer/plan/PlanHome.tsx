"use client";
// The plan home (screen 23): one page that walks the crew from time, to pitches and votes, to
// "It's on" and the night. Private answers (budget, no-gos, who voted what) never show to others.
import { useEffect, useState, type ComponentProps } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { eventOffHeadline, ApiCallError, type ResponseOf } from "@tonightly/contracts";
import { UNDO_CALL_OFF_MS } from "../lib/optimistic";
import { Button, LoadingState, Text } from "@tonightly/ui-web/v2";
import { errorText, useSession } from "../session/SessionProvider";
import { Chat } from "./Chat";
import { Decided, LockPanel } from "./Decided";
import { ActionButton, ErrorState, Heading, LinkButton, Notice, Sheet } from "./kit";
import { LeaveBillNote } from "./LeaveBillNote";
import type { IDecideInitial } from "./IDecideHome";
import { Pitches, type PitchesInitial } from "./Pitches";
import { PinnedNote, type PinnedNoteInitial } from "./PinnedNote";
import { PlanHeader } from "./PlanHeader";
import { DeadlineControl, HideVotes, Invite, PendingJoins, PrivateNeeds, Seats, TimeAnswer, type PrivateNeedsInitial, type SeatsInitial, type TimeAnswerInitial } from "./PlanSections";
import { usePlan, type PlanData } from "./usePlan";
import { canBringBack, isOpen } from "./words";

// Only an "I decide" plan draws this, so it is fetched when one opens: the plan page's first screen stays under 300 KB.
const IDecideHome = dynamic(() => import("./IDecideHome").then((m) => m.IDecideHome), { loading: () => <div className="plw-page"><LoadingState label="Loading the plan" /></div> });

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
  seats?: SeatsInitial;
  chat?: ComponentProps<typeof Chat>["initial"];
  note?: PinnedNoteInitial;
  /** Just called off: the Undo line shows. */
  undo?: boolean;
  /** Just brought back: what the API said. */
  restored?: Restored;
  /** An "I decide" plan (plan/25). */
  ask?: IDecideInitial;
};

type Restored = ResponseOf<"restorePlan">["restored"];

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
  // Undo for a few seconds right after calling it off; then "Bring it back" (F17). Both use the same route.
  const [undo, setUndo] = useState(initial?.undo ?? false);
  const [restored, setRestored] = useState<Restored | null>(initial?.restored ?? null);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const meId = state.status === "signed-in" ? state.me.id : "";
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(false), UNDO_CALL_OFF_MS);
    return () => clearTimeout(t);
  }, [undo]);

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
  // plan/25: one place, yes or no, and the organiser decides. No pitches, votes or deadline to show.
  // One that ran out unconfirmed reads as over.
  if (plan.loop?.iDecide) return <IDecideHome data={data} view={plan.loop.iDecide} meId={meId} reload={reload} initial={initial?.ask} sendFirst={sp.get("send") === "ask"} />;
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
      else {
        setRestored(null);
        setUndo(true);
        await reload();
      }
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const bringBack = async () => {
    if (restoring) return;
    setRestoring(true);
    setRestoreError(null);
    try {
      const r = await api.call("restorePlan", { params: { planId: plan.id } });
      setUndo(false);
      setRestored(r.restored);
      await reload();
    } catch (e) {
      setRestoreError(errorText(e));
    } finally {
      setRestoring(false);
    }
  };
  const cancelled = plan.status === "cancelled";
  const comeBack = canBringBack(plan);

  return (
    <div className="plw-page plw-wide">
      <PlanHeader plan={plan} pitchCount={data.pitches.length} offTag={eventOffHeadline(data.pitches.find((p) => p.id === data.result?.winningPitchId)?.target?.eventStatus)} onChange={() => void reload()} />
      {cancelled && undo && comeBack ? (
        <div className="plw-row">
          <div className="plw-grow"><Notice tone="warning">You called the plan off. Everyone in it was told.</Notice></div>
          <Button kind="plain" onClick={() => void bringBack()} disabled={restoring}>Undo</Button>
        </div>
      ) : cancelled ? <Notice tone="warning">This plan was called off.</Notice> : null}
      {cancelled && comeBack && !undo ? (
        <section className="plw-card" aria-labelledby="back-h">
          <Heading id="back-h">Called it off by mistake?</Heading>
          <Text variant="body" color="2" as="p" className="plw-card-note">
            Bring it back before it starts. Places, votes and people stay as they were, and everyone is told it&apos;s back on. A cancelled booking stays cancelled.
          </Text>
          <div className="plw-row plw-card-body">
            <ActionButton onClick={() => void bringBack()} loading={restoring}>Bring it back</ActionButton>
          </div>
        </section>
      ) : null}
      {restoreError ? <Notice tone="error">{restoreError}</Notice> : null}
      {restored && !cancelled ? (
        restored.bookingStaysCancelled
          ? <Notice tone="warning">It&apos;s back on, decided but not booked. The venue booking stays cancelled: book again if you still want the table.</Notice>
          : <Notice tone="success">It&apos;s back on. Everyone in the plan was told.</Notice>
      ) : null}
      {plan.status === "expired" ? <Notice tone="plain">This plan ended without a decision.</Notice> : null}
      {justMade && open && organiser ? <Notice tone="success">Your plan is ready. Share the link so the crew can pitch and vote.</Notice> : null}
      {pitchFailed && open && organiser ? <Notice tone="warning">The spot you started from didn&apos;t go in as a pitch. Pitch it again, or another, below.</Notice> : null}

      <PinnedNote plan={plan} onChange={() => void reload()} initial={initial?.note} />
      {decided ? <Decided data={data} onChange={() => void reload()} initial={initial?.decided} /> : null}
      {open && organiser ? <Invite plan={plan} /> : null}
      <PendingJoins plan={plan} onChange={() => void reload()} />
      <Seats plan={plan} onChange={() => void reload()} initial={initial?.seats} />
      {open ? <TimeAnswer plan={plan} meId={meId} tick={data.tick} onChange={() => void reload()} initial={initial?.time} /> : null}
      {open && plan.myState !== "out" ? <PrivateNeeds plan={plan} initial={initial?.needs} /> : null}
      {plan.status !== "cancelled" ? <Pitches data={data} onChange={() => void reload()} patch={patch} initial={initial?.pitches} /> : null}
      <LockPanel key={plan.status} data={data} onChange={() => void reload()} initial={initial?.lock} />
      {open ? <DeadlineControl plan={plan} onChange={() => void reload()} initial={initial?.deadline} /> : null}
      {open ? <HideVotes plan={plan} onChange={() => void reload()} /> : null}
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
            ? "Everyone in the plan is told it's off. You can undo it for a few seconds, or bring it back later, before it starts. A booking you cancel stays cancelled."
            : organiser ? "The plan passes to the person who joined first. Your pitches and votes stop counting." : "Your pitches and votes stop counting. You can rejoin from the link while the plan is open."}
        </Text>
        {confirmLeave === "leave" && !open ? <LeaveBillNote planId={plan.id} meId={meId} /> : null}
        {actionError ? <Notice tone="error">{actionError}</Notice> : null}
        <div className="plw-row">
          <ActionButton onClick={() => void leave()} loading={busy}>{confirmLeave === "cancel" ? "Call it off" : "Leave"}</ActionButton>
          <Button kind="plain" onClick={() => setConfirmLeave(null)}>Keep it</Button>
        </div>
      </Sheet>
    </div>
  );
}
