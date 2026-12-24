"use client";
/**
 * pfgdel: "What Plansy keeps about you" for a guest with only a link: the list, what goes and what stays,
 * and the delete with one more question before it. Nobody on the plan is told who deleted.
 */
import { useEffect, useRef, useState } from "react";
import { REPORT_KEEP_YEARS } from "@tonightly/contracts";
import { formatDay, formatMoney, formatTime, humanise } from "../../_lib/format";
import { BROKE, OFFLINE } from "../../_lib/guest/client";
import type { Deleted, GuestMyData } from "../../_lib/guest/my-data";
import { removeLinkPlan } from "../../_lib/linkPlans";
import { Frame } from "./Frame";
import { CheckIcon } from "./Icons";

const VOTE = { in: "In", maybe: "Maybe", pass: "Pass" } as const;
const BILL = { owed: "not paid yet", marked_paid: "you said you paid", confirmed: "paid", waived: "let off" } as const;
/** A bill that was taken back or replaced: still kept, but nothing is owed on it. */
const billWords = (b: GuestMyData["bills"][number]) =>
  !b.cancelled ? BILL[b.state] : b.state === "marked_paid" || b.state === "confirmed" ? `cancelled, ${BILL[b.state]}` : "cancelled, nothing to pay";
const place = (p: string | null) => p ?? "A place no longer listed";
const when = (iso: string) => `${formatDay(iso)}, ${formatTime(iso)}`;
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What we keep, a line each. Only what there is. */
export function rows(d: GuestMyData): { label: string; lines: string[] }[] {
  const answer = [
    d.answer === "in" ? "You're in" : d.answer === "out" ? "You can't make it" : "No answer yet",
    ...(d.stillComing ? [`Still coming: ${d.stillComing}`] : []),
    ...(d.waitingForSeat ? ["You're in line for a seat"] : []),
    ...(d.askedForAnotherPlace ? ["You asked for another place"] : []),
  ];
  const n = d.needs;
  const needs = n ? [
    ...(n.diet.length ? [`Food: ${n.diet.map(humanise).join(", ")}`] : []),
    ...(n.allergies.length ? [`Allergies: ${n.allergies.map(humanise).join(", ")}`] : []),
    ...(n.maxSpendMinor === null ? [] : [`Most you'd spend: ${formatMoney(n.maxSpendMinor, n.currency)}`]),
    ...(n.areas.length ? [`Can't get to: ${n.areas.join(", ")}`] : []),
  ] : [];
  return [
    { label: "Name", lines: [d.nameFromOrganiser ? `${d.firstName} (the organiser added you)` : d.firstName] },
    { label: "Answer", lines: answer },
    { label: "Votes", lines: d.votes.map((v) => `${place(v.place)}: ${VOTE[v.value]}`) },
    { label: "Times that work", lines: d.times.map(when) },
    { label: "Can't do", lines: d.cant.map((c) => (c.reason ? `${place(c.place)}: “${c.reason}”` : place(c.place))) },
    { label: "Needs", lines: needs },
    { label: "Suggested", lines: d.suggestions.map((s) => (s.start ? when(s.start) : place(s.place))) },
    { label: "Suggested in your own words", lines: d.typed ? [d.typed] : [] },
    { label: "Photos", lines: d.photos ? [count(d.photos, "photo in the album", "photos in the album")] : [] },
    { label: "Your part of the bill", lines: d.bills.map((b) => `${formatMoney(b.amountMinor, b.currency)}, ${billWords(b)}`) },
    { label: "Phone, email, notifications", lines: ["None. We never asked for them"] },
  ].filter((r) => r.lines.length > 0);
}

/** What stays, said before the tap. */
export function stays(d: GuestMyData): string[] {
  const chosen = d.suggestions.some((s) => s.chosen);
  const bill = d.bills.length > 0;
  return [
    `The plan, and what other people wrote or added.${bill && !d.nameFromOrganiser ? " Your name and amount come out of the bill message in the plan chat." : ""}`,
    ...(chosen ? ["The place you suggested, because the group chose it. Your name comes off it."] : []),
    ...(d.nameFromOrganiser ? ["The name the organiser typed for you, on their list. Ask them to take it off."] : []),
    ...(bill && d.nameFromOrganiser ? ["Your part of the bill, and whether it is paid, under the name the organiser typed. The person who paid still needs it."] : []),
    ...(d.iDecide ? [`If the organiser reported something you typed, our safety desk keeps its copy for ${REPORT_KEEP_YEARS} years from the report.`] : []),
    "A report you sent about a photo, if you sent one. It is not linked to you.",
    "Copies in our backups, until those expire.",
  ];
}

/** Opened without this browser's place on the plan: never joined here, already deleted, or the link was reset. */
export function NotHere({ code }: { code: string }) {
  return (
    <Frame>
      <section className="pg-msg" role="status" data-testid="my-data-none">
        <h1 className="pg-h2">Nothing of yours to show here</h1>
        <p className="pg-lead">This browser is not on this plan. You may have deleted your data already, joined in another browser, or the organiser may have reset the link.</p>
        <p className="pg-sub">Only the browser you joined with can see or delete your data, so nobody else with the link can. If you can&apos;t use it, ask the organiser to remove you.</p>
        <a className="pg-btn pg-btn--tinted" href={`/p/${encodeURIComponent(code)}`}>Open the plan</a>
      </section>
    </Frame>
  );
}

type Answer = { kind: "deleted"; nameStays: boolean } | { kind: "none" } | { kind: "error"; message: string };

export async function sendDelete(code: string): Promise<Answer> {
  let res: Response;
  try {
    res = await fetch(`/guest-api/${encodeURIComponent(code)}/my-data`, {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ confirm: "DELETE" }),
      cache: "no-store",
      keepalive: true, // once sent it still arrives if the guest leaves
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    return { kind: "error", message: OFFLINE };
  }
  const v = (await res.json().catch(() => null)) as (Deleted & { error?: { code?: string; message?: string } }) | null;
  if (res.ok && v?.deleted === true) return { kind: "deleted", nameStays: v.nameStays };
  if (res.status === 401) return { kind: "none" };
  return { kind: "error", message: v?.error?.message || BROKE };
}

export function DeletedNote({ nameStays, billStays = false }: { nameStays: boolean; billStays?: boolean }) {
  return (
    <Frame>
      <section className="pg-done" role="status" data-testid="my-data-deleted">
        <span className="pg-tick"><CheckIcon size={30} /></span>
        <h1 className="pg-display" style={{ marginTop: 16 }}>Your data is deleted.</h1>
        <p className="pg-lead" style={{ marginTop: 8 }}>
          What you added to this plan is gone, and this browser is no longer on it. The plan goes on for the others.
          {nameStays ? ` The name the organiser typed is still on their list${billStays ? ", with its part of the bill" : ""}.` : ""}
        </p>
      </section>
      <div className="pg-dock"><a className="pg-btn pg-btn--tinted pg-btn--full" href="/">Done</a></div>
    </Frame>
  );
}

export function MyDataView({ data, sure, busy, error, onSure, onDelete }: {
  data: GuestMyData;
  sure: boolean;
  busy: boolean;
  error: string | null;
  onSure: (v: boolean) => void;
  onDelete: () => void;
}) {
  const ask = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (sure) ask.current?.focus(); }, [sure]);
  const owes = data.bills.some((b) => !b.cancelled && (b.state === "owed" || b.state === "marked_paid"));
  const live = ["gathering", "voting", "locked", "booking", "booked"].includes(data.plan.status);
  return (
    <Frame>
      <div className="pg-section pg-pad" data-testid="my-data">
        <h1 className="pg-h2">What Plansy keeps about you</h1>
        <p className="pg-sub">For {data.plan.title?.trim() || "this plan"}. Only this browser can see this page.</p>
        <dl className="pg-panel" style={{ margin: "14px 0 0" }}>
          {rows(data).map((r) => (
            <div key={r.label} className="pg-item" style={{ display: "block" }}>
              <dt className="pg-opt-meta">{r.label}</dt>
              {r.lines.map((l, i) => <dd key={i} style={{ margin: 0, overflowWrap: "anywhere" }}>{l}</dd>)}
            </div>
          ))}
        </dl>

        <h2 className="pg-h2" style={{ marginTop: 28 }}>Delete it</h2>
        <section className="pg-panel" style={{ marginTop: 14 }}>
          <h3 className="pg-label">What goes</h3>
          <p className="pg-sub">Everything in the list above{data.nameFromOrganiser ? `, but not the name the organiser typed${data.bills.length ? " or your part of the bill" : ""}` : ""}.{live && !data.nameFromOrganiser ? " You leave the plan, so the count and the votes change as if you had dropped out." : ""}</p>
          {owes ? <p className="pg-sub" data-testid="owes">Your part of the bill {data.nameFromOrganiser ? "stays, under the name the organiser typed" : "goes from Plansy too"}. If you still owe it, settle it with the person who paid.</p> : null}
          <h3 className="pg-label" style={{ marginTop: 14 }}>What stays</h3>
          <ul className="pg-list" style={{ listStyle: "disc", paddingLeft: 20 }}>
            {stays(data).map((s) => <li key={s} className="pg-sub">{s}</li>)}
          </ul>
        </section>
        <p className="pg-note" style={{ marginTop: 12 }}>This can&apos;t be undone. We tell nobody that you deleted your data{data.nameFromOrganiser ? "" : ", but the others may see you are no longer on the plan"}.</p>

        {sure ? (
          <div role="group" aria-labelledby="sure" data-testid="my-data-sure" style={{ marginTop: 20 }}>
            <h3 id="sure" ref={ask} tabIndex={-1} className="pg-label" style={{ outline: "none" }}>Delete your data for good?</h3>
            <button type="button" className="pg-btn pg-btn--full" style={{ marginTop: 10, background: "var(--pg-error)", color: "var(--pg-on-primary)" }} disabled={busy} onClick={onDelete}>
              {busy ? "Deleting…" : "Yes, delete my data"}
            </button>
            <button type="button" className="pg-btn pg-btn--full pg-btn--tinted" style={{ marginTop: 10 }} disabled={busy} onClick={() => onSure(false)}>Keep it</button>
          </div>
        ) : (
          <button type="button" className="pg-btn pg-btn--full pg-btn--tinted" style={{ marginTop: 20, color: "var(--pg-error)" }} onClick={() => onSure(true)}>Delete my data</button>
        )}
        {error ? <p className="pg-error" role="alert">{error}</p> : null}
      </div>
    </Frame>
  );
}

export function MyData({ code, data }: { code: string; data: GuestMyData }) {
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Exclude<Answer, { kind: "error" }> | null>(null);
  const sending = useRef(false); // one tap, one call

  const remove = async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    const r = await sendDelete(code);
    sending.current = false;
    setBusy(false);
    if (r.kind === "error") { setError(r.message); return; }
    removeLinkPlan(code); // this browser's own list of links it opened
    setDone(r);
    window.scrollTo(0, 0);
  };

  if (done) return done.kind === "deleted" ? <DeletedNote nameStays={done.nameStays} billStays={data.bills.length > 0} /> : <NotHere code={code} />;
  return <MyDataView data={data} sure={sure} busy={busy} error={error} onSure={(v) => { setSure(v); setError(null); }} onDelete={() => void remove()} />;
}
