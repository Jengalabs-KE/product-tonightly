"use client";
// The Ask page with a question. The question is not in the address: it is held in this tab under the number that is
// (src/consumer/lib/askHold.ts). A link that brings its words with it (/ask?q=...) has them taken out of the address
// at once, and they wait at the same card as any other.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { Notice } from "@tonightly/ui-web";
import { AskForm } from "@/src/consumer/components/AskForm";
import { heldQuestion, holdQuestion, type HeldQuestion } from "@/src/consumer/lib/askHold";
import { AskAnswer } from "./AskAnswer";

/** `linked`: the words a link or an example brought. `empty`: the page with no question. `after`: what stands under the answer. */
export function AskHeld({ linked, empty, after, avatar }: { linked: string; empty: ReactNode; after?: ReactNode; avatar?: ReactNode }) {
  const at = useSearchParams()?.get("h") ?? null;
  const [found, setFound] = useState<{ at: string | null; question: HeldQuestion | null; dropped?: boolean } | null>(null);
  useEffect(() => {
    // Read before the session is: one that turns out to be over clears what this tab holds.
    const question = heldQuestion(at);
    // After this turn: Next must be listening before the address changes, and a run cancelled at once holds nothing.
    const t = setTimeout(() => {
      if (at || !linked) return setFound({ at, question });
      const to = holdQuestion(linked);
      const id = to.split("=")[1]!;
      window.history.replaceState(null, "", to);
      setFound({ at: id, question: heldQuestion(id) });
    });
    return () => clearTimeout(t);
  }, [at, linked]);
  /** Somebody else's question: this page has none. */
  const gone = useCallback(() => setFound((f) => f && { ...f, question: null }), []);
  /** "Not now": the field forgets it too. */
  const drop = useCallback(() => setFound((f) => f && { ...f, dropped: true }), []);

  const now = found && (!at || found.at === at) ? found : null;
  const question = now?.question;
  if (now && (!question || question.text.length < 2)) return <>{empty}</>;
  const text = now?.dropped ? undefined : question?.text;
  return (
    <div className="c-wrap" style={{ paddingTop: "1.5rem" }}>
      <h1 className="tn-sr">{text ? `Your question to Tilly: ${text}` : "Ask Tilly"}</h1>
      <div className="c-narrow">
        <AskForm key={text ? question?.id : "none"} id="ask-again" defaultValue={text} />
        <noscript><Notice tone="warning">Tilly needs JavaScript to answer. Turn it on and try again.</Notice></noscript>
      </div>
      {question ? <AskAnswer key={question.id} text={question.text} held={question} avatar={avatar} onGone={gone} onDrop={drop} /> : null}
      {after}
    </div>
  );
}
