"use client";
// A full account that signs in on a plan or party link, and that the API has no answer to the terms from, is asked here
// once: the same words and the same call as the main sign-in (src/consumer/session/SignIn.tsx). Loaded only then, so the
// link's first screen stays small.
import { useRef, useState, type FormEvent } from "react";
import { Button, Text } from "@tonightly/ui-web";
import type { Client } from "@tonightly/contracts";
import { TERMS_VERSION } from "@/src/consumer/session/onboarding";
import { agreeToTerms, sendWaitingTerms, termsWait } from "@/src/consumer/session/terms";
import { checkTerms } from "@/src/consumer/session/termsCheck";
import { mustAskTerms, TERMS_CHECK_MS } from "@/src/consumer/session/termsNote";
import { ask, call } from "../_lib/api";
import { errorText } from "../_lib/errors";
import { clearSession, readSession } from "../_lib/store";

export type TermsStepProps = {
  user: { id: string; firstName: string | null };
  /** Ticked: on to the plan. */
  onDone: () => void | Promise<void>;
  /** Signed out again, to use another number. */
  onOther: () => void;
};

/** This page's sign-in, for one account only: nothing is sent, or counts as taken, once it is someone else's. */
function accountCalls(userId: string, send: Client["call"] = call): Pick<Client, "call"> {
  const check = () => {
    if (readSession()?.userId !== userId) throw new Error("Signed out.");
  };
  return {
    async call(name, req) {
      check();
      const res = await send(name, req);
      check();
      return res;
    },
  };
}

/** Ticked in this browser before, and not at the API yet: sent again now, and not asked again. */
export function sentLater(userId: string): boolean {
  if (!termsWait(userId)) return false;
  sendWaitingTerms(accountCalls(userId), userId, () => readSession()?.userId === userId);
  return true;
}

/** Whether to ask, once the API has been asked if it has a record. */
export async function mustAsk(userId: string): Promise<boolean> {
  await checkTerms(accountCalls(userId, ask), userId, () => readSession()?.userId === userId, TERMS_CHECK_MS);
  return mustAskTerms(userId);
}

export function TermsStep({ user, onDone, onOther }: TermsStepProps) {
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const told = useRef(false);

  async function next(e: FormEvent) {
    e.preventDefault();
    if (!agreed || busy) return;
    setBusy(true);
    setError(null);
    // Nothing waits for it: a failed write is sent again later, as on the main sign-in. Once, also when Next is tapped again.
    if (!told.current) agreeToTerms(accountCalls(user.id), user.id, TERMS_VERSION);
    told.current = true;
    try {
      await onDone();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function other() {
    setBusy(true);
    await call("signOut").catch(() => undefined);
    clearSession();
    onOther();
  }

  return (
    <section className="g-card" aria-labelledby="g-terms-title">
      <Text variant="title-3" as="h2" id="g-terms-title">{`Welcome back${user.firstName ? `, ${user.firstName}` : ""}.`}</Text>
      <Text as="p" color="text-2" className="g-gap-xs">One thing before you go on.</Text>
      <form className="g-form" data-step="terms" onSubmit={(e) => void next(e)}>
        <label className="g-check">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span className="tn-t-body g-check-text">I agree to the <a className="g-inline-link" href="/terms" target="_blank" rel="noopener">terms of use</a>.</span>
        </label>
        {error ? <p className="g-error" role="alert">{error}</p> : null}
        <Button type="submit" full loading={busy} disabled={!agreed}>Next</Button>
        <Button variant="ghost" type="button" disabled={busy} onClick={() => void other()}>Use another number</Button>
      </form>
    </section>
  );
}
