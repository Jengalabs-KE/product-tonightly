"use client";
/**
 * Phone sign-in for venue staff (plan/01: the same phone sign-in, then a claim). Always a full
 * account, never a web guest: claim and venue routes are for members only.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Text, TextField } from "@tonightly/ui-web";
import { inviteCodeComplete, tidyInviteCode } from "@tonightly/contracts";
import { privacyHref } from "@/src/legal-links";
import { errorCode, errorText, GUEST_ACCOUNT, signInErrorText } from "../_lib/errors";
import { looksLikePhone, maskPhone, phoneForApi } from "../_lib/format";
import { deviceId, useVenueSession } from "../_lib/session";

type Step = { kind: "phone" } | { kind: "code"; phone: string; invite: boolean; sentAt: number; resendAt: number; expiresAt: number };

export function SignIn({ title, intro }: { title: string; intro: string }) {
  const { api, signedIn } = useVenueSession();
  const [step, setStep] = useState<Step>({ kind: "phone" });
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const sent = useRef("");

  useEffect(() => {
    if (step.kind !== "code") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    document.getElementById("v-code")?.focus();
    return () => clearInterval(t);
  }, [step.kind]);

  async function send(number: string) {
    setBusy(true);
    setError(null);
    try {
      const r = await api.call("otpStart", { body: { phone: phoneForApi(number), deviceId: deviceId() } });
      const t = Date.now();
      setStep({ kind: "code", phone: phoneForApi(number), invite: r.codeKind === "invite", sentAt: t, resendAt: t + r.resendAfterSeconds * 1000, expiresAt: t + r.expiresInSeconds * 1000 });
      setCode("");
      sent.current = "";
    } catch (e) {
      setError(errorCode(e) === "bad_request" ? "Check the number, like 0712 345 678." : signInErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function verify(value: string) {
    if (step.kind !== "code" || busy || sent.current === value) return;
    sent.current = value;
    setBusy(true);
    setError(null);
    try {
      const s = await api.call("otpVerify", { body: { phone: step.phone, code: value, deviceId: deviceId(), platform: "web" } });
      if (s.user.kind !== "member") {
        setError(GUEST_ACCOUNT);
        return;
      }
      signedIn(s);
    } catch (e) {
      const c = errorCode(e);
      sent.current = "";
      if (!step.invite) setCode(""); // an invite code is long: keep it, to fix one letter
      setError(c === "code_wrong" && !step.invite ? "That code isn't right or has run out. Check the SMS, or send a new one." : errorText(e));
    } finally {
      setBusy(false);
    }
  }

  function onPhone(e: FormEvent) {
    e.preventDefault();
    if (!looksLikePhone(phone)) return setError("Check the number, like 0712 345 678.");
    void send(phone);
  }

  if (step.kind === "code" && step.invite) {
    return (
      <section className="v-card v-signin" aria-labelledby="v-signin-t">
        <Text variant="title-3" as="h2" id="v-signin-t">Enter your invite code</Text>
        <Text variant="caption" color="muted" as="p">
          Plansy is open to a small test group. Your code came from the person who invited you, and works only with your own number ({maskPhone(step.phone)}). We don&apos;t text you one.
        </Text>
        <form className="v-form" onSubmit={(e) => { e.preventDefault(); if (inviteCodeComplete(code)) void verify(code); }} noValidate>
          <TextField id="v-code" label="Invite code" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABCDE-23456" value={code} outline
            onChange={(e) => { setCode(tidyInviteCode(e.target.value)); setError(null); }} error={error ?? undefined} />
          <Button type="submit" full loading={busy} disabled={!inviteCodeComplete(code)}>Sign in</Button>
          <Button variant="ghost" size="xs" onClick={() => { setStep({ kind: "phone" }); setCode(""); setError(null); }}>Change number</Button>
        </form>
      </section>
    );
  }

  if (step.kind === "code") {
    const wait = Math.max(0, Math.ceil((step.resendAt - now) / 1000));
    return (
      <section className="v-card v-signin" aria-labelledby="v-signin-t">
        <Text variant="title-3" as="h2" id="v-signin-t">Enter your code</Text>
        <Text variant="caption" color="muted" as="p">We sent a 6-digit code by SMS to {maskPhone(step.phone)}.</Text>
        <form className="v-form" onSubmit={(e) => { e.preventDefault(); if (/^\d{6}$/.test(code)) void verify(code); }} noValidate>
          <TextField id="v-code" label="6-digit code" autoComplete="one-time-code" inputMode="numeric" maxLength={6} value={code} outline
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, "").slice(0, 6);
              setCode(v);
              if (v.length === 6) void verify(v);
            }}
            error={error ?? (now > step.expiresAt ? "This code has expired. Send a new one." : undefined)} />
          <Button type="submit" full loading={busy} disabled={code.length !== 6}>Sign in</Button>
          <div className="v-row-between">
            <Button variant="ghost" size="xs" onClick={() => { setStep({ kind: "phone" }); setError(null); }}>Change number</Button>
            <Button variant="ghost" size="xs" disabled={wait > 0 || busy} onClick={() => void send(step.phone)}>{wait > 0 ? `New code in ${wait}s` : "Send a new code"}</Button>
          </div>
        </form>
      </section>
    );
  }

  return (
    <section className="v-card v-signin" aria-labelledby="v-signin-t">
      <Text variant="title-3" as="h2" id="v-signin-t">{title}</Text>
      <Text variant="caption" color="muted" as="p">{intro}</Text>
      <form className="v-form" onSubmit={onPhone} noValidate>
        <TextField label="Your phone number" type="tel" inputMode="tel" autoComplete="tel" placeholder="0712 345 678" value={phone} outline
          onChange={(e) => setPhone(e.target.value)} error={error ?? undefined} hint="Your own number, for a one-time code. It can differ from the venue's." />
        <Button type="submit" full loading={busy}>Send code</Button>
        <Text variant="caption" color="muted" as="p">
          This signs you in to your Plansy account, the same one as in the app; the privacy notice says how we use your number. Under the Kenya Data Protection Act you can see, fix or delete what we hold.{" "}
          <a href={privacyHref()} target="_blank" rel="noopener noreferrer">Privacy notice</a>
        </Text>
      </form>
    </section>
  );
}
