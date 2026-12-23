"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cancelTester, makeTesterCode } from "./actions.ts";
import type { MadeCode } from "./contract.ts";

/** Makes a code and shows it once: it lives only in this page's memory, and a reload loses it. */
export function MakeCode() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [made, setMade] = useState<MadeCode | null>(null);
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const get = (k: string) => String(f.get(k) ?? "");
    setMade(null);
    setError(null);
    start(async () => {
      const r = await makeTesterCode({ label: get("label"), phone: get("phone"), endsOn: get("endsOn") });
      if (!r.ok) return setError(r.error.message);
      setMade(r.result as MadeCode);
      form.reset();
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} data-testid="tester-make">
      <div className="field">
        <label htmlFor="t-label">Label, such as &quot;Group A, 2&quot;. Not a full name or a number</label>
        <input id="t-label" name="label" required minLength={2} maxLength={40} autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor="t-phone">Their phone number. The code works only with it, and it is not stored as typed</label>
        <input id="t-phone" name="phone" type="tel" required minLength={9} maxLength={20} autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor="t-ends">Last day (Nairobi, at most 90 days ahead)</label>
        <input id="t-ends" name="endsOn" type="date" required />
      </div>
      <button type="submit" className="primary" disabled={pending}>{pending ? "Working…" : "Make a code"}</button>
      {made ? (
        <div className="msg ok" role="status" data-testid="tester-code">
          Code for {made.label}: <strong className="code">{made.code}</strong>. Copy it now: it is not shown again.
        </div>
      ) : null}
      {error ? <div className="msg bad" role="alert">{error}</div> : null}
    </form>
  );
}

export function CancelCode({ id, label }: { id: string; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        disabled={pending}
        aria-label={`Cancel the code for ${label}`}
        onClick={() => {
          if (!window.confirm(`Cancel the code for ${label}? They are signed out at once.`)) return;
          start(async () => {
            const r = await cancelTester(id);
            if (r.ok) router.refresh();
            else setError(r.error.message);
          });
        }}
      >
        {pending ? "Working…" : "Cancel"}
      </button>
      {error ? <div className="msg bad" role="alert">{error}</div> : null}
    </>
  );
}
