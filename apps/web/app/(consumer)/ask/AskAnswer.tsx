"use client";
// Tilly's answer on the Ask page. The Ask is sent from the browser, because only the browser holds the
// sign-in: a signed-in person is asked for as themselves (their own daily limit, their saved diet and
// allergies), and a visitor by this browser's device number.
// Before it is sent, the person's own answer about Tilly is read, every time (src/consumer/me/tillyAnswer.ts). Without a
// yes the question waits at the card: a yes sends it once, a no drops it. The phone does the same
// (apps/mobile/src/features/ask/useAiGate.tsx). The API holds a no as well; when it refuses, the card comes back.
// If a sign-in ends while the page is open, sign-in opens and nothing more is asked. Back here without signing in, their
// question waits for them, unseen (AskHeld.tsx), or is deleted. A question asked after that waits until the person signs
// in again or chooses to ask as a visitor. Then the page says on the answer that the saved allergies and diet were not
// used, with "Sign in again" beside it. It must never leave that out.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Notice, Text } from "@tonightly/ui-web";
import { FAILED, askTilly, type AskAnswer as Answer, type TillyResult } from "@/src/consumer/lib/ask";
import { API_URL } from "@/src/consumer/lib/config";
import { TillyLimitPanel } from "@/src/consumer/plus/Plus";
import { dropQuestion, holdQuestion, withWord, type HeldQuestion } from "@/src/consumer/lib/askHold";
import { onAnswer } from "@/src/consumer/me/consentFlow";
import { accountAnswer, forgetUnkeptAnswer, keepVisitorAnswer, looked, noUnsaved, noWaits, notSaved, onNoted, recordTilly, saidNoElsewhere, saveNoAgain, visitorAnswer, visitorSaidSince, watchNo, type GaveUp, type Noted, type TillyAnswer } from "@/src/consumer/me/tillyAnswer";
import { keepSignInEnded, signInEnded } from "@/src/consumer/session/ended";
import { deviceId as browserId, errorText, useSession } from "@/src/consumer/session/SessionProvider";
import { AskCard } from "./AskCard";
import { CARD_BELOW, Dropped, OFFLINE_WAITS, SignedOutCard, TillyCard, Waiting, mayFocus, useTyping } from "./TillyCard";
import { byArea, ksh, toCards } from "./model";

/** The server words this itself; here for an answer that came without. */
const NOTHING = "I found nothing for that. Try another area or fewer wishes.";
/** Before her own question, so that it never reads as if none had come (F12). */
export const MORE = "I need a bit more to go on.";

/** Tilly's words above the cards, and the cards (best first) that go with them. */
function shape(answer: Answer, now: Date) {
  switch (answer.kind) {
    case "options": {
      const cards = toCards(answer.options, now);
      return {
        // Cards that had no source are dropped; Tilly's intro would then count things the page does not show.
        words: cards.length || !answer.options.length ? answer.intro : "I couldn't find a source for any of these, so I'm not showing them.",
        cards,
        check: [],
        closest: false,
        notes: answer.notes,
        under: answer.goodToKnow ?? [],
        searched: answer.searched ?? null,
        leftOut: answer.leftOut ?? null,
      };
    }
    case "no_results":
      return { words: answer.message || NOTHING, cards: toCards(answer.closest, now), check: toCards(answer.toCheck ?? [], now), closest: true, notes: answer.notes, under: answer.goodToKnow ?? [], searched: answer.searched ?? null, leftOut: null };
    case "clarify":
      return { words: `${MORE} ${answer.question}`, cards: [], check: [], closest: false, notes: [], under: [], searched: null, leftOut: null };
    default:
      // off_topic, refused, rate_limited: her own words, and no cards.
      return { words: answer.message, cards: [], check: [], closest: false, notes: [], under: [], searched: null, leftOut: null };
  }
}

/** ui-web's TillyBubble with the avatar handed in. The page draws the avatar on the server: importing it
 * here puts its drawing in a file every page loads, and /plans/[id] has no room left for that. */
function Bubble({ avatar, children }: { avatar: ReactNode; children: ReactNode }) {
  return (
    <div className="tn-tb">
      {avatar}
      <div className="tn-grow">
        <div className="tn-bub"><div className="tn-bub-who">Tilly</div><span>{children}</span></div>
      </div>
    </div>
  );
}

export type AskWho = "visitor" | "guest" | "member";

/** `understood`: how the server read the question. `areas`: the parts of town we know. `examples`: questions to start from.
 * `onAsk`: asks again with a word of hers. `onRetry`: the same question once more. */
type Extras = { avatar?: ReactNode; examples?: ReactNode; areas?: readonly string[] };

/** What the page draws for a result. `null` is "still waiting". */
export function AskAnswerView({ result, now, who, ended = false, avatar, examples, areas = [], understood = [], onAsk, onRetry, onSignIn }: Extras & { understood?: readonly string[]; onAsk?: (more: string) => void; onRetry?: () => void; ended?: boolean; result: TillyResult | null; now: Date; who: AskWho; onSignIn?: () => void }) {
  const view = result?.status === "answer" ? shape(result.answer, now) : null;
  // "The closest we have" are not a fit anyway, so nothing is said about how far they are.
  const { here, further } = view?.closest ? { here: view.cards, further: [] } : byArea(view?.cards ?? [], understood, areas);
  const [pick, ...rest] = here;
  const check = view?.check ?? [];
  const needsUsed = result?.status === "answer" && result.answer.kind === "no_results" && !!result.answer.savedNeeds;
  // Today's asks are used: Tilly's line says so, the panel does not repeat it, and nothing is said about matches.
  const limited = result?.status === "answer" && result.answer.kind === "rate_limited";
  return (
    <>
      <div className="c-narrow" role="status" style={{ marginTop: "1rem" }}>
        {!result ? <Bubble avatar={avatar}>Looking for what fits…</Bubble> : null}
        {result && ended ? (
          <div data-testid="needs-not-used" style={{ marginBottom: "1rem" }}>
            <Notice tone="warning">
              <p style={{ margin: "0 0 0.75rem" }}>Your sign-in has ended. Your saved allergies and diet were not used here. Sign in again to use them.</p>
              <Button onClick={onSignIn}>Sign in again</Button>
            </Notice>
          </div>
        ) : null}
        {view ? <Bubble avatar={avatar}>{ksh(view.words)}</Bubble> : null}
        {result?.status === "answer" && result.answer.kind === "clarify" && result.answer.buttons.length && onAsk ? (
          <div className="c-ask-eg" style={{ marginTop: "0.75rem" }}>
            {result.answer.buttons.map((b) => <button key={b} type="button" className="tn-chip" onClick={() => onAsk(b)}>{b}</button>)}
          </div>
        ) : null}
        {needsUsed ? <Link href="/me/privacy#consents" className="tn-btn" style={{ marginTop: "0.75rem", textDecoration: "none" }} data-testid="change-food-needs">Change your food needs</Link> : null}
        {result?.status === "failed" ? (
          <Notice tone="warning">
            {result.message}
            {result.final || !onRetry ? null : <span style={{ display: "block", marginTop: "0.75rem" }}><Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button></span>}
          </Notice>
        ) : null}
      </div>
      {/* pb2b: Tilly says today's asks are used: what still works, and Plus offered here only. */}
      {limited ? (
        <div className="c-narrow" style={{ marginTop: "1rem" }}><TillyLimitPanel said member={who === "member" && !ended} guest={who === "guest" || ended} /></div>
      ) : null}
      {view?.notes.map((n) => <div key={n} style={{ marginTop: "0.75rem" }}><Notice tone="dusk">{ksh(n)}</Notice></div>)}

      {check.length ? (
        <section aria-labelledby="check-h" style={{ marginTop: "1.5rem" }}>
          <h2 className="c-ask-h" id="check-h">Places to check</h2>
          <div className="c-grid" style={{ marginTop: "0.75rem" }}>
            {check.map((c) => <AskCard key={c.id} card={c} />)}
          </div>
        </section>
      ) : null}

      {pick ? (
        <section aria-labelledby="pick-h" style={{ marginTop: "1.5rem" }}>
          <h2 className="c-ask-h" id="pick-h">{view?.closest ? "Closest we have" : "Tilly's pick"}</h2>
          <div className="c-grid-2" style={{ marginTop: "0.75rem" }}>
            <AskCard card={pick} pick />
          </div>
        </section>
      ) : null}

      {rest.length ? (
        <section aria-labelledby="more-h" style={{ marginTop: "1.5rem" }}>
          <h2 className="c-ask-h" id="more-h">Also worth a look</h2>
          <div className="c-grid" style={{ marginTop: "0.75rem" }}>
            {rest.map((c) => <AskCard key={c.id} card={c} />)}
          </div>
        </section>
      ) : null}

      {further.length ? (
        <section aria-labelledby="further-h" style={{ marginTop: "1.5rem" }}>
          <h2 className="c-ask-h" id="further-h">A little further away</h2>
          <div className="c-grid" style={{ marginTop: "0.75rem" }}>
            {further.map((c) => <AskCard key={c.id} card={c} />)}
          </div>
        </section>
      ) : null}

      {/* Once per answer, whole, right under the list: 18 and over with a ride home, and an allergy. With no card the ride still stands. */}
      {view && view.under.length ? (
        <div className="c-narrow" style={{ marginTop: "1.5rem" }} data-testid="good-to-know">
          {view.under.map((l) => <Text key={l} variant="caption" color="muted" as="p">{l}</Text>)}
        </div>
      ) : null}

      {view && (view.searched || view.leftOut) ? (
        <div className="c-narrow" style={{ marginTop: "1.5rem" }}>
          {view.searched ? <Text variant="caption" color="muted" as="p">{view.searched}</Text> : null}
          {view.leftOut ? <Text variant="caption" color="muted" as="p">{ksh(view.leftOut)}</Text> : null}
        </div>
      ) : null}

      {/* Nothing to choose from: a way on. Not after her own question, a used-up day or a saved need: each has its own way. Under a number to call stands nothing else. */}
      {result?.status === "answer" && result.answer.kind !== "clarify" && !(result.answer.kind === "off_topic" && /\b999\b/.test(result.answer.message)) && !limited && !view?.cards.length && !check.length && !needsUsed ? examples : null}
    </>
  );
}

type Got = { key: string; result: TillyResult; now: Date; ended: boolean; understood: string[] };

// The visitor's last answer, so coming back from a place page does not use up another of their asks.
// Never kept for a signed-in person: they may have changed their allergies in between. A chosen sign-out
// gives the browser a new device number, so an answer from before it is not shown after it.
const KEEP_MS = 5 * 60_000;
let lastAnswer: { got: Got; device?: string } | null = null;
export function forgetVisitorAnswer() {
  lastAnswer = null;
}

/** Why the question has not gone out: no yes yet, a sign-in that is over, no connection, or a "Not now". */
type Wait = { key: string; at: "ask" | "signed-out" | "offline" | "dropped"; busy?: boolean; problem?: string };

const codeOf = (e: unknown) => (e as { code?: string } | null)?.code;

/** `held`: where the question is kept in this tab. `onOwner`: whose it is from now on. `onOver`: their sign-in is no longer
 * taken. `onDelete`: they deleted it. `onDrop`: a "Not now". */
export function AskAnswer({ text, held, avatar, examples, areas, onOwner, onOver, onDelete, onDrop }: Extras & { text: string; held?: HeldQuestion; onOwner?: (userId: string) => void; onOver?: () => void; onDelete?: () => void; onDrop?: () => void }) {
  const { state, api, getToken, accountId, signOut } = useSession();
  const router = useRouter();
  const [got, setGot] = useState<Got | null>(null);
  const [wait, setWait] = useState<Wait | null>(null);
  /** Whose question is on its way: only then is Tilly said to be looking. */
  const [sending, setSending] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);
  const wasSignedIn = useRef(false);
  const leaving = useRef(false);
  const dropped = useRef(false);
  const visitorChosen = useRef(false);
  /** The account that asked this. Without its sign-in the question waits for a choice. */
  const owner = useRef(held?.owner ?? null);
  const [ofVisitor, setOfVisitor] = useState(!held?.owner);
  /** Just said yes for this person and question: used for one send. */
  const allowed = useRef<string | null>(null);
  const typing = useTyping();
  /** A card came while the person was typing, so it is read out instead of taking the focus. */
  const [aside, setAside] = useState(false);
  const onAside = useCallback(() => setAside(true), []);
  /** Where Tilly's line and her answer stand. After a tap on a card it takes the focus the button had. */
  const place = useRef<HTMLDivElement>(null);
  const tapped = useRef(false);
  /** How often another tab said no meanwhile. */
  const noes = useRef(0);
  const { status } = state;
  const over = state.status === "signed-out" && !!state.over;
  const who: AskWho = state.status !== "signed-in" ? "visitor" : state.me.kind === "member" ? "member" : "guest";
  const userId = state.status === "signed-in" ? state.me.id : null;
  const key = `${userId ?? "visitor"}|${text}`;
  const keyNow = useRef(key);
  const id = held?.id;

  useEffect(() => {
    keyNow.current = key;
    if (status === "loading" || leaving.current || dropped.current) return;
    // The sign-in ended while this page was open: sign-in is opening (SignInOver.tsx), and nobody would see an answer.
    if (over && wasSignedIn.current) return;
    const signedIn = status === "signed-in";
    if (userId) {
      // Another person's: never sent for this one (AskHeld.tsx takes it off the page).
      if (owner.current && owner.current !== userId) return;
      if (!owner.current) {
        if (id) holdQuestion(text, id, userId);
        owner.current = userId;
        setOfVisitor(false);
        onOwner?.(userId);
      }
      wasSignedIn.current = true;
      visitorChosen.current = false;
      forgetVisitorAnswer();
      forgetUnkeptAnswer();
    }
    const stop = new AbortController();
    let settled = false;
    const waitAt = (at: Wait["at"]) => {
      settled = true;
      setSending(null);
      setWait({ key, at });
      if (at === "signed-out" && owner.current) onOver?.();
    };
    // Tilly was turned off in another tab: it holds from the tap, also for a question on its way.
    const unheard = onNoted((e: Noted) => {
      if (!saidNoElsewhere(e, userId)) return;
      noes.current++;
      allowed.current = null;
      if (settled || stop.signal.aborted) return;
      stop.abort();
      waitAt("ask");
    });

    /** May the question go out? When not, it waits, and the page says why. */
    const mayGo = async (): Promise<boolean> => {
      if (allowed.current === key) {
        allowed.current = null;
        return true;
      }
      // A page just opened first hears what the other tabs hold.
      await looked;
      if (stop.signal.aborted) return false;
      if (!userId) {
        // A visitor's question only if a visitor asks it. After a sign-in that ended, that is the person's to choose.
        if (!visitorChosen.current && (owner.current || (signInEnded() && !visitorSaidSince()))) waitAt("signed-out");
        else if (visitorAnswer() === "yes") return true;
        else waitAt("ask");
        return false;
      }
      const token = await getToken();
      if (stop.signal.aborted || !token) return false; // over: the next run says so
      // A no from here that the API does not have yet: tried again. Meanwhile it holds (accountAnswer), so the card comes.
      if (noWaits(userId)) void saveNoAgain(api, userId, () => accountId() === userId);
      let said: TillyAnswer = null;
      let unread = false;
      try {
        said = await accountAnswer(api, userId).catch(async (e: unknown) => {
          if (codeOf(e) !== "session_ended") throw e;
          // Refused: renew once and read once more. Over by then: the next run says so.
          const renewed = await getToken(token);
          if (!renewed) return stop.abort(), null;
          if (renewed === token) throw new Error("Not renewed.");
          return accountAnswer(api, userId);
        });
      } catch (e) {
        if (stop.signal.aborted) return false;
        if (codeOf(e) === "session_ended") return waitAt("signed-out"), false;
        unread = true;
      }
      if (stop.signal.aborted) return false;
      if (said === "yes") return true;
      waitAt(unread && !navigator.onLine ? "offline" : "ask");
      return false;
    };

    let understood: string[] = [];
    const send = (who: { token?: string; deviceId?: string }) =>
      askTilly(text, { baseUrl: API_URL, onUnderstood: (s) => { understood = s; }, fetch: (input, init) => fetch(input, init), conversationId: crypto.randomUUID(), signal: stop.signal, ...who });
    /** `null` when the question waits again, or the page has moved on (signed out, or someone else signed in): the next run asks. */
    const ask = async (): Promise<Got | null> => {
      const done = (result: TillyResult, ended = false): Got => ({ key, result, now: new Date(), ended, understood });
      const deviceId = browserId();
      if (signedIn) {
        const token = await getToken();
        if (stop.signal.aborted || !token) return null;
        let result = await send({ token, deviceId });
        if (result.status === "signed_out" && !stop.signal.aborted) {
          // Refused: renew once and ask once more before saying the sign-in has ended.
          const renewed = await getToken(token);
          if (stop.signal.aborted || !renewed) return null;
          result = renewed === token ? { status: "failed", message: FAILED } : await send({ token: renewed, deviceId });
        }
        if (stop.signal.aborted) return null;
        // Never on as a visitor's by itself: the person's own no would not be seen.
        if (result.status === "signed_out") return waitAt("signed-out"), null;
        if (result.status === "failed" && result.saidNo) {
          // Read before the card comes, so the next yes rests on that no and counts at the first tap.
          await accountAnswer(api, userId!).catch(() => undefined);
          if (!stop.signal.aborted) waitAt("ask");
          return null;
        }
        return done(result);
      }
      const ended = wasSignedIn.current || signInEnded();
      const kept = lastAnswer;
      if (kept?.got.key === key && kept.device === deviceId && Date.now() - kept.got.now.getTime() < KEEP_MS) return { ...kept.got, ended };
      const next = done(await send({ deviceId }), ended);
      if (stop.signal.aborted) return null;
      if (next.result.status === "answer" && next.result.answer.kind !== "rate_limited") lastAnswer = { got: next, device: deviceId };
      return next;
    };
    // The wait lets a run that is cancelled at once (React mounts twice in development) send nothing.
    void Promise.resolve().then(async () => {
      if (stop.signal.aborted || !(await mayGo()) || stop.signal.aborted) return;
      setWait(null);
      setSending(key);
      const next = await ask();
      if (!next || stop.signal.aborted) return;
      settled = true;
      setGot(next);
    });
    return () => {
      stop.abort();
      unheard();
    };
  }, [status, over, key, text, userId, id, turn, api, getToken, accountId, onOwner, onOver]);

  useEffect(() => {
    if (!tapped.current || sending !== key) return;
    tapped.current = false;
    if (mayFocus(typing)) place.current?.focus();
  }, [sending, key, typing]);

  // A "Not now" that could not be saved is saved after all, by this page or another: the line about it goes.
  useEffect(() => userId ? watchNo(userId, () => {
    if (!noUnsaved(userId)) setWait((w) => (w?.at === "dropped" && w.problem ? { ...w, problem: undefined } : w));
  }) : undefined, [userId]);

  // Back online: read again, and the question goes on by itself after a yes.
  const offline = wait?.key === key && wait.at === "offline";
  useEffect(() => {
    if (!offline) return;
    const again = () => setTurn((t) => t + 1);
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, [offline]);

  const answer = async (yes: boolean) => {
    if (yes) setWait({ key, at: "ask", busy: true });
    else {
      // Gone from here on, whatever becomes of the save.
      dropped.current = true;
      if (id) dropQuestion(id);
      onDrop?.();
      setWait({ key, at: "dropped" });
    }
    const before = noes.current;
    try {
      if (userId) await recordTilly(api, userId, { ...onAnswer("ai_assistant", yes)!, surface: "web.ask" }, () => accountId() === userId);
      else keepVisitorAnswer(yes);
    } catch (e) {
      const problem = notSaved(e, errorText);
      // The reply comes after all: the line is not so any more.
      void (e as GaveUp).later?.then(() => setWait((w) => (w?.problem === problem ? { ...w, problem: undefined } : w)), () => undefined);
      return setWait((w) => (w?.key === key ? { key, at: w.at, problem } : w));
    }
    // Somebody else is here by now, or it was said in another tab since the tap: that stands.
    if (!yes || keyNow.current !== key) return;
    if (noes.current !== before || (userId && noWaits(userId))) return setWait({ key, at: "ask" });
    allowed.current = key;
    tapped.current = true;
    setTurn((t) => t + 1);
  };

  const retry = () => {
    tapped.current = true;
    setGot(null);
    setSending(null);
    setTurn((t) => t + 1);
  };
  /** Her question answered with one of her own words: the question goes again with it, held in this tab like any other. */
  const askMore = (more: string) => router.push(holdQuestion(withWord(text, more)));

  const signInAgain = async () => {
    leaving.current = true; // signing out below must not send one more Ask
    // Drop the ended session first: the sign-in page sends a browser that still holds one straight back.
    if (status === "signed-in") await signOut();
    // Not a chosen sign-out: if they come back without signing in, the answer must still say so.
    keepSignInEnded();
    router.push(`/sign-in?next=${encodeURIComponent(holdQuestion(text, id, owner.current))}`);
  };
  const askAsVisitor = () => {
    visitorChosen.current = true;
    tapped.current = true;
    forgetUnkeptAnswer();
    setTurn((t) => t + 1);
  };
  const deleteIt = () => {
    dropped.current = true;
    if (id) dropQuestion(id);
    onDelete?.();
  };

  const shown = got?.key === key ? got : null;
  const waits = wait?.key === key ? wait : null;
  if (!shown && (waits || sending !== key)) {
    return (
      <div className="c-narrow" style={{ marginTop: "1rem" }}>
        <div role="status">{!waits ? <Waiting /> : waits.at === "offline" ? <Notice tone="warning">{OFFLINE_WAITS}</Notice> : aside && waits.at !== "dropped" ? <span className="tn-sr">{CARD_BELOW}</span> : null}</div>
        {waits?.at === "ask" ? <TillyCard typing={typing} onAside={onAside} busy={waits.busy} problem={waits.problem} onAnswer={(yes) => void answer(yes)} /> : null}
        {waits?.at === "signed-out" ? <SignedOutCard mine={ofVisitor} typing={typing} onAside={onAside} busy={waits.busy} onSignIn={() => void signInAgain()} onGoOn={ofVisitor ? askAsVisitor : deleteIt} /> : null}
        {waits?.at === "dropped" ? <Dropped problem={waits.problem} /> : null}
      </div>
    );
  }
  return (
    <div ref={place} tabIndex={-1} style={{ outline: "none" }}>
      <AskAnswerView result={shown?.result ?? null} now={shown?.now ?? new Date(0)} who={who} ended={shown?.ended} avatar={avatar} examples={examples} areas={areas} understood={shown?.understood} onAsk={askMore} onRetry={retry} onSignIn={() => void signInAgain()} />
    </div>
  );
}
