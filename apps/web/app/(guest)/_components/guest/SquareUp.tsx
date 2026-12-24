"use client";
/**
 * pt40: the bill split on the plan link: what this guest's share is, the M-Pesa number to send it to,
 * "I've paid" or "paid in cash", and who has paid. Plansy never holds, moves or asks for money: the
 * guest sends it from their own M-Pesa (or hands over cash) and only the mark is saved.
 * The tap says which bill and amount it was for: if that changed, nothing is saved and the page says so.
 * It shows nothing until the person who paid the bill has put this guest in a split.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { billChangedWords, formatPhone, type SeenShare } from "@tonightly/contracts";
import { BROKE, OFFLINE } from "../../_lib/guest/client";
import type { GuestSquareUp as View, GuestSquareUpLine, PaidIn } from "../../_lib/guest/squareup";

const POLL_MS = 15_000;
const ksh = (n: number) => `KSh ${new Intl.NumberFormat("en-GB").format(n)}`;

type Answer = { ok: true; squareUp: View | null } | { ok: false; message: string };

type Sure = SeenShare & { paidIn: PaidIn };

async function call(code: string, paid?: Sure): Promise<Answer> {
  let res: Response;
  try {
    res = await fetch(`/guest-api/${encodeURIComponent(code)}/square-up`, {
      method: paid ? "POST" : "GET",
      headers: { accept: "application/json", ...(paid ? { "content-type": "application/json" } : {}) },
      body: paid ? JSON.stringify({ paidIn: paid.paidIn, seen: { squareUpId: paid.squareUpId, due: paid.due } }) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    return { ok: false, message: OFFLINE };
  }
  const v = (await res.json().catch(() => null)) as { squareUp?: View | null; error?: { message?: string } } | null;
  if (!res.ok || !v || v.squareUp === undefined) return { ok: false, message: v?.error?.message || BROKE };
  return { ok: true, squareUp: v.squareUp };
}

export function lineWords(l: Pick<GuestSquareUpLine, "state" | "paidIn" | "due">): string {
  const cash = l.paidIn === "cash" ? " in cash" : "";
  if (l.state === "confirmed") return `Paid${cash}`;
  if (l.state === "marked_paid") return `Says paid${cash}, not confirmed yet`;
  if (l.state === "waived") return "Let off";
  return l.due > 0 ? "Not paid yet" : "Nothing to pay";
}

export function GuestSquareUpPanel({ squareUp, sure, busy, error, onSure, onPaid }: {
  squareUp: View;
  /** Which "paid" the guest is being asked to confirm, if any. */
  sure: PaidIn | null;
  busy: boolean;
  error: string | null;
  onSure: (p: PaidIn | null) => void;
  onPaid: () => void;
}) {
  const [copied, setCopied] = useState<"number" | "amount" | "failed" | null>(null);
  const mine = squareUp.lines.find((l) => l.you);
  if (!mine) return null;
  const amount = ksh(mine.due);
  const gone = squareUp.payerGone === true;
  const owes = !gone && squareUp.status === "open" && mine.state === "owed" && mine.due > 0;
  const number = squareUp.payTo ? formatPhone(squareUp.payTo.number) : null;
  const mineWords =
    mine.state === "confirmed" ? `Your ${amount} is paid${mine.paidIn === "cash" ? " in cash" : ""}.`
    : mine.state === "marked_paid" ? `You said you paid ${amount}${mine.paidIn === "cash" ? " in cash" : ""}. ${gone ? "It was not confirmed." : "The person who paid the bill confirms it."}`
    : mine.state === "waived" ? "You were let off: nothing to pay."
    : mine.due > 0 ? `Your part is ${amount}.` : "Nothing to pay.";

  // M-Pesa's Send money takes the local form of the number and plain digits for the amount.
  const copy = async (what: "number" | "amount") => {
    const raw = squareUp.payTo?.number ?? "";
    const text = what === "amount" ? String(mine.due) : raw.startsWith("+254") ? `0${raw.slice(4)}` : raw;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
    } catch {
      setCopied("failed");
    }
  };

  return (
    <section className="pg-panel" data-testid="guest-square-up">
      <h3 className="pg-label">Square up</h3>
      <p className="pg-sub">
        {squareUp.venueName ? `${squareUp.venueName}. ` : ""}Bill {ksh(squareUp.totalShillings)}{squareUp.tipShillings ? `, with a ${ksh(squareUp.tipShillings)} tip` : ""}.
        {squareUp.status === "settled" ? " Everyone is squared up." : ""}
      </p>
      <p className="pg-note" role="status" data-testid="my-part">{mineWords}</p>
      {gone ? <p className="pg-sub" data-testid="payer-gone">The person who paid this bill left the plan or deleted their account, so nobody can pay or confirm on it any more. If money is still owed, ask the organiser to start a new one.</p> : null}
      {owes ? (
        <>
          {mine.notArrived ? (
            <p className="pg-error" data-testid="not-arrived">
              {mine.notArrived === "cash" ? "The person who paid the bill says the cash hasn't arrived. Check with them before you pay again."
                : "The person who paid the bill says it hasn't arrived. Check your M-Pesa message before you send it again."}
            </p>
          ) : null}
          {number ? <p className="pg-sub" data-testid="pay-to">Send {amount} on M-Pesa to {number}, the number of the person who paid the bill. Or hand them cash.</p> : null}
          {number ? (
            <div className="pg-ask">
              <button type="button" className="pg-btn pg-btn--sm pg-btn--tinted" onClick={() => void copy("number")}>{copied === "number" ? "Copied" : "Copy number"}</button>
              <button type="button" className="pg-btn pg-btn--sm pg-btn--tinted" onClick={() => void copy("amount")}>{copied === "amount" ? "Copied" : "Copy amount"}</button>
            </div>
          ) : null}
          {copied === "failed" ? <p className="pg-sub" role="status">Your browser wouldn&apos;t copy. Select the number and amount above instead.</p> : null}
          {sure ? (
            <div role="group" aria-label={`Paid ${amount}?`} data-testid="confirm-paid">
              <p className="pg-sub">{sure === "cash" ? `Only tap this after you have handed over ${amount} in cash.` : `Only tap this after M-Pesa confirms you sent ${amount}.`}</p>
              <button type="button" className="pg-btn pg-btn--full" disabled={busy} onClick={onPaid}>{sure === "cash" ? "Yes, I paid in cash" : "Yes, I've sent it"}</button>
              <button type="button" className="pg-btn pg-btn--full pg-btn--tinted" disabled={busy} onClick={() => onSure(null)}>Not yet</button>
            </div>
          ) : (
            <>
              <button type="button" className="pg-btn pg-btn--full" onClick={() => onSure("mpesa")}>I&apos;ve paid {amount}</button>
              <button type="button" className="pg-btn pg-btn--full pg-btn--tinted" onClick={() => onSure("cash")}>I paid in cash</button>
            </>
          )}
        </>
      ) : null}
      {error ? <p className="pg-error" role="alert">{error}</p> : null}
      <h4 className="pg-opt-name">Who has paid</h4>
      <ul className="pg-list">
        {squareUp.lines.map((l, i) => (
          <li key={i} className="pg-item">
            <div className="pg-grow">
              <p className="pg-opt-name">{l.you ? "You" : l.name || (l.left ? "Someone who left" : "Someone in the plan")}</p>
              <p className="pg-opt-meta">{lineWords(l)}</p>
            </div>
            <span className="pg-opt-name">{ksh(l.due)}</span>
          </li>
        ))}
      </ul>
      <p className="pg-sub">Nobody pays through Plansy, and it never asks for your PIN.</p>
    </section>
  );
}

export function GuestSquareUpSection({ code }: { code: string }) {
  const [squareUp, setSquareUp] = useState<View | null>(null);
  // What the guest is being asked to confirm, with the bill and amount on the page when they tapped.
  const [sure, setSure] = useState<Sure | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // One tap, one call; and a slow read must not paint over the answer to a tap.
  const sending = useRef(false);
  const writes = useRef(0);

  const read = useCallback(async () => {
    if (sending.current) return;
    const before = writes.current;
    const r = await call(code);
    if (before !== writes.current) return;
    if (r.ok) setSquareUp(r.squareUp);
    setLoadError(r.ok ? null : r.message);
  }, [code]);

  useEffect(() => {
    // read sets state only after the network answers.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void read();
    const tick = () => { if (document.visibilityState === "visible") void read(); };
    const t = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [read]);

  const paid = async () => {
    if (sending.current || !sure) return;
    sending.current = true;
    writes.current++;
    setBusy(true);
    setError(null);
    const r = await call(code, sure);
    sending.current = false;
    setBusy(false);
    if (r.ok) {
      setSquareUp(r.squareUp);
      setSure(null);
    } else {
      setError(r.message);
      void read(); // the split may have moved on: show it as it is now
    }
  };

  const mine = squareUp?.lines.find((l) => l.you) ?? null;
  // The bill changed between the two taps: close the question and say so. It stays until they answer again.
  const changed = sure && (squareUp?.id !== sure.squareUpId || mine?.due !== sure.due) ? billChangedWords(sure, mine?.due ?? null) : null;
  if (!squareUp || !mine) {
    if (changed) return <section className="pg-panel" data-testid="guest-square-up-changed"><p className="pg-sub" role="alert">{changed}</p></section>;
    return loadError ? (
      <section className="pg-panel" data-testid="guest-square-up-error">
        <p className="pg-sub">We couldn&apos;t check for a bill split. {loadError}</p>
        <button type="button" className="pg-btn pg-btn--sm pg-btn--tinted" onClick={() => void read()}>Try again</button>
      </section>
    ) : null;
  }
  const ask = (paidIn: PaidIn | null) => {
    setSure(paidIn && { paidIn, squareUpId: squareUp.id, due: mine.due });
    setError(null);
  };
  return <GuestSquareUpPanel squareUp={squareUp} sure={changed ? null : sure?.paidIn ?? null} busy={busy} error={changed ?? error} onSure={ask} onPaid={() => void paid()} />;
}
