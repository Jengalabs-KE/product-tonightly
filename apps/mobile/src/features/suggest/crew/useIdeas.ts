/**
 * One shelf of shared ideas: ask the port once for a crew or a plan, clean the reply for a shared screen, and give
 * the screen one state to draw. Nothing leaves the phone but the ask, and nothing personal is in it.
 */
import { useCallback, useEffect, useState } from "react";
import { IdeasUnavailable, useCrewIdeasPort, type IdeasTarget } from "./port";
import { sharedIdeas, type SharedIdeas } from "./shared";

export type IdeasState =
  | { status: "loading" }
  | { status: "ready"; ideas: SharedIdeas }
  | { status: "empty"; sentence: string }
  | { status: "error" }
  /** No route behind the port yet: the shelf draws nothing. */
  | { status: "unavailable" };

const SEP = "\u0000";
const LOADING: IdeasState = { status: "loading" };

export function useIdeas(target: IdeasTarget | null, memberNames: readonly string[]): { state: IdeasState; retry: () => void } {
  const port = useCrewIdeasPort();
  const [answer, setAnswer] = useState<{ ask: string; state: IdeasState } | null>(null);
  const [round, setRound] = useState(0);
  const who = target ? (target.crewId ? `crew:${target.crewId}` : `plan:${target.planId}`) : "";
  // The names only keep a name off a card, so the same names in a new list do not ask again.
  const nameKey = memberNames.join(SEP);
  // One ask is a crew or plan, the names and the round. An answer to an older ask is never shown.
  const ask = `${who}|${nameKey}|${round}`;

  useEffect(() => {
    if (!who) return;
    const ctl = new AbortController();
    const names = nameKey ? nameKey.split(SEP) : [];
    const id: IdeasTarget = who.startsWith("crew:") ? { crewId: who.slice(5) } : { planId: who.slice(5) };
    port.ideas(id, ctl.signal).then(
      (reply) => {
        if (ctl.signal.aborted) return;
        const ideas = sharedIdeas(reply, { memberNames: names });
        setAnswer({ ask, state: ideas.cards.length ? { status: "ready", ideas } : { status: "empty", sentence: ideas.emptySentence } });
      },
      (e: unknown) => {
        if (ctl.signal.aborted) return;
        setAnswer({ ask, state: e instanceof IdeasUnavailable ? { status: "unavailable" } : { status: "error" } });
      },
    );
    return () => ctl.abort();
  }, [port, who, nameKey, round, ask]);

  return { state: answer && answer.ask === ask ? answer.state : LOADING, retry: useCallback(() => setRound((n) => n + 1), []) };
}
