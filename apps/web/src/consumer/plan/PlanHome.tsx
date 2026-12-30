"use client";
// The plan home (screen 23): one page that walks the crew from time, to pitches and votes, to
// "It's on" and the night. Private answers (budget, no-gos, who voted what) never show to others.
import { useEffect, useState, type ComponentProps } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { eventOffHeadline, placeShutHeadline, ApiCallError, type ResponseOf } from "@tonightly/contracts";
import { UNDO_CALL_OFF_MS } from "../lib/optimistic";
import { Button, LoadingState, Text } from "@tonightly/ui-web/v2";
import { errorText, useSession } from "../session/SessionProvider";
import { Chat } from "./Chat";
import type { Decided as DecidedPart, LockPanel as LockPart } from "./Decided";
import { ActionButton, ErrorState, Heading, LinkButton, Notice } from "./kit";
import { PageShape } from "./PageShape";
import { forgetPlans } from "./lastAnswer";
import { later } from "./later";
import type { IDecideInitial } from "./IDecideHome";
import { Fold } from "./Fold";
import { mainButton } from "./mainButton";
import { Pitches, preloadPitchParts, type PitchesInitial } from "./Pitches";
import { PinnedNote, type PinnedNoteInitial } from "./PinnedNote";
import { PlanHeader } from "./PlanHeader";
import { DeadlineControl, HideVotes, Invite, PendingJoins, PrivateNeeds, Seats, TimeAnswer, type PrivateNeedsInitial, type SeatsInitial, type TimeAnswerInitial } from "./PlanSections";
import { usePlan, type PlanData } from "./usePlan";
import { readSavedCard } from "../../../app/(consumer)/night/_night/savedCard";
import { nightStage, stillOut } from "../lib/night";
import { canBringBack, isDecided, isOpen, onTheNight, organiserAlone, stillAhead } from "./words";

// The header, the steps, your answer and the first card.
const loading = <PageShape label="Loading the plan" blocks={[212, 56, [96, 88, 124], 320]} className="plw-page plw-wide plw-shape-plan" />;
const LeaveSheet = later(() => import("./LeaveSheet").then((m) => m.LeaveSheet));
const IDecideHome = later(() => import("./IDecideHome").then((m) => m.IDecideHome), loading);
// The result and the lock panel need the plan first, so their code is fetched beside it, not with the page.
const Decided = later(() => import("./Decided").then((m) => m.Decided), <LoadingState label="Loading the result" />);
const LockPanel = later(() => import("./Decided").then((m) => m.LockPanel));
/** For tests that draw the page without effects: fetches the parts that load after the first screen. */
export const preloadPlanParts = () => Promise.all([IDecideHome.preload(), LeaveSheet.preload(), Decided.preload(), LockPanel.preload(), preloadPitchParts()]);

/** A state to start the page in, part by part. Tests and the screenshot script use it to draw a
 * state without the API. The pages never pass it. */
export type PlanHomeInitial = {
  data?: PlanData;
  error?: ApiCallError | Error;
  confirm?: "cancel" | "leave";
  time?: TimeAnswerInitial;
  needs?: PrivateNeedsInitial;
  pitches?: PitchesInitial;
  lock?: ComponentProps<typeof LockPart>["initial"];
  decided?: ComponentProps<typeof DecidedPart>["initial"];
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
  // Calling off a saved table: the words the organiser sends the venue (Plansy sends nothing).
  const [venue, setVenue] = useState<string[]>([]);
  const meId = state.status === "signed-in" ? state.me.id : "";
  // M8-10: "It's on" settles in only for someone who was watching while it was open.
  const [sawOpen, setSawOpen] = useState(false);
  if (!sawOpen && data && isOpen(data.plan.status)) setSawOpen(true);
  // Fetched while the plan itself is being read, so no plan waits twice.
  useEffect(() => { for (const part of [IDecideHome, Decided, LockPanel]) part.preload().catch(() => undefined); }, []);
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
          <>
            <ErrorState kind={error instanceof ApiCallError && error.code === "network" ? "network" : "broke"} what="this plan" onAction={() => void reload()} />
            {/* The night page opens from the copy this browser keeps. */}
            {readSavedCard(meId, planId, Date.now()) ? <div className="plw-row plw-center"><LinkButton href={`/night/${planId}`} kind="tinted">Open the saved copy of the night</LinkButton></div> : null}
          </>
        )}
      </div>
    );
  }
  if (!data) return loading;

  const { plan } = data;
  // plan/25: one place, yes or no, and the organiser decides. No pitches, votes or deadline to show.
  // One that ran out unconfirmed reads as over.
  if (plan.loop?.iDecide) return <IDecideHome data={data} view={plan.loop.iDecide} meId={meId} reload={reload} initial={initial?.ask} sendFirst={sp.get("send") === "ask"} />;
  const open = isOpen(plan.status);
  const organiser = plan.myRole === "organiser";
  const decided = !open && data.result;
  const won = data.pitches.find((p) => p.id === data.result?.winningPitchId)?.target;

  const leave = async () => {
    setBusy(true);
    setActionError(null);
    try {
      if (confirmLeave === "cancel") setVenue(((await api.call("cancelPlan", { params: { planId: plan.id } })).toSend ?? []).map((t) => t.messageToSend));
      else await api.call("removeMember", { params: { planId: plan.id, userId: meId } });
      setConfirmLeave(null);
      if (confirmLeave === "leave") {
        forgetPlans(plan.id);
        router.push("/plans");
      }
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
      setVenue([]);
      setRestored(r.restored);
      await reload();
    } catch (e) {
      setRestoreError(errorText(e));
    } finally {
      setRestoring(false);
    }
  };
  const cancelled = plan.status === "cancelled";
  const stage = nightStage({ ...plan, startsAt: won?.startsAt });
  // Tonight the way into the night comes before a seat that is kept.
  const main = stillOut(stage) ? null : mainButton(data);
  const seatKept = main === "seat";
  const alone = organiserAlone(plan);
  // Its planned end has passed without a table: "Booked" is no longer a step to come.
  const ended = (stage === "late" || stage === "ended" || stage === "over") && plan.status !== "booked";
  const settings = organiser && stillAhead(plan.status);
  const note = plan.loop?.pinnedNote;
  const noteCard = !settings && note ? <PinnedNote plan={plan} onChange={() => void reload()} initial={initial?.note} /> : null;
  const invite = <Invite plan={plan} main={main === "share"} />;
  const pitches = <Pitches data={data} main={main === "pitch"} onChange={() => void reload()} patch={patch} initial={initial?.pitches} />;
  const seats = <Seats plan={plan} part="line" main={seatKept} onChange={() => void reload()} initial={organiser ? undefined : initial?.seats} />;
  const comeBack = canBringBack(plan);

  return (
    <div className="plw-page plw-wide">
      <PlanHeader plan={plan} pitchCount={data.pitches.length} bookable={!ended && (!won || !!data.pitches.find((p) => p.id === data.result?.winningPitchId)?.placeId)} offTag={eventOffHeadline(won?.eventStatus) ?? placeShutHeadline(won?.placeStatus)} stage={stage} onChange={() => void reload()} />
      {cancelled && undo && comeBack ? (
        <div className="plw-row">
          <div className="plw-grow"><Notice tone="warning">You called the plan off. Everyone in it was told.</Notice></div>
          <Button kind="plain" onClick={() => void bringBack()} disabled={restoring}>Undo</Button>
        </div>
      ) : cancelled ? <Notice tone="warning">{organiser ? "This plan was called off." /* the role may have passed to this reader since */ : "The organiser called this plan off."}</Notice> : null}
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
      {venue.length || restoreError ? (
        <>
          {venue.map((words) => <Notice key={words} tone="warning">Plansy has not told the venue. Send them this, or say it on a call: <q>{words}</q></Notice>)}
          {restoreError ? <Notice tone="error">{restoreError}</Notice> : null}
        </>
      ) : null}
      {restored && !cancelled ? (
        restored.bookingStaysCancelled
          ? <Notice tone="warning">It&apos;s back on, decided but not booked. The venue booking stays cancelled: book again if you still want the table.</Notice>
          : <Notice tone="success">It&apos;s back on. Everyone in the plan was told.</Notice>
      ) : null}
      {plan.status === "expired" ? <Notice tone="plain">This plan ran out of time, so it closed.</Notice> : null}
      {plan.status === "expired" ? <div className="plw-pad"><LinkButton href="/plans/new" icon="plus">Start a plan</LinkButton></div> : null}
      {justMade && open && organiser ? <Notice tone="success">Your plan is ready. Share the link so the crew can {plan.loop?.mode === "simple" ? "pick a place" : "pitch and vote"}.</Notice> : null}
      {pitchFailed && open && organiser ? <Notice tone="warning">The spot you started from didn&apos;t go in as a pitch. Pitch it again, or another, below.</Notice> : null}

      {/* While people vote, the vote is first (F2). A seat kept for you runs out, so only that comes before it. */}
      {seatKept ? seats : null}
      {open ? pitches : noteCard}
      {open ? noteCard : null}
      {decided ? <Decided data={data} main={!seatKept} onChange={() => void reload()} initial={initial?.decided} settle={sawOpen} /> : isDecided(plan.status) ? (
        // The answer about the place did not come. The way to the night does not wait for it.
        <section className="plw-card plw-stack" aria-labelledby="noplace-h" data-testid="no-result">
          <Heading id="noplace-h">We can&apos;t show the place right now</Heading>
          <Text variant="body" color="2" as="p">This page keeps trying by itself.</Text>
          {onTheNight(plan) ? <div className="plw-row"><LinkButton href={`/night/${plan.id}`} kind={stillOut(stage) ? "filled" : "tinted"}>Open the night</LinkButton></div> : null}
        </section>
      ) : null}
      <PendingJoins plan={plan} onChange={() => void reload()} />
      {open && organiser && alone ? invite : null}
      <LockPanel key={plan.status} data={data} main={main === "lock"} onChange={() => void reload()} initial={initial?.lock} />
      {seatKept ? null : seats}
      {open ? <TimeAnswer plan={plan} meId={meId} tick={data.tick} onChange={() => void reload()} initial={initial?.time} /> : null}
      {open && plan.myState !== "out" ? <PrivateNeeds plan={plan} initial={initial?.needs} /> : null}
      {open && !(organiser && alone) ? invite : null}
      {!open && !cancelled && data.pitches.length ? <Fold id="all-pitches" title="All the places" note={`${data.pitches.length} ${data.pitches.length === 1 ? "was" : "were"} pitched`}>{pitches}</Fold> : null}
      <Chat plan={plan} meId={meId} tick={data.tick} initial={initial?.chat} />
      {settings ? (
        <Fold id="settings" title="Plan settings" note={open ? "Your note, most people, when voting closes, hidden votes" : "Your note, most people"} open={!!(initial?.note || initial?.seats || initial?.deadline)}>
          <PinnedNote plan={plan} onChange={() => void reload()} initial={initial?.note} />
          <Seats plan={plan} part="limit" onChange={() => void reload()} initial={initial?.seats} />
          {open ? <DeadlineControl plan={plan} onChange={() => void reload()} initial={initial?.deadline} /> : null}
          {open ? <HideVotes plan={plan} onChange={() => void reload()} /> : null}
        </Fold>
      ) : null}

      {stillAhead(plan.status) ? (
        <div className="plw-row plw-center plw-pad">
          {organiser ? <ActionButton kind="plain" danger onClick={() => setConfirmLeave("cancel")}>Call the plan off</ActionButton> : null}
          {/* Alone and decided, leaving would call it off without the words for the venue: "Call the plan off" gives them. */}
          {organiser && !open && !plan.members.some((m) => m.joinApproved && m.userId !== meId) ? null : <Button kind="plain" onClick={() => setConfirmLeave("leave")}>Leave this plan</Button>}
        </div>
      ) : null}

      <LeaveSheet what={confirmLeave} organiser={organiser} open={open} planId={plan.id} meId={meId} error={actionError} busy={busy} onConfirm={() => void leave()} onClose={() => setConfirmLeave(null)} />
    </div>
  );
}
