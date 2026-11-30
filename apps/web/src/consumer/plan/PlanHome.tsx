"use client";
// The plan home (screen 23): one page that walks the crew from time, to pitches and votes, to
// "It's on" and the night. Private answers (budget, no-gos, who voted what) never show to others.
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ApiCallError } from "@tonightly/contracts";
import { Button, ErrorState, Notice, Sheet, Text } from "@tonightly/ui-web";
import { ButtonLink } from "../components/links";
import { errorText, useSession } from "../session/SessionProvider";
import { Chat } from "./Chat";
import { Decided, LockPanel } from "./Decided";
import { Pitches } from "./Pitches";
import { PlanHeader } from "./PlanHeader";
import { DeadlineControl, Invite, PendingJoins, PrivateNeeds, TimeAnswer } from "./PlanSections";
import { usePlan } from "./usePlan";
import { isOpen } from "./words";

export function PlanHome({ planId }: { planId: string }) {
  const { state, api } = useSession();
  const router = useRouter();
  const sp = useSearchParams();
  const justMade = sp.get("invite") === "1";
  const pitchFailed = sp.get("pitch") === "failed";
  const { data, error, reload, patch } = usePlan(planId);
  const [confirmLeave, setConfirmLeave] = useState<"cancel" | "leave" | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const meId = state.status === "signed-in" ? state.me.id : "";

  const missing = !!error && error instanceof ApiCallError && (error.code === "not_found" || error.code === "forbidden");
  // Not found also after it has loaded: removed from the plan, or the plan is gone.
  if (error && (!data || missing)) {
    return (
      <div className="c-wrap c-narrow" style={{ paddingTop: "2rem" }}>
        {missing ? (
          <div className="c-stack">
            <Text variant="title-2" as="h1">We can&apos;t find that plan</Text>
            <Text variant="body" color="text-2" as="p">It may have ended, or you&apos;re not in it. Ask the organiser for the link.</Text>
            <ButtonLink href="/plans">Your plans</ButtonLink>
          </div>
        ) : (
          <ErrorState kind={error instanceof ApiCallError && error.code === "network" ? "network" : "broke"} onAction={() => void reload()} />
        )}
      </div>
    );
  }
  if (!data) return <div className="c-wrap" style={{ paddingTop: "3rem" }}><span className="tn-spinner tn-spinner-primary" aria-label="Loading the plan" /></div>;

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
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.25rem", maxWidth: 820 }}>
      <PlanHeader plan={plan} pitchCount={data.pitches.length} onChange={() => void reload()} />
      {plan.status === "cancelled" ? <Notice tone="warning">This plan was called off.</Notice> : null}
      {plan.status === "expired" ? <Notice tone="plain">This plan ended without a decision.</Notice> : null}
      {justMade && open && organiser ? <Notice tone="success">Your plan is ready. Share the link so the crew can pitch and vote.</Notice> : null}
      {pitchFailed && open && organiser ? <Notice tone="warning">The spot you started from isn&apos;t listed any more, so it wasn&apos;t pitched. Pitch another below.</Notice> : null}

      {decided ? <Decided data={data} onChange={() => void reload()} /> : null}
      {open && organiser ? <Invite plan={plan} /> : null}
      <PendingJoins plan={plan} onChange={() => void reload()} />
      {open ? <TimeAnswer plan={plan} meId={meId} tick={data.tick} onChange={() => void reload()} /> : null}
      {open && plan.myState !== "out" ? <PrivateNeeds plan={plan} /> : null}
      {plan.status !== "cancelled" ? <Pitches data={data} onChange={() => void reload()} patch={patch} /> : null}
      <LockPanel key={plan.status} data={data} onChange={() => void reload()} />
      {open ? <DeadlineControl plan={plan} onChange={() => void reload()} /> : null}
      {open && !organiser ? <Invite plan={plan} /> : null}
      <Chat plan={plan} meId={meId} tick={data.tick} />

      {open || plan.status === "locked" ? (
        <div className="c-wrap-row" style={{ justifyContent: "center" }}>
          {organiser ? <button type="button" className="c-link-btn" style={{ color: "var(--error)" }} onClick={() => setConfirmLeave("cancel")}>Call the plan off</button> : null}
          <button type="button" className="c-link-btn" onClick={() => setConfirmLeave("leave")}>Leave this plan</button>
        </div>
      ) : null}

      <Sheet open={!!confirmLeave} title={confirmLeave === "cancel" ? "Call the plan off?" : "Leave this plan?"} onClose={() => setConfirmLeave(null)}>
        <div className="c-stack">
          <Text variant="body" color="text-2" as="p">
            {confirmLeave === "cancel"
              ? "Everyone in the plan is told it's off. This can't be undone, but you can start a new plan any time."
              : organiser ? "The plan passes to the person who joined first. Your pitches and votes stop counting." : "Your pitches and votes stop counting. You can rejoin from the link while the plan is open."}
          </Text>
          {actionError ? <Notice tone="error">{actionError}</Notice> : null}
          <div className="c-wrap-row">
            <Button variant={confirmLeave === "cancel" ? "danger" : "primary"} onClick={leave} loading={busy}>{confirmLeave === "cancel" ? "Call it off" : "Leave"}</Button>
            <Button variant="ghost" onClick={() => setConfirmLeave(null)}>Keep it</Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
