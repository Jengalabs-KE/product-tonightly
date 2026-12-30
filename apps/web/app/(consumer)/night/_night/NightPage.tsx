"use client";
// The night page: loads the plan from the real routes, keeps "who is here" fresh, and hands it all to
// NightView. Opens from the copy saved on this browser when there is no connection.
import { useCallback, useEffect, useRef, useState } from "react";
import type { NightView as Marks } from "@tonightly/contracts";
import { useSession } from "@/src/consumer/session/SessionProvider";
import { hasEnded, phaseOf, type NightCard } from "./card";
import { askCrewHomeSafe, loadMarks, loadNight, loadTravel, readSavedCard, saveCard, saveTravel, savedAgo, sendHere, sendHomeSafe, type AskResult, type MarkResult, type NightLoad } from "./load";
import { EmptyBlock, LoadingState, NoAccess, ProblemBlock } from "./parts";
import { NightView, type SaidKey } from "./NightView";
import { MemberAlbum } from "./Album";
import { createTapGuard, type TapKey } from "./tapGuard";
import "./night.css";

type State =
  | { status: "loading" }
  | { status: "ready"; card: NightCard; savedAt: number | null }
  | { status: "no_access" }
  | { status: "error"; offline: boolean; message: string };

/** Ticks once a minute, so "leave in 25 min" and the phase stay right while the page is open. */
function useClock(): number {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setT(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  return t;
}

export function NightPage({ planId }: { planId: string }) {
  const { api, state: session } = useSession();
  const myId = session.me?.id ?? null;
  const now = useClock();
  const [state, setState] = useState<State>({ status: "loading" });
  const [marks, setMarks] = useState<Marks | null>(null);
  const [marksError, setMarksError] = useState<string | null>(null);
  const [travel, setTravel] = useState<number | null>(null);
  const [hereBusy, setHereBusy] = useState(false);
  const [safeBusy, setSafeBusy] = useState(false);
  const [tapError, setTapError] = useState<string | null>(null);
  const [askBusy, setAskBusy] = useState(false);
  const [askNote, setAskNote] = useState<{ text: string; sent: boolean } | null>(null);
  const [tapErrorAt, setTapErrorAt] = useState<"ask" | undefined>();
  const run = useRef(0);
  /** When the load that is still out began; 0 when none is. */
  const out = useRef(0);
  const guard = useRef(createTapGuard());
  /** The line that says a tap went, once it is drawn: the keyboard goes there, unless it has moved on. */
  const [went, setWent] = useState<{ key: SaidKey } | null>(null);
  useEffect(() => {
    if (!went) return;
    const at = document.activeElement;
    if (at && at !== document.body && (!at.closest('[data-testid="on-the-night"]') || at.closest('[data-testid="venue-numbers"]'))) return;
    document.querySelector<HTMLElement>(`[data-said="${went.key}"]`)?.focus({ preventScroll: true });
  }, [went]);

  const load = useCallback(async () => {
    if (!myId) return;
    const mine = ++run.current;
    out.current = Date.now();
    const r: NightLoad = await loadNight(api, planId, myId);
    if (mine !== run.current) return;
    out.current = 0;
    setTravel(loadTravel(myId, planId));
    if (r.kind === "ready") {
      saveCard(r.card, Date.now());
      setState({ status: "ready", card: r.card, savedAt: null });
    } else if (r.kind === "no_access") {
      setState({ status: "no_access" });
    } else {
      // No connection: the saved copy, if this browser has one for this plan and this person.
      const saved = r.offline ? readSavedCard(myId, planId, Date.now()) : null;
      // A copy that is on the page stays there, whatever the later look says.
      setState((was) => saved ? { status: "ready", card: saved.card, savedAt: saved.savedAt } : was.status === "ready" ? was : { status: "error", offline: r.offline, message: r.message });
    }
  }, [api, planId, myId]);

  useEffect(() => {
    // load sets state only after the network answers.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  // Not the live night: a saved copy, or none. It is asked for again by itself, so that "I'm home safe" comes back:
  // when the connection returns, when the page is looked at again, and every 15 seconds.
  const notLive = state.status === "error" || (state.status === "ready" && state.savedAt !== null);
  useEffect(() => {
    if (!notLive) return;
    const again = () => { if (document.visibilityState === "visible") void load(); };
    // One that is slow to answer is waited for, a while.
    const t = setInterval(() => { if (!out.current || Date.now() - out.current > 45_000) again(); }, 15_000);
    window.addEventListener("online", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      clearInterval(t);
      window.removeEventListener("online", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, [notLive, load]);

  const card = state.status === "ready" ? state.card : null;
  const live = state.status === "ready" && state.savedAt === null;
  // The night is on from the first "We're here", which the plan read earlier may not say yet.
  const phase = card ? phaseOf(marks?.here.length ? { ...card, status: card.status === "cancelled" || card.status === "expired" ? card.status : "happened" } : card, now) : null;
  const wantMarks = live && (phase === "soon" || phase === "on" || (phase !== null && hasEnded(phase)));

  const readMarks = useCallback(async () => {
    const r = await loadMarks(api, planId);
    if (r.kind === "ok") {
      setMarks(r.view);
      setMarksError(null);
    } else {
      setMarksError(r.message);
    }
  }, [api, planId]);

  useEffect(() => {
    if (!wantMarks) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void readMarks();
    const tick = () => document.visibilityState === "visible" && void readMarks();
    const t = setInterval(tick, 15_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [wantMarks, readMarks]);

  if (state.status === "loading") return <LoadingState label="Opening your night…" />;
  if (state.status === "no_access") return <NoAccess />;
  if (state.status === "error") return <ProblemBlock offline={state.offline} message={state.message} onRetry={() => { setState({ status: "loading" }); void load(); }} />;
  if (!card || phase === null) return <EmptyBlock title="Nothing here yet" body="This plan has no night to show." />;

  // One send at a time per button: the guard answers at once, before the page has redrawn.
  const tap = async (key: TapKey, send: typeof sendHere, busy: (b: boolean) => void) => {
    if (guard.current.busy(key)) return;
    busy(true);
    setTapError(null);
    let r: MarkResult | null;
    try {
      r = await guard.current.run(key, () => send(api, planId));
    } catch {
      r = { ok: false, message: "That didn't work on our side. Try again in a moment." };
    } finally {
      busy(false);
    }
    if (r === null) return;
    if (r.ok) {
      setMarks(r.view);
      setWent({ key: key as SaidKey });
    } else {
      setTapErrorAt(undefined);
      setTapError(r.message);
    }
  };

  // "Home safe?" to the crew: one call per tap, through the same guard. The server keeps the limit.
  const askCrew = async () => {
    if (guard.current.busy("askCrew")) return;
    setAskBusy(true);
    setTapError(null);
    setAskNote(null);
    let r: AskResult | null;
    try {
      r = await guard.current.run("askCrew", () => askCrewHomeSafe(api, planId, card.tz));
    } catch {
      r = { ok: false, message: "That didn't work on our side. Try again in a moment." };
    } finally {
      setAskBusy(false);
    }
    if (r === null) return;
    if (r.ok) {
      setMarks(r.view);
      setAskNote({ text: r.note, sent: r.sent });
      setWent({ key: "ask" });
    } else {
      setTapErrorAt("ask");
      setTapError(r.message);
    }
  };

  return (
    <NightView
      card={card}
      now={now}
      phase={phase}
      travelMin={travel}
      onTravel={(m) => {
        setTravel(m);
        if (myId) saveTravel(myId, planId, m);
      }}
      marks={marks}
      marksError={marksError}
      onRetryMarks={() => void readMarks()}
      onHere={() => void tap("here", sendHere, setHereBusy)}
      hereBusy={hereBusy}
      onHomeSafe={() => void tap("homeSafe", sendHomeSafe, setSafeBusy)}
      homeSafeBusy={safeBusy}
      tapError={tapError}
      tapErrorAt={tapErrorAt}
      onAskCrew={() => void askCrew()}
      askBusy={askBusy}
      askNote={askNote}
      savedNote={state.savedAt !== null ? savedAgo(state.savedAt, now) : null}
      album={card.status === "happened" ? <MemberAlbum api={api} planId={planId} /> : undefined}
    />
  );
}
