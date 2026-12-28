"use client";

import { useEffect, useRef, useState, type ComponentType, type FormEvent } from "react";
import { Button, Text, TextField } from "@tonightly/ui-web";
import { inviteCodeComplete, tidyInviteCode } from "@tonightly/contracts";
import { privacyHref } from "@/src/legal-links";
import { noteSignIn } from "@/src/consumer/session/termsNote";
import { deviceId, saveSession } from "../_lib/store";
import { errorCode, errorText } from "../_lib/errors";
import type { TermsStepProps } from "./TermsStep";
import { looksLikePhone, maskPhone, phoneForApi } from "../_lib/format";

export type SignInResult = { remindersConsent: boolean; isNewAccount: boolean };

/**
 * What to record for the reminders box. Consents are account-wide and the latest answer wins, so an
 * unticked box records "no" only for a brand-new account; it never withdraws an earlier "yes".
 */
export function reminderAnswer(r: SignInResult): boolean | null {
  if (r.remindersConsent) return true;
  return r.isNewAccount ? false : null;
}

/**
 * C-WAR v1 from docs/legal/07-consent-wording.md, word for word, stored with its ID and version.
 * The legal text names the number; on this form it is the number typed above.
 */
export const REMINDERS_WORDING = "Get reminders for this plan on WhatsApp at this number? Only messages about your plans and bookings. Reply STOP to end them.";
export const remindersConsent = (granted: boolean) =>
  ({ type: "whatsapp_reminders", granted, wordingVersion: "c-war-1", surface: "web" }) as const;

type Step =
  | { kind: "details" }
  | { kind: "code"; phone: string; firstName: string; reminders: boolean; invite: boolean; sentAt: number; resendAt: number; expiresAt: number };

/**
 * W1 + W2: first name and phone, then the 6-digit code. Creates a web guest account when the
 * number is new, or signs in the member who owns it.
 */
export function SignIn({
  title,
  intro,
  submitLabel,
  onSignedIn,
  onWarm,
}: {
  title: string;
  intro: string;
  submitLabel: string;
  onSignedIn: (r: SignInResult) => void | Promise<void>;
  /** Called once when the guest starts filling the form: load the next screens meanwhile. */
  onWarm?: () => void;
}) {
  const [step, setStep] = useState<Step>({ kind: "details" });
  const [firstName, setFirstName] = useState("");
  const [phone, setPhone] = useState("");
  const [reminders, setReminders] = useState(false);
  const [error, setError] = useState<{ field?: "name" | "phone" | "code"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const warmed = useRef(false);
  function warm() {
    if (warmed.current) return;
    warmed.current = true;
    void import("../_lib/api").catch(() => undefined);
    onWarm?.();
  }

  async function sendCode(name: string, number: string, wantReminders: boolean) {
    setBusy(true);
    setError(null);
    try {
      const { callPublic } = await import("../_lib/api");
      const r = await callPublic("otpStart", { body: { phone: phoneForApi(number), deviceId: deviceId() } });
      const now = Date.now();
      setStep({
        kind: "code",
        phone: phoneForApi(number),
        firstName: name.trim(),
        reminders: wantReminders,
        invite: r.codeKind === "invite",
        sentAt: now,
        resendAt: now + r.resendAfterSeconds * 1000,
        expiresAt: now + r.expiresInSeconds * 1000,
      });
    } catch (e) {
      const code = errorCode(e);
      setError({ field: code === "bad_request" ? "phone" : undefined, text: code === "bad_request" ? "Check the number. Use the one you have on WhatsApp, like 0712 345 678." : errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  function onDetails(e: FormEvent) {
    e.preventDefault();
    if (!firstName.trim()) return setError({ field: "name", text: "Add your first name so the crew knows it's you." });
    if (!looksLikePhone(phone)) return setError({ field: "phone", text: "Check the number. Use the one you have on WhatsApp, like 0712 345 678." });
    void sendCode(firstName, phone, reminders);
  }

  if (step.kind === "code") {
    return (
      <CodeStep
        step={step}
        busy={busy}
        setBusy={setBusy}
        onBack={() => {
          setError(null);
          setStep({ kind: "details" });
        }}
        onResend={() => sendCode(step.firstName, step.phone, step.reminders)}
        resendError={error && !error.field ? error.text : null}
        onSignedIn={onSignedIn}
      />
    );
  }

  return (
    <section className="g-card" aria-labelledby="g-signin-title">
      <Text variant="title-3" as="h2" id="g-signin-title">{title}</Text>
      <Text variant="caption" color="muted" as="p" className="g-gap-xs">{intro}</Text>
      <form className="g-form" onSubmit={onDetails} onFocus={warm} noValidate>
        <div className="g-form-row">
          <TextField label="First name" name="given-name" autoComplete="given-name" maxLength={40} value={firstName}
            onChange={(e) => setFirstName(e.target.value)} outline error={error?.field === "name" ? error.text : undefined} />
          <TextField label="Phone (for a one-time code)" name="tel" type="tel" inputMode="tel" autoComplete="tel" placeholder="0712 345 678"
            value={phone} onChange={(e) => setPhone(e.target.value)} outline error={error?.field === "phone" ? error.text : undefined} />
        </div>
        <label className="g-check">
          <input type="checkbox" checked={reminders} onChange={(e) => setReminders(e.target.checked)} />
          <span className="tn-t-body g-check-text">{REMINDERS_WORDING}</span>
        </label>
        {error && !error.field ? <p className="g-error" role="alert">{error.text}</p> : null}
        <Button type="submit" full loading={busy}>{submitLabel}</Button>
        <Text variant="caption" color="muted" as="p" className="g-fine">
          We use your number to sign you in and, if you ask, to send reminders. You stay signed in on this browser until 7
          days after the plan. Under the Kenya Data Protection Act you can see what we hold, fix it or delete it, any
          time. <a className="g-inline-link" href={privacyHref()} target="_blank" rel="noopener noreferrer">Privacy notice</a>
        </Text>
      </form>
    </section>
  );
}

function CodeStep({
  step,
  busy,
  setBusy,
  onBack,
  onResend,
  resendError,
  onSignedIn,
}: {
  step: Extract<Step, { kind: "code" }>;
  busy: boolean;
  setBusy: (v: boolean) => void;
  onBack: () => void;
  onResend: () => void;
  resendError: string | null;
  onSignedIn: (r: SignInResult) => void | Promise<void>;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [firstSent] = useState(step.sentAt);
  const input = useRef<HTMLInputElement>(null);
  const sentRef = useRef("");
  /** A full account with no answer to the terms at the API: the same step as on the main sign-in. */
  const [ask, setAsk] = useState<{ Step: ComponentType<TermsStepProps>; props: TermsStepProps } | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  async function verify(value: string) {
    if (busy || sentRef.current === value) return;
    sentRef.current = value;
    setBusy(true);
    setError(null);
    try {
      const { callPublic } = await import("../_lib/api");
      const session = await callPublic("otpVerify", {
        body: { phone: step.phone, code: value, deviceId: deviceId(), platform: "web", guest: { firstName: step.firstName } },
      });
      // Waiting to be deleted: the API takes nothing from that account, so nothing is noted or asked here.
      if (!session.user.deleteAt) noteSignIn(session);
      saveSession(session);
      const go = () => onSignedIn({ remindersConsent: step.reminders, isNewAccount: session.isNewAccount });
      // Loaded only when needed. If it cannot load, the person goes on, and the next opening asks (useLinkTerms.tsx).
      const terms = session.askTerms && !session.user.deleteAt ? await import("./TermsStep").catch(() => null) : null;
      if (terms && !terms.sentLater(session.user.id)) setAsk({ Step: terms.TermsStep, props: { user: session.user, onDone: go, onOther: onBack } });
      else await go();
    } catch (e) {
      const c = errorCode(e);
      sentRef.current = "";
      setError(
        // One answer for a wrong, expired or used-up SMS code: the API does not say which. For an invite code it does.
        c === "code_wrong" && !step.invite ? "That code isn't right or has run out. Check the SMS, or send a new one." : errorText(e),
      );
      if (!step.invite) setCode(""); // an invite code is long: keep it, to fix one letter
      input.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  const waitResend = Math.max(0, Math.ceil((step.resendAt - now) / 1000));
  const expired = !step.invite && now >= step.expiresAt;

  if (ask) return <ask.Step {...ask.props} />;
  if (step.invite) {
    return (
      <section className="g-card" aria-labelledby="g-code-title">
        <Text variant="title-3" as="h2" id="g-code-title">Enter your invite code</Text>
        <Text variant="caption" color="muted" as="p" className="g-gap-xs">
          Plansy is open to a small test group. Your code came from the person who invited you, and works only with your own number ({maskPhone(step.phone)}). We don&apos;t text you one.
        </Text>
        <form className="g-form" onSubmit={(e) => { e.preventDefault(); if (inviteCodeComplete(code)) void verify(code); }} noValidate>
          <TextField label="Invite code" name="invite" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABCDE-23456"
            value={code} outline onChange={(e) => { setCode(tidyInviteCode(e.target.value)); setError(null); }} error={error ?? undefined} id="g-code-input" />
          <Button type="submit" full loading={busy} disabled={!inviteCodeComplete(code)}>Check code</Button>
          <button type="button" className="g-link" onClick={onBack}>Change number</button>
        </form>
        <FocusById id="g-code-input" inputRef={input} />
      </section>
    );
  }

  return (
    <section className="g-card" aria-labelledby="g-code-title">
      <Text variant="title-3" as="h2" id="g-code-title">Enter your code</Text>
      <Text variant="caption" color="muted" as="p" className="g-gap-xs">
        We sent a 6-digit code by SMS to {maskPhone(step.phone)}. It works for {Math.max(1, Math.round((step.expiresAt - step.sentAt) / 60_000))} minutes.
      </Text>
      <form className="g-form" onSubmit={(e) => { e.preventDefault(); if (/^\d{6}$/.test(code)) void verify(code); }} noValidate>
        <TextField
          label="6-digit code"
          name="one-time-code"
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={6}
          className="g-code"
          value={code}
          outline
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 6);
            setCode(v);
            if (v.length === 6) void verify(v);
          }}
          error={error ?? (expired ? "This code has expired. Send a new one." : undefined)}
          id="g-code-input"
        />
        {resendError ? <p className="g-error" role="alert">{resendError}</p> : null}
        <p className="tn-t-caption tn-c-success" role="status">{step.sentAt !== firstSent && !resendError ? `New code sent to ${maskPhone(step.phone)} at ${new Date(step.sentAt).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", second: "2-digit" })}.` : ""}</p>
        <Button type="submit" full loading={busy} disabled={code.length !== 6}>Check code</Button>
        <div className="g-row-between">
          <button type="button" className="g-link" onClick={onBack}>Change number</button>
          <button type="button" className="g-link" onClick={onResend} disabled={waitResend > 0 || busy}>
            {waitResend > 0 ? `Send a new code in ${waitResend}s` : "Send a new code"}
          </button>
        </div>
      </form>
      <FocusById id="g-code-input" inputRef={input} />
    </section>
  );
}

/** The kit's TextField does not forward refs, so find the input by its ID once mounted. */
function FocusById({ id, inputRef }: { id: string; inputRef: React.RefObject<HTMLInputElement | null> }) {
  useEffect(() => {
    const el = document.getElementById(id);
    if (el instanceof HTMLInputElement) {
      inputRef.current = el;
      el.focus();
    }
  }, [id, inputRef]);
  return null;
}
