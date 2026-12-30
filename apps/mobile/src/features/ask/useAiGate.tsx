/**
 * The C-AI gate shared by every way into the live Tilly (the Ask screen and the Tilly sheet on other
 * screens). `run(send)` sends at once after a current yes; otherwise it holds `send`, and `card` shows
 * the ask (docs/legal/07 C-AI v1). A yes sends the held question; a no drops it and says what still works.
 * The made-up fixture Tilly never leaves the phone and needs no ask.
 *
 * The server holds a recorded no too. When it refuses a question that this phone sent on an older yes, `refused` puts
 * the question back at the ask.
 *
 * A question that is already on its way is stopped by a withdrawal, from the tap on: `onOff` is the page's part.
 *
 * The page can stay open for long, so the answer is read again after every withdrawal, whatever became of it, and when
 * the page comes back into view or the app to the front. A question asked meanwhile waits for that answer.
 */
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { PLATFORM } from "@/src/shell/config";
import { useOffline } from "@/src/shell/OfflineBanner";
import { useAnalytics, useApi, useSession, useShell } from "@/src/shell/Shell";
import { Notice } from "@/src/ui";
import { CHOICE_TIMEOUT_MS, sendYes, useKept, useWanted, wantedNow } from "../me/data/choices";
import { notSaved } from "../me/data/say";
import { aiAnswer, answerAi, C_AI, type AiAnswer } from "./aiConsent";
import { AiAsk } from "./components/AiAsk";
import { tillyMode, useWho } from "./model/useTilly";

/** A question that waits longer than this for the answer says so. */
const SAY_WAITING_MS = 1_000;
export const WAITING = "Checking if Tilly may answer. Your question waits until we know.";

export const OFFLINE_WAITS = "You're offline. Your question waits until you're back online.";

/** What came in, or null when the server does not answer in time: then the person is asked, or told. */
function inTime<T>(answer: Promise<T>): Promise<T | null> {
  let t: ReturnType<typeof setTimeout>;
  const late = new Promise<null>((r) => { t = setTimeout(() => r(null), CHOICE_TIMEOUT_MS); });
  return Promise.race([answer, late]).finally(() => clearTimeout(t));
}

export interface AiGate {
  /** Sends now with a yes, or holds the send until the person answers. */
  run: (send: () => void, opts?: { onDrop?: () => void }) => void;
  /** The server has a no: the question that just went out waits at the card again, or `again` in its place. */
  refused: (again?: () => void) => void;
  /** A question waits for the answer to be read: a page takes no second one, so neither goes without a word. */
  held: boolean;
  /** The ask itself is what `card` shows: a question waits for this person's yes or no. */
  asks: boolean;
  /** The ask, the "if no" line or a save error; null when there is nothing to show. */
  card: ReactNode;
}

export function useAiGate(surface: string, onOff?: () => void): AiGate {
  const { kv } = useShell();
  const api = useApi();
  const analytics = useAnalytics();
  const session = useSession();
  const who = useWho();
  const signedIn = session.status === "signedIn";
  const needsAi = tillyMode() === "live";

  const [ai, setAi] = useState<AiAnswer | "loading">(needsAi ? "loading" : "yes");
  const aiRef = useRef<AiAnswer | "loading">(needsAi ? "loading" : "yes");
  const pendingRef = useRef<{ send: () => void; onDrop?: () => void; who: string } | null>(null);
  /** Whose question is held: the ask shows only for that person, so an account switch hides it. */
  const [pendingFor, setPendingFor] = useState<string | null>(null);
  /** Whose answer is on its way: the next person's card is not busy with it. */
  const [busyFor, setBusyFor] = useState<string | null>(null);
  const busy = busyFor === who;
  const [note, setNote] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  /** The newest read brought nothing back: it failed, or took too long. */
  const [unread, setUnread] = useState(false);
  /** The newest read, or answer given here: what an older read brings is dropped. */
  const gen = useRef(0);
  /** "Not now" was tapped here, and no read has shown yet that the server has it: a yes it still holds is not used. */
  const declined = useRef(false);

  /** The question that went out last, for when the server refuses it. */
  const sentRef = useRef<{ send: () => void; onDrop?: () => void; who: string } | null>(null);

  const know = useCallback((a: AiAnswer) => {
    aiRef.current = a;
    setAi(a);
    // An older line, about an answer that was not saved, is no longer true.
    if (a === "yes") setNote(null);
    const held = pendingRef.current;
    if (a !== "yes" || !held) return;
    pendingRef.current = null;
    setPendingFor(null);
    sentRef.current = held;
    held.send();
  }, []);

  /** Reads the answer. A yes from before does not count until it is in; a no goes on counting meanwhile. */
  const read = useCallback(async () => {
    if (!needsAi) return;
    const mine = ++gen.current;
    if (aiRef.current === "yes") aiRef.current = "loading";
    let failed = false;
    const came = await inTime(aiAnswer({ kv, who, api: signedIn ? api : null, failed: () => { failed = true; } }).then((answer) => ({ answer })));
    if (mine !== gen.current) return;
    setUnread(failed || !came);
    const got = came?.answer ?? null;
    if (got === "no" && wantedNow("consent", C_AI.type) !== false) declined.current = false;
    know(wantedNow("consent", C_AI.type) === false || (got === "yes" && declined.current) ? "no" : got);
  }, [needsAi, kv, who, api, signedIn, know]);
  const readRef = useRef(read);
  useEffect(() => {
    readRef.current = read;
  });

  // Turned off in Settings while this page stays open: it counts from the tap, and stays when the server has it.
  const off = useWanted("consent")(C_AI.type) === false;
  const onOffRef = useRef(onOff);
  useEffect(() => {
    onOffRef.current = onOff;
  });
  useEffect(() => {
    if (needsAi && off) onOffRef.current?.();
  }, [needsAi, off]);
  useKept("consent", (row) => {
    if (row.type !== C_AI.type || !needsAi) return;
    if (!row.granted) know("no");
    // Once the choice is no longer on its way: until then every read says no without asking.
    void Promise.resolve().then(() => readRef.current());
  }, () => readRef.current());

  useEffect(() => {
    if (!needsAi) return;
    const g = gen;
    // A new person (signed in or out) has no answer until theirs is read, and the last person's held
    // question is dropped rather than sent on the new account.
    aiRef.current = "loading";
    declined.current = false;
    if (pendingRef.current && pendingRef.current.who !== who) {
      pendingRef.current.onDrop?.();
      pendingRef.current = null;
    }
    // After this render, as in explore/hub/location.ts.
    void Promise.resolve().then(read);
    return () => {
      g.current++;
    };
  }, [needsAi, who, read]);

  // The page is closed: nobody would see the reply, so the question that waits is not sent.
  useEffect(() => {
    const p = pendingRef;
    return () => {
      const held = p.current;
      p.current = null;
      held?.onDrop?.();
    };
  }, []);

  // Turned on or off somewhere else meanwhile. Not on the first showing: the effect above reads.
  const shown = useRef(false);
  useFocusEffect(useCallback(() => {
    if (shown.current) void readRef.current();
    shown.current = true;
  }, []));
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void readRef.current();
    });
    return () => sub.remove();
  }, []);

  const run = useCallback((send: () => void, opts: { onDrop?: () => void } = {}) => {
    setNote(null);
    const asked = { send, onDrop: opts.onDrop, who };
    if (aiRef.current === "yes" && wantedNow("consent", C_AI.type) !== false) {
      sentRef.current = asked;
      return send();
    }
    pendingRef.current?.onDrop?.();
    pendingRef.current = asked;
    setPendingFor(who);
    // No answer: never given, or the last read failed. The card asks, and a yes that is there after all sends it.
    if (aiRef.current === null) void readRef.current();
  }, [who]);

  const refused = useCallback((again?: () => void) => {
    const last = sentRef.current;
    sentRef.current = null;
    // Somebody else is here by now: it is not their question.
    if (!last || last.who !== who) return;
    // What a read that is out brings may be from before that no.
    gen.current++;
    pendingRef.current?.onDrop?.();
    pendingRef.current = again ? { send: again, who } : last;
    setPendingFor(who);
    know("no");
  }, [who, know]);

  // No connection to read the answer with: asking for a permission that may be there already helps nobody.
  const offline = useOffline();
  const cut = pendingFor === who && signedIn && offline && !off && ai === null && unread;
  useEffect(() => {
    if (offline || !pendingRef.current || aiRef.current === "yes" || aiRef.current === "no") return;
    // Back online: the question goes on waiting, without the card, until the answer is in.
    void Promise.resolve().then(() => {
      aiRef.current = "loading";
      setAi("loading");
      return readRef.current();
    });
  }, [offline]);

  // Held while the answer is read: nothing for a moment, then a line, so a slow answer never looks like a lost question.
  const holding = pendingFor === who && !off && (ai === "loading" || ai === "yes");
  useEffect(() => {
    if (!holding) return;
    const t = setTimeout(() => setWaiting(true), SAY_WAITING_MS);
    return () => {
      clearTimeout(t);
      setWaiting(false);
    };
  }, [holding]);

  const answer = async (yes: boolean) => {
    // A withdrawal on its way lands first: a yes given now could reach the server before it, and end as a no.
    if (busy || wantedNow("consent", C_AI.type) === false) return;
    setBusyFor(who);
    setNote(null);
    // What a read that is out brings may be from before this answer.
    gen.current++;
    const counts = yes ? sendYes("consent", C_AI.type) : null;
    // Also when the answer comes after it was given up: until then the yes is on its way.
    let why: unknown = null;
    const given = answerAi({ kv, who, api: signedIn ? api : null, analytics, surface: `${PLATFORM}.${surface}`, failed: (e) => { why = e; } }, yes)
      .then((saved) => ({ saved, stands: counts?.(saved) }));
    const got = await inTime(given);
    setBusyFor((b) => (b === who ? null : b));
    // Somebody else is signed in by now: the question was dropped, and their own answer is read.
    if (readRef.current !== read) return void readRef.current();
    if (!got?.saved) {
      know(null);
      return setNote(notSaved(why));
    }
    gen.current++;
    declined.current = !yes;
    // Turned off since "Allow" was tapped: this answer is the older one, and the question goes on waiting.
    if (yes) return know(got.stands ? "yes" : "no");
    const held = pendingRef.current;
    pendingRef.current = null;
    setPendingFor(null);
    know("no");
    held?.onDrop?.();
    setNote(C_AI.ifNo);
    // Does the server have it?
    void read();
  };

  const asks = !cut && pendingFor === who && ai !== "loading" && (ai !== "yes" || off);
  const card = cut ? <Notice tone="warning" icon="wifi-slash">{OFFLINE_WAITS}</Notice>
    : asks
    ? <>
        {note ? <Notice tone="plain" icon="info">{note}</Notice> : null}
        <AiAsk busy={busy || off} onAnswer={(y) => void answer(y)} />
      </>
    : holding && waiting ? <Notice tone="plain" icon="info">{WAITING}</Notice>
    : note ? <Notice tone="plain" icon="info">{note}</Notice> : null;
  return { run, refused, held: holding || cut, asks, card };
}
