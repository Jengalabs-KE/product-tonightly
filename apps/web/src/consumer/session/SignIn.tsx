"use client";
// Sign in (screen 2): phone number, a 6-digit code, then a first name for a new account.
// Google and Apple sign-in appear once the founder's credentials exist (plan/00 accounts #15).
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, CrewArt, Notice, Text, TextField } from "@tonightly/ui-web";
import { deviceId, errorText, useSession } from "./SessionProvider";

/**
 * Only same-site paths: never send someone to another site after sign-in. Browsers drop tabs and
 * new lines inside URLs ("/\t/evil.example" is "//evil.example"), so anything but plain printable
 * text is refused, and the result is parsed and checked to stay on this origin.
 */
export function safeNext(raw: string | null): string {
  if (!raw || raw.length > 500 || !raw.startsWith("/") || raw.includes("\\")) return "/";
  for (let i = 0; i < raw.length; i++) {
    const c = raw.charCodeAt(i);
    if (c < 0x20 || c === 0x7f) return "/";
  }
  let u: URL;
  try {
    u = new URL(raw, "https://tonightly.invalid");
  } catch {
    return "/";
  }
  if (u.origin !== "https://tonightly.invalid" || u.pathname.startsWith("/sign-in") || u.pathname.startsWith("//")) return "/";
  return u.pathname + u.search + u.hash;
}

type Step = "phone" | "code" | "name";

export function SignIn() {
  const { state, api, signedIn, setMe } = useSession();
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (state.status === "signed-in" && step === "phone") router.replace(next);
  }, [state.status, step, next, router]);
  useEffect(() => {
    if (step !== "code") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [step]);

  const sendCode = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.call("otpStart", { body: { phone: phone.trim(), deviceId: deviceId() } });
      setResendAt(Date.now() + r.resendAfterSeconds * 1000);
      setStep("code");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true);
    setError(null);
    try {
      const s = await api.call("otpVerify", { body: { phone: phone.trim(), code: code.trim(), deviceId: deviceId(), platform: "web" } });
      signedIn(s);
      // Back while the account waits to be deleted: only the privacy page works, so go there to keep it.
      if (s.user.deleteAt) router.replace("/me/privacy#rights");
      else if (!s.user.firstName) setStep("name");
      else router.replace(next);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const saveName = async () => {
    setBusy(true);
    setError(null);
    try {
      const me = await api.call("updateMe", { body: { firstName: name.trim() } });
      setMe(me);
      router.replace(next);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));
  return (
    <div className="c-wrap c-narrow" style={{ maxWidth: 440, paddingTop: "2rem" }}>
      <div className="c-center"><CrewArt width={150} /></div>
      {step === "phone" ? (
        <form className="c-form" onSubmit={(e) => { e.preventDefault(); void sendCode(); }}>
          <div>
            <Text variant="title-1" as="h1">Sign in</Text>
            <Text variant="body" color="text-2" as="p" style={{ marginTop: 4 }}>Your plans, votes and saves, on every device. We text you a 6-digit code.</Text>
          </div>
          <TextField label="Phone number" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="07XX XXX XXX or +254..." value={phone} onChange={(e) => setPhone(e.target.value)} required minLength={9} maxLength={20} icon="device-mobile" error={error ?? undefined} />
          <Button type="submit" full loading={busy} disabled={phone.trim().length < 9}>Send code</Button>
          <Text variant="caption" color="muted" as="p">We use your number to sign you in and to let friends add you to plans. We never show it to anyone. How we use it and your rights: <a href="/privacy">privacy at a glance</a>.</Text>
          <Button variant="ghost" type="button" onClick={() => router.push(next)}>Skip for now</Button>
        </form>
      ) : step === "code" ? (
        <form className="c-form" onSubmit={(e) => { e.preventDefault(); void verify(); }}>
          <div>
            <Text variant="title-1" as="h1">Enter the code</Text>
            <Text variant="body" color="text-2" as="p" style={{ marginTop: 4 }}>We sent 6 digits to {phone}. It works for 5 minutes.</Text>
          </div>
          <TextField autoFocus label="6-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} error={error ?? undefined} />
          <Button type="submit" full loading={busy} disabled={code.length !== 6}>Sign in</Button>
          <div className="c-row-between">
            <button type="button" className="c-link-btn" onClick={() => { setStep("phone"); setCode(""); setError(null); }}>Change number</button>
            <button type="button" className="c-link-btn" disabled={wait > 0 || busy} onClick={() => void sendCode()}>{wait > 0 ? `Send again in ${wait}s` : "Send again"}</button>
          </div>
        </form>
      ) : (
        <form className="c-form" onSubmit={(e) => { e.preventDefault(); void saveName(); }}>
          <div>
            <Text variant="title-1" as="h1">What should your crew call you?</Text>
            <Text variant="body" color="text-2" as="p" style={{ marginTop: 4 }}>Your first name shows on plans you join.</Text>
          </div>
          <TextField label="First name" name="firstName" autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} error={error ?? undefined} />
          <Button type="submit" full loading={busy} disabled={!name.trim()}>Continue</Button>
        </form>
      )}
      <noscript><Notice tone="warning">Sign-in needs JavaScript.</Notice></noscript>
    </div>
  );
}
