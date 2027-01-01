"use client";
// The Ask page with a question. The question is not in the address: it is held in this tab under the number that is
// (src/consumer/lib/askHold.ts). A link that brings its words with it (/ask?q=...) has them taken out of the address
// at once, and they wait at the same card as any other.
// A question belongs to the person who was signed in as they asked it. It is drawn only while they are: after a sign-in
// that ended by itself the page says that one waits, and for somebody else who signs in there is none.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { Notice } from "@tonightly/ui-web";
import { AskForm } from "@/src/consumer/components/AskForm";
import { heldQuestion, holdQuestion, keepOnlyOf, typed, type HeldQuestion } from "@/src/consumer/lib/askHold";
import { useSession } from "@/src/consumer/session/SessionProvider";
import { AskAnswer } from "./AskAnswer";

/** The number in the address means nothing here: another tab's, or this browser keeps nothing over a reload. */
export const LOST = "We no longer have that question. Ask it again.";

export const DELETED = "The question is deleted.";

/** The field under a question. `keep`: the letters typed on the page before, while this one was still coming, go on here. */
function AgainField({ text, keep }: { text?: string; keep: boolean }) {
  useLayoutEffect(() => {
    const before = typed.field;
    const field = document.getElementById("ask-again") as HTMLInputElement | null;
    // The field of the bar at the top is still there, but not to be seen on this page (ask.css).
    if (!before || !field || (before.isConnected && before.checkVisibility?.() !== false)) return;
    typed.field = null;
    if (!keep) return;
    field.value = before.value;
    typed.field = field;
    if (document.activeElement === document.body || document.activeElement === before) field.focus();
  }, [keep]);
  return <AskForm id="ask-again" quiet defaultValue={text} />;
}

/** The words a link brought are out of the address; here they go from what the page keeps besides: the data it was built
 * from, which has been read by now, and the router's note of its address for this entry of the browser's history. */
export function forgetLinkWords() {
  for (const s of document.scripts) if (s.textContent.includes("__next_f")) s.textContent = "";
  const { state } = window.history as { state: { __NA?: boolean } | null };
  if (!state?.__NA) return;
  // With the router's own mark on it, it is taken as it is.
  const clean = JSON.stringify(state).replace(/\?(?:[^"\\]*&)?q=[^"\\]*/g, window.location.search);
  window.history.replaceState(JSON.parse(clean), "");
}

type Found = { at: string | null; question: HeldQuestion | null; dropped?: boolean; deleted?: boolean; over?: boolean };

/** `linked`: the words a link or an example brought. `empty`: the page with no question. `after`: what stands under the answer.
 * `examples`: questions to start from. `areas`: the parts of town we know. */
export function AskHeld({ linked, empty, after, avatar, examples, areas }: { linked: string; empty: ReactNode; after?: ReactNode; avatar?: ReactNode; examples?: ReactNode; areas?: readonly string[] }) {
  const address = useSearchParams();
  const at = address?.get("h") ?? null;
  // With Back the router may draw this page from its memory, with the words a link once brought. They count only while the
  // address has them: a question that was dropped or deleted since does not come back.
  const brought = !!linked && (!at || !!address?.has("q"));
  const { state } = useSession();
  const [found, setFound] = useState<Found | null>(null);
  useEffect(() => {
    // Read before the session is: a chosen sign-out clears what this tab holds.
    const question = heldQuestion(at);
    // After this turn: Next must be listening before the address changes, and a run cancelled at once holds nothing.
    const t = setTimeout(() => {
      // The same number once more (the address has just changed to it): what is known of it stays.
      const find = (id: string | null, question: HeldQuestion | null) => setFound((f) => f && f.at === id ? f : { at: id, question });
      if (!brought) return find(at, question);
      // An address with a number and words: the question of the number, when there is one. The words go in any case.
      const to = at && question ? `/ask?h=${encodeURIComponent(at)}` : holdQuestion(linked);
      const id = to.split("=")[1]!;
      window.history.replaceState(null, "", to);
      find(id, heldQuestion(id));
    });
    return () => clearTimeout(t);
  }, [at, linked, brought]);
  // The address has changed, and the router has noted it.
  useEffect(() => { if (linked && !brought) forgetLinkWords(); }, [linked, brought]);
  const now = found && (!at || found.at === at) ? found : null;
  const question = now?.question;
  const me = state.me?.id;
  const others = !!question?.text && !!question.owner && !!me && me !== question.owner;
  // Gone for good, also if its person comes back to this page.
  if (others) setFound({ ...now!, question: { id: question!.id, text: "" } });
  useEffect(() => { if (me) keepOnlyOf(me); }, [me]);

  const onOwner = useCallback((owner: string) => setFound((f) => f?.question ? { ...f, question: { ...f.question, owner } } : f), []);
  const onOver = useCallback(() => setFound((f) => f && { ...f, over: true }), []);
  const onDelete = useCallback(() => setFound((f) => f?.question ? { ...f, deleted: true, question: { id: f.question.id, text: "" } } : f), []);
  /** "Not now": the field forgets it too. */
  const drop = useCallback(() => setFound((f) => f && { ...f, dropped: true }), []);

  // With no words it was dropped here: that is no loss to speak of.
  if (now && ((!question && at) || now.deleted)) return <>{empty}<Said key={String(now.deleted)} focus={now.deleted}>{now.deleted ? DELETED : LOST}</Said></>;
  if (now && (!question || question.text.length < 2)) return <>{empty}</>;
  // Its person's sign-in is over: from that moment the words stand nowhere on the page.
  const hidden = !!question?.owner && (state.status === "signed-out" || !!now?.over);
  const text = now?.dropped || (question?.owner && (hidden || me !== question.owner)) ? undefined : question?.text;
  return (
    <div className="c-wrap c-ask" style={{ paddingTop: "1.5rem" }}>
      <h1 className="tn-sr">{text ? `Your question to Tilly: ${text}` : "Ask Tilly"}</h1>
      <div className="c-narrow">
        <AgainField key={hidden ? "hidden" : "open"} text={text} keep={!hidden} />
      </div>
      {question ? <AskAnswer key={question.id} text={question.text} held={question} avatar={avatar} examples={examples} areas={areas} onOwner={onOwner} onOver={onOver} onDelete={onDelete} onDrop={drop} /> : null}
      {after}
    </div>
  );
}

/** One line beside the empty field. `focus`: the button that was tapped is gone, so the line takes its focus. */
function Said({ focus, children }: { focus?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (focus) box.current?.focus(); }, [focus]);
  return <div ref={box} tabIndex={-1} className="c-wrap c-narrow" role="status" style={{ marginTop: "0.75rem", outline: "none" }}><Notice>{children}</Notice></div>;
}
