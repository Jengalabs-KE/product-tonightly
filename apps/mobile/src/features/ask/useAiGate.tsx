/**
 * The C-AI gate shared by every way into the live Tilly (the Ask screen and the Tilly sheet on other
 * screens). `run(send)` sends at once after a current yes; otherwise it holds `send`, and `card` shows
 * the ask (docs/legal/07 C-AI v1). A yes sends the held question; a no drops it and says what still works.
 * The made-up fixture Tilly never leaves the phone and needs no ask.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { PLATFORM } from "@/src/shell/config";
import { useAnalytics, useApi, useSession, useShell } from "@/src/shell/Shell";
import { Notice } from "@/src/ui";
import { useKept, useWanted, wantedNow } from "../me/data/choices";
import { ConsentAsk } from "../settings/ConsentAsk";
import { aiAnswer, answerAi, C_AI, type AiAnswer } from "./aiConsent";
import { tillyMode, useWho } from "./model/useTilly";

export interface AiGate {
  /** Sends now with a yes, or holds the send until the person answers. */
  run: (send: () => void, opts?: { onDrop?: () => void }) => void;
  /** The ask, the "if no" line or a save error; null when there is nothing to show. */
  card: ReactNode;
}

export function useAiGate(surface: string): AiGate {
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
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // Turned off in Settings while this page stays open: it counts from the tap, and stays when the server has it.
  const off = useWanted("consent")(C_AI.type) === false;
  useKept("consent", (row) => {
    if (row.type !== C_AI.type || row.granted || !needsAi) return;
    aiRef.current = "no";
    setAi("no");
  }, () => undefined);

  useEffect(() => {
    if (!needsAi) return;
    let live = true;
    // A new person (signed in or out) has no answer until theirs is read, and the last person's held
    // question is dropped rather than sent on the new account.
    aiRef.current = "loading";
    if (pendingRef.current && pendingRef.current.who !== who) {
      pendingRef.current.onDrop?.();
      pendingRef.current = null;
    }
    void aiAnswer({ kv, who, api: signedIn ? api : null }).then((a) => {
      if (!live) return;
      aiRef.current = a;
      setAi(a);
      // A question asked while the answer was still loading goes now if it is a yes.
      const waiting = pendingRef.current;
      if (a === "yes" && waiting) {
        pendingRef.current = null;
        setPendingFor(null);
        waiting.send();
      }
    });
    return () => {
      live = false;
    };
  }, [needsAi, kv, who, api, signedIn]);

  const run = useCallback((send: () => void, opts: { onDrop?: () => void } = {}) => {
    if (aiRef.current === "yes" && wantedNow("consent", C_AI.type) !== false) return send();
    pendingRef.current?.onDrop?.();
    pendingRef.current = { send, onDrop: opts.onDrop, who };
    setNote(null);
    setPendingFor(who);
  }, [who]);

  const answer = async (yes: boolean) => {
    if (busy) return;
    setBusy(true);
    const saved = await answerAi({ kv, who, api: signedIn ? api : null, analytics, surface: `${PLATFORM}.${surface}` }, yes);
    setBusy(false);
    if (!saved) return setNote("We couldn't save your answer. Check your connection and try again.");
    aiRef.current = yes ? "yes" : "no";
    setAi(aiRef.current);
    const waiting = pendingRef.current?.who === who ? pendingRef.current : null;
    pendingRef.current = null;
    setPendingFor(null);
    if (!yes) {
      waiting?.onDrop?.();
      return setNote(C_AI.ifNo);
    }
    waiting?.send();
  };

  const card = pendingFor === who && ai !== "loading" && (ai !== "yes" || off)
    ? <ConsentAsk words={{ ...C_AI }} icon="sparkle" busy={busy} onAnswer={(y) => void answer(y)} />
    : note ? <Notice tone="plain" icon="info">{note}</Notice> : null;
  return { run, card };
}
