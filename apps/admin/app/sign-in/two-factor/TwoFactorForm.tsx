"use client";

import { useActionState } from "react";
import { verifySecondFactor, type FormState } from "@/src/server/actions.ts";

export function TwoFactorForm() {
  const [state, act, pending] = useActionState<FormState, FormData>(verifySecondFactor, {});
  return (
    <form action={act} className="panel stack">
      <div className="admin-field">
        <label htmlFor="code">Authenticator code</label>
        <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required autoFocus />
      </div>
      <button className="primary" type="submit" disabled={pending}>
        {pending ? "Checking…" : "Continue"}
      </button>
      {state.message ? <div className="msg bad" role="alert">{state.message}</div> : null}
    </form>
  );
}
