"use client";
// Square up: loads the plan and the Square up from the real routes, sends each tap as one call, and
// hands it all to the views. The organiser's screen reads again every 15 seconds, so a payer's
// "I've paid" tick shows up without a refresh.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SeenShare, SquareUpView } from "@tonightly/contracts";
import { useSession } from "@/src/consumer/session/SessionProvider";
import { ButtonLink } from "@/src/consumer/components/links";
import { isDecidedStatus, type NightCard } from "./card";
import { createSquareUp, discardSquareUp, loadLinkGuests, loadNight, loadSquareUp, notePosted, postToChat, sendShareAction, type LinkGuestsLoad, type ShareAction } from "./load";
import { EmptyBlock, LoadingState, NoAccess, ProblemBlock } from "./parts";
import type { SquareUpInput } from "./split";
import { CollectorView, PayerGoneView, PayerView, SetupView, messageFromView } from "./SquareUpView";
import "./night.css";

type State =
  | { status: "loading" }
  | { status: "no_access" }
  | { status: "error"; offline: boolean; message: string }
  | { status: "ready"; card: NightCard; su: SquareUpView | null; guests: LinkGuestsLoad };

export function SquareUpPage({ planId }: { planId: string }) {
  const { api, state: session } = useSession();
  const myId = session.me?.id ?? null;
  const [state, setState] = useState<State>({ status: "loading" });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [postBusy, setPostBusy] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  const [restartError, setRestartError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  // pf37a: the Square up without a payer that this person is replacing with a new one.
  const [replacing, setReplacing] = useState<string | null>(null);
  // One tap, one call: a double tap before the button greys out must not send a second one.
  const running = useRef(false);

  const load = useCallback(async () => {
    if (!myId) return;
    const [night, sq] = await Promise.all([loadNight(api, planId, myId), loadSquareUp(api, planId)]);
    if (night.kind === "no_access" || sq.kind === "no_access") return setState({ status: "no_access" });
    if (night.kind === "error") return setState({ status: "error", offline: night.offline, message: night.message });
    if (sq.kind === "error") return setState({ status: "error", offline: sq.offline, message: sq.message });
    // Only the organiser can list the guests who came by the link.
    const guests: LinkGuestsLoad = night.card.myRole === "organiser" && isDecidedStatus(night.card.status) ? await loadLinkGuests(api, planId) : { kind: "ok", guests: [] };
    setState({ status: "ready", card: night.card, su: sq.squareUp, guests });
  }, [api, planId, myId]);

  useEffect(() => {
    // load sets state only after the network answers.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const open = state.status === "ready" && state.su?.status === "open";
  useEffect(() => {
    if (!open) return;
    const tick = async () => {
      if (document.visibilityState !== "visible" || running.current) return;
      const r = await loadSquareUp(api, planId);
      if (r.kind === "ready") setState((s) => (s.status === "ready" ? { ...s, su: r.squareUp } : s));
    };
    const t = setInterval(() => void tick(), 15_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [open, api, planId]);

  const names = useMemo(() => (state.status === "ready" ? Object.fromEntries(state.card.people.map((p) => [p.id, p.name])) : {}), [state]);
  const setSu = (su: SquareUpView | null) => setState((s) => (s.status === "ready" ? { ...s, su } : s));

  if (state.status === "loading") return <LoadingState label="Opening Square up…" />;
  if (state.status === "no_access") return <NoAccess />;
  if (state.status === "error") return <ProblemBlock title="We couldn't load Square up" offline={state.offline} message={state.message} onRetry={() => { setState({ status: "loading" }); void load(); }} />;
  const { card, su, guests } = state;
  if (!isDecidedStatus(card.status)) {
    if (card.status === "cancelled" || card.status === "expired") {
      return <EmptyBlock title="This plan was called off." body="" action={<ButtonLink href={`/plans/${planId}`}>Back to the plan</ButtonLink>} />;
    }
    return <EmptyBlock title="Square up opens once the plan is on" body="When the crew has decided, you can split the bill here." action={<ButtonLink href={`/plans/${planId}`}>Back to the plan</ButtonLink>} />;
  }

  const create = async (input: SquareUpInput, payTo: string) => {
    if (running.current) return;
    running.current = true;
    setSharing(true);
    setError(null);
    const r = await createSquareUp(api, planId, input, payTo, card.venue?.name ?? null);
    if (!r.ok) {
      setError(r.message);
      setSharing(false);
      running.current = false;
      return;
    }
    setSu(r.squareUp);
    // The crew sees the amounts and the number in the plan chat. If that fails, the organiser's view says so and offers "Post again".
    const posted = await postToChat(api, planId, messageFromView(r.squareUp, names));
    if (posted) {
      const n = await notePosted(api, planId);
      if (n.ok) setSu(n.squareUp);
    }
    setSharing(false);
    running.current = false;
  };

  const act = async (userId: string, action: ShareAction, seen?: SeenShare) => {
    if (running.current) return;
    running.current = true;
    setBusy(`${userId}:${action}`);
    setError(null);
    const r = await sendShareAction(api, planId, userId, action, seen);
    if (r.ok) setSu(r.squareUp);
    else {
      setError(r.message);
      // The split moved on without us (someone else's tap): show it as it is now.
      void load();
    }
    setBusy(null);
    running.current = false;
  };

  const postAgain = async () => {
    if (!su || running.current) return;
    running.current = true;
    setPostBusy(true);
    setPostError(null);
    const ok = await postToChat(api, planId, messageFromView(su, names));
    if (ok) {
      const n = await notePosted(api, planId);
      if (n.ok) setSu(n.squareUp);
    } else setPostError("Still couldn't reach Plansy. Try again in a moment, or share it on WhatsApp.");
    setPostBusy(false);
    running.current = false;
  };

  const restart = async () => {
    if (running.current) return;
    running.current = true;
    setRestartError(null);
    const r = await discardSquareUp(api, planId);
    running.current = false;
    if (r.ok) setSu(null);
    else setRestartError(r.message);
  };

  const copy = async (text: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  };

  if (su === null || (su.payerGone && su.id === replacing)) {
    return <SetupView card={card} guests={guests.kind === "ok" ? guests.guests : []} guestsError={guests.kind === "error" ? guests.message : null} busy={sharing} error={error} onShare={(i, p) => void create(i, p)} />;
  }
  if (su.payerGone) return <PayerGoneView card={card} su={su} names={names} onStartNew={() => { setError(null); setReplacing(su.id); }} />;
  if (su.collectorId === card.myId) {
    return (
      <CollectorView card={card} su={su} names={names} busy={busy} error={error} postBusy={postBusy} postError={postError} restartError={restartError}
        onAct={(u, a) => void act(u, a)} onPostAgain={() => void postAgain()} onRestart={() => void restart()} />
    );
  }
  return <PayerView card={card} su={su} names={names} busy={busy !== null} error={error} onCopy={copy} onAsk={() => setError(null)} onMarkPaid={(seen) => void act(card.myId, "mark_paid", seen)} onPaidCash={(seen) => void act(card.myId, "paid_cash", seen)} />;
}

