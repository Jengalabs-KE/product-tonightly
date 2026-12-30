"use client";

import { useActionState, useState } from "react";
import { requestCode, verifyCode, type FormState } from "@/src/server/actions.ts";

export function SignInForm() {
  const [sent, ask, asking] = useActionState<FormState, FormData>(requestCode, { step: "email" });
  const [checked, check, checking] = useActionState<FormState, FormData>(verifyCode, {});
  // "Use another email" sets aside the answers so far, until the next code is asked for.
  const [aside, setAside] = useState<{ sent: FormState; checked: FormState } | null>(null);
  const before = aside?.sent === sent && aside.checked === checked;
  const step = before ? "email" : (checked.step ?? sent.step ?? "email");
  const email = checked.email ?? sent.email ?? "";
  const msg = before ? undefined : (checked.message ?? sent.message);
  const ok = checked.message ? checked.ok : sent.ok;

  return (
    <div className="panel">
      {step === "email" ? (
        <form action={ask} className="stack">
          <div className="field">
            <label htmlFor="email">Work email</label>
            <input id="email" name="email" type="email" autoComplete="username" required autoFocus defaultValue={email} />
          </div>
          <button className="primary" type="submit" disabled={asking}>
            {asking ? "Sending…" : "Send me a code"}
          </button>
        </form>
      ) : (
        <form action={check} className="stack">
          <input type="hidden" name="email" value={email} />
          <p className="small muted">Code sent to {email}.</p>
          <div className="field">
            <label htmlFor="code">Code from the email</label>
            <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,12}" required autoFocus />
          </div>
          <button className="primary" type="submit" disabled={checking}>
            {checking ? "Checking…" : "Sign in"}
          </button>
        </form>
      )}
      {step === "email" ? null : (
        <div className="row" style={{ marginTop: 8 }}>
          <form action={ask}>
            <input type="hidden" name="email" value={email} />
            <button type="submit" disabled={asking}>
              {asking ? "Sending…" : "Send again"}
            </button>
          </form>
          <button type="button" onClick={() => setAside({ sent, checked })}>
            Use another email
          </button>
        </div>
      )}
      {msg ? (
        <div className={`msg ${ok ? "ok" : "bad"}`} role={ok ? "status" : "alert"}>
          {msg}
        </div>
      ) : null}
    </div>
  );
}
