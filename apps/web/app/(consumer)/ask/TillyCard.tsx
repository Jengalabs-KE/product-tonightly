"use client";
// What stands in place of Tilly's answer while a question waits: the C-AI card, word for word the phone's
// (apps/mobile/src/features/settings/ConsentAsk.tsx), or the choice after a sign-in that has ended. The two buttons of
// each are equal (docs/legal/07 rule 3) and 44 high, and the focus goes to the title, never to a button.
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { Button, Icon, Notice, Text } from "@tonightly/ui-web";
import { C_AI } from "@/src/consumer/me/consentFlow";

/** Said by the phone too (apps/mobile/src/features/ask/useAiGate.tsx). */
export const WAITING = "Checking if Tilly may answer. Your question waits until we know.";
export const OFFLINE_WAITS = "You're offline. Your question waits until you're back online.";
export const NOT_SAVED = "We couldn't confirm that your answer was saved.";
export const SIGNED_OUT = {
  title: "You're no longer signed in",
  body: "Your question waits. Sign in again, or ask without signing in: then your saved allergies and diet are not used.",
  signIn: "Sign in again",
  goOn: "Ask without signing in",
};
const SAY_WAITING_MS = 1_000;

const isField = (e: EventTarget | null) => e instanceof HTMLElement && e.matches("input, textarea, select, [contenteditable]");

/** Has the person gone to a field, or typed in one, since the question came here? (The field it was sent from may still have the focus.) */
export function useTyping() {
  const typing = useRef(false);
  useEffect(() => {
    const seen = (e: Event) => { typing.current ||= isField(e.target); };
    for (const type of ["focusin", "input"]) document.addEventListener(type, seen);
    return () => { for (const type of ["focusin", "input"]) document.removeEventListener(type, seen); };
  }, []);
  return typing;
}
export type Typing = RefObject<boolean>;
/** While somebody types, the focus stays where it is: the next letters would be lost. */
export const mayFocus = (typing: Typing) => !(typing.current && isField(document.activeElement));

function Panel({ title, testId, icon, typing, problem, children }: { title: string; testId: string; icon?: boolean; typing: Typing; problem?: string; children: ReactNode }) {
  const id = useId();
  const box = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  // Again when a problem is said: the button that was tapped was off meanwhile, and had lost the focus.
  useEffect(() => {
    if (!mayFocus(typing)) return;
    heading.current?.focus();
    // The buttons above the phone's tab bar (it lies over the page): both are in sight, or a scroll away together.
    box.current?.scrollIntoView?.({ block: "nearest" });
  }, [typing, problem]);
  return (
    <section ref={box} aria-labelledby={id} className="c-soft c-stack" style={{ padding: "1rem", gap: "0.75rem", scrollMarginBlock: "4.5rem calc(5rem + env(safe-area-inset-bottom))" }} data-testid={testId}>
      <h2 id={id} ref={heading} tabIndex={-1} className="tn-t-title-3" style={{ margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
        {icon ? <Icon name="sparkle" weight="fill" size={24} className="tn-ask-spark" /> : null}{title}
      </h2>
      {children}
    </section>
  );
}

/** Side by side where both fit: stacked, the second would be out of sight on a small phone. `min`: the longer label. */
function Two({ min, children }: { min: string; children: ReactNode }) {
  return <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(${min}, 1fr))`, gap: "0.5rem" }}>{children}</div>;
}

/** The two answers of a card: the same in size, colour and weight. */
const EQUAL = { variant: "secondary", size: "sm", full: true, style: { minHeight: 44 } } as const;

export function TillyCard({ busy, problem, typing, onAnswer }: { busy?: boolean; problem?: string; typing: Typing; onAnswer: (yes: boolean) => void }) {
  return (
    <Panel title={C_AI.title} testId="ask-ai_assistant" icon typing={typing} problem={problem}>
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Text variant="body" color="text-2" as="p">{C_AI.body}</Text>
      <Two min="7.5rem">
        <Button {...EQUAL} disabled={busy} onClick={() => onAnswer(true)}>{C_AI.yes}</Button>
        <Button {...EQUAL} disabled={busy} onClick={() => onAnswer(false)}>{C_AI.no}</Button>
      </Two>
    </Panel>
  );
}

export function SignedOutCard({ busy, typing, onSignIn, onGoOn }: { busy?: boolean; typing: Typing; onSignIn: () => void; onGoOn: () => void }) {
  return (
    <Panel title={SIGNED_OUT.title} testId="ask-signed-out" typing={typing}>
      <Text variant="body" color="text-2" as="p">{SIGNED_OUT.body}</Text>
      <Two min="11rem">
        <Button {...EQUAL} disabled={busy} onClick={onSignIn}>{SIGNED_OUT.signIn}</Button>
        <Button {...EQUAL} disabled={busy} onClick={onGoOn}>{SIGNED_OUT.goOn}</Button>
      </Two>
    </Panel>
  );
}

/** After a "Not now": what still works. It takes the focus the card had. */
export function Dropped({ problem }: { problem?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);
  return (
    <div ref={box} tabIndex={-1} className="c-stack" style={{ gap: "0.75rem", outline: "none" }} data-testid="ask-dropped">
      <Notice>{C_AI.ifNo}</Notice>
      {problem ? <Notice tone="error">{problem}</Notice> : null}
    </div>
  );
}

/** Nothing for a moment, then a line, so a slow read never looks like a lost question. */
export function Waiting() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), SAY_WAITING_MS);
    return () => clearTimeout(t);
  }, []);
  return slow ? <Notice>{WAITING}</Notice> : null;
}
