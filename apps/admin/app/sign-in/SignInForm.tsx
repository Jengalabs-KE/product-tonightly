"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { signInStep, type FormState } from "@/src/server/actions.ts";

export function SignInForm() {
  // One state for both steps: the newest answer, to a send or to a code, is the one that shows.
  const [now, act, busy] = useActionState<FormState, FormData>(signInStep, { step: "email" });
  // "Use another email" sets the newest answer aside, until the next one.
  const [aside, setAside] = useState<FormState | null>(null);
  const before = aside === now;
  const step = before ? "email" : (now.step ?? "email");
  const email = now.email ?? "";
  const msg = before ? undefined : now.message;

  return (
    <div className="panel">
      {step === "email" ? (
        <form action={act} className="stack">
          <div className="field">
            <label htmlFor="email">Work email</label>
            <input id="email" name="email" type="email" autoComplete="username" required autoFocus defaultValue={email} />
          </div>
          <Submit primary busy={busy} words="Send me a code" doing="Sending…" />
        </form>
      ) : (
        <form action={act} className="stack">
          <input type="hidden" name="email" value={email} />
          <p className="small muted">Code sent to {email}.</p>
          <div className="field">
            <label htmlFor="code">Code from the email</label>
            <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,12}" required autoFocus />
          </div>
          <Submit primary busy={busy} words="Sign in" doing="Checking…" />
        </form>
      )}
      {step === "email" ? null : (
        <>
          <div className="row" style={{ marginTop: 8 }}>
            <form action={act}>
              <input type="hidden" name="email" value={email} />
              <Submit busy={busy} words="Send again" doing="Sending…" />
            </form>
            <button type="button" disabled={busy} onClick={() => setAside(now)}>
              Use another email
            </button>
          </div>
          <p className="small muted">You can ask for a new code a minute after the last one.</p>
        </>
      )}
      {msg ? (
        <div className={`msg ${now.ok ? "ok" : "bad"}`} role={now.ok ? "status" : "alert"}>
          {msg}
        </div>
      ) : null}
    </div>
  );
}

/** Shut while either step is under way; says so only on the button that was pressed. */
function Submit(props: { busy: boolean; words: string; doing: string; primary?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button className={props.primary ? "primary" : undefined} type="submit" disabled={props.busy}>
      {pending ? props.doing : props.words}
    </button>
  );
}
