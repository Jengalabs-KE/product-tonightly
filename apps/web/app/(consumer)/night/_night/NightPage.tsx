"use client";
// The night page: loads the plan from the real routes, keeps "who is here" fresh, and hands it all to
// NightView. Opens from the copy saved on this browser when there is no connection, and when the answer is slow or fails.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { NightView as Marks } from "@tonightly/contracts";
import { useSession } from "@/src/consumer/session/SessionProvider";
import { copyTooOld, hasEnded, keepVenue, phaseOf, withPlace, type NightCard } from "./card";
import { askCrewHomeSafe, dropCard, loadMarks, loadNight, loadPlace, loadTravel, readSavedCard, saveCard, saveTravel, savedAgo, sendHere, sendHomeSafe, type AskResult, type MarkResult, type NightLoad, type PlaceAnswer } from "./load";
import { EmptyBlock, LoadingState, NoAccess, ProblemBlock } from "./parts";
import { GoingHome, NightView, type SaidKey } from "./NightView";
import { MemberAlbum } from "./Album";
import { useSteady } from "./steady";
import { createTapGuard, type TapKey } from "./tapGuard";
import "./night.css";

type State =
  | { status: "loading" }
  /** `savedAt`: a saved copy, from then; null when it is live. `offline`: there is no connection, so nothing can be sent. */
  | { status: "ready"; card: NightCard; savedAt: number | null; offline?: boolean }
  | { status: "no_access" }
  | { status: "error"; offline: boolean; message: string; slow?: boolean };

/** An answer that takes longer than this: the saved copy is shown meanwhile. */
const COPY_AFTER_MS = 1000;
/** And with no copy, the page says after this long that it is slow. */
const SLOW_AFTER_MS = 10_000;
/** Is one still out? One that is slow to answer is waited for, a while. */
const stillOut = (since: number) => since > 0 && Date.now() - since <= 45_000;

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
  const [tapErrors, setTapErrors] = useState(0);
  const run = useRef(0);
  /** When the load that is still out began; 0 when none is. */
  const out = useRef(0);
  const placeOut = useRef(0);
  const isLive = useRef(false);
  const guard = useRef(createTapGuard());
  const box = useSteady<HTMLDivElement>();
  /** The line that says a tap went, once it is drawn: the keyboard goes there, unless it has moved on. */
  const [went, setWent] = useState<{ key: SaidKey } | null>(null);
  useEffect(() => {
    if (!went) return;
    const at = document.activeElement;
    if (at && at !== document.body && (!at.closest('[data-testid="on-the-night"]') || at.closest('[data-testid="venue-numbers"]'))) return;
    document.querySelector<HTMLElement>(`[data-said="${went.key}"]`)?.focus({ preventScroll: true });
  }, [went]);

  /** Puts the place's answer on the page when it comes. */
  const takePlace = useCallback((asked: Promise<PlaceAnswer>) => {
    placeOut.current = Date.now();
    void asked.then((place) => {
      placeOut.current = 0;
      if (!place) return;
      setState((was) => was.status !== "ready" || !was.card.placeLate ? was : { ...was, card: place === "gone" ? { ...was.card, placeLate: undefined } : withPlace(was.card, place) });
    });
  }, []);

  const load = useCallback(async () => {
    if (!myId) return;
    const mine = ++run.current;
    out.current = Date.now();
    const r: NightLoad = await loadNight(api, planId, myId);
    // An earlier question can be answered first: that is good enough until the page is live.
    if (mine !== run.current && (isLive.current || r.kind !== "ready")) return;
    if (mine === run.current) out.current = 0;
    const saved = readSavedCard(myId, planId, Date.now());
    setTravel(loadTravel(myId, planId));
    if (r.kind === "ready") {
      isLive.current = true;
      setState({ status: "ready", card: keepVenue(r.card, saved?.card ?? null), savedAt: null });
      if (r.place) takePlace(r.place);
    } else if (r.kind === "no_access") {
      dropCard(myId, planId);
      setState({ status: "no_access" });
    } else {
      // The saved copy, if this browser has one for this plan and this person. What is on the page stays there.
      setState((was) => was.status === "ready" ? (was.savedAt === null ? was : { ...was, offline: r.offline })
        : saved ? { status: "ready", card: saved.card, savedAt: saved.savedAt, offline: r.offline } : { status: "error", offline: r.offline, message: r.message });
    }
  }, [api, planId, myId, takePlace]);

  useEffect(() => {
    // load sets state only after the network answers.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    return () => { isLive.current = false; };
  }, [load]);

  // A slow answer: the saved copy meanwhile, else the page says that it is slow. It goes live when the answer comes.
  const waiting = state.status === "loading";
  useEffect(() => {
    if (!waiting || !myId) return;
    const copy = setTimeout(() => {
      const saved = readSavedCard(myId, planId, Date.now());
      if (!saved) return;
      setTravel(loadTravel(myId, planId));
      setState((was) => was.status === "loading" ? { status: "ready", card: saved.card, savedAt: saved.savedAt } : was);
    }, COPY_AFTER_MS);
    const slow = setTimeout(() => setState((was) => was.status === "loading" ? { status: "error", offline: false, slow: true, message: "Your connection may be weak. We keep trying." } : was), SLOW_AFTER_MS);
    return () => { clearTimeout(copy); clearTimeout(slow); };
  }, [waiting, myId, planId]);

  // Not the live night: a saved copy, or none. It is asked for again by itself, so that "I'm home safe" comes back:
  // when the connection returns, when the page is looked at again, and every 15 seconds.
  const notLive = waiting || state.status === "error" || (state.status === "ready" && state.savedAt !== null);
  useEffect(() => {
    if (!notLive) return;
    const again = () => { if (document.visibilityState === "visible") void load(); };
    const t = setInterval(() => { if (!stillOut(out.current)) again(); }, 15_000);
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
  // What the live page shows is what is kept, also when the place came later.
  useEffect(() => { if (live && card) saveCard(card, Date.now()); }, [live, card]);

  // The venue's address and numbers did not come: they are asked for again, in the same way.
  const lateId = live && card?.placeLate ? card.venue?.placeId ?? null : null;
  useEffect(() => {
    if (!lateId) return;
    const again = () => { if (document.visibilityState === "visible" && !stillOut(placeOut.current)) takePlace(loadPlace(api, lateId)); };
    const t = setInterval(again, 15_000);
    window.addEventListener("online", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      clearInterval(t);
      window.removeEventListener("online", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, [api, lateId, takePlace]);

  // From a copy too, unless there is no connection: a tap goes by itself, whatever the plan's answer does.
  const canSend = state.status === "ready" && (state.savedAt === null || !state.offline);
  // The night is on from the first "We're here", which the plan read earlier may not say yet.
  const phase = card ? phaseOf(marks?.here.length ? { ...card, status: card.status === "cancelled" || card.status === "expired" ? card.status : "happened" } : card, now) : null;
  const wantMarks = canSend && (phase === "soon" || phase === "on" || (phase !== null && hasEnded(phase)));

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

  // One box for every state, so that useSteady sees what stood where before.
  const page = (what: ReactNode) => <div ref={box} className="nt-steady">{what}</div>;
  if (state.status === "loading") return page(<LoadingState label="Opening your night…" />);
  if (state.status === "no_access") return page(<NoAccess />);
  if (state.status === "error") return page(<ProblemBlock title={state.slow ? "Still opening your night" : undefined} offline={state.offline} message={state.message} onRetry={() => { setState({ status: "loading" }); void load(); }} />);
  if (card && !live && copyTooOld(card, now)) return page(
    <>
      <ProblemBlock title="Still opening your night" offline={!!state.offline} message={state.offline ? "We can't reach Plansy right now. We keep trying." : "Your connection may be weak. We keep trying."} onRetry={() => void load()} />
      <div className="c-wrap c-narrow nt-page"><GoingHome venue={null} from={card.people.find((x) => x.me)?.name ?? null} /></div>
    </>,
  );
  if (!card || phase === null) return page(<EmptyBlock title="Nothing here yet" body="This plan has no night to show." />);

  /** The words stay until the next answer, so that nothing moves while it is sent again. */
  const failed = (message: string, at?: "ask") => {
    setTapErrorAt(at);
    setTapError(message);
    setTapErrors((n) => n + 1);
  };

  // One send at a time per button: the guard answers at once, before the page has redrawn.
  const tap = async (key: TapKey, send: typeof sendHere, busy: (b: boolean) => void) => {
    if (guard.current.busy(key)) return;
    busy(true);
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
      setTapError(null);
      setMarks(r.view);
      setWent({ key: key as SaidKey });
    } else {
      failed(r.message);
    }
  };

  // "Home safe?" to the crew: one call per tap, through the same guard. The server keeps the limit.
  const askCrew = async () => {
    if (guard.current.busy("askCrew")) return;
    setAskBusy(true);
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
      setTapError(null);
      setMarks(r.view);
      setAskNote({ text: r.note, sent: r.sent });
      setWent({ key: "ask" });
    } else {
      failed(r.message, "ask");
    }
  };

  return page(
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
      tapErrors={tapErrors}
      onAskCrew={() => void askCrew()}
      askBusy={askBusy}
      askNote={askNote}
      savedNote={state.savedAt !== null ? savedAgo(state.savedAt, now) : null}
      canSend={canSend}
      album={card.status === "happened" ? <MemberAlbum api={api} planId={planId} /> : undefined}
    />,
  );
}
