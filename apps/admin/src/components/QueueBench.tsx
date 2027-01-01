"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { EDITABLE, REASON_LABELS, REJECT_REASONS, ALWAYS_HUMAN, PRICE_FIELDS, TIME_FIELDS, changedEdits, editText, highlightEvidence, isTakedownNote, isUrgent, orderedFields, type Evidence } from "../lib/queue.ts";
import { formatTime, money, relative, show } from "../lib/format.ts";
import { runAdminAction } from "../server/actions.ts";
import { LOADING_EVENT } from "./Loading.tsx";
import { BOOKING_METHOD, CATEGORY, EVENT_STATUS, FIELD_NAME, PLACE_STATUS, QUEUE_DECISION, QUEUE_KIND, SCORE_PART, SOURCE_TYPE, VENUE_CHANGE, inWords } from "@/src/lib/words.ts";

export interface BenchItem {
  id: string;
  kind: string | null;
  state: string;
  decision: string | null;
  decided_at: string | null;
  fields: Record<string, unknown>;
  evidence: Evidence;
  reason_codes: string[];
  urgent: boolean;
  due_by: string;
  starts_at: string | null;
  confidence: number | null;
  confidence_parts: Record<string, unknown> | null;
  match_id: string | null;
  match_score: number | null;
  match: Record<string, unknown> | null;
  assigned_to: string | null;
  /** The person who has it, when that is not you. */
  taker?: string | null;
  taken_at?: string | null;
  fetched_at: string | null;
  source: { name: string | null; type: string | null; url: string | null; risk_tier: number | null; reliability: number | null; human_only: boolean | null; stopped: boolean | null };
  stats: Record<string, unknown> | null;
}

type Mode = "view" | "edit" | "reject" | "merge" | "hold";

const RISK: Record<number, string> = { 1: "low", 2: "medium", 3: "high", 4: "highest" };

/** One box of the editor. Money and times say which unit they are typed in; a fact kept as a code is chosen from a list. */
export function FieldEditor(props: { field: string; value?: unknown; currency?: unknown; add?: boolean; words?: Readonly<Record<string, string>>; onText: (text: string) => void }) {
  const { field } = props;
  const currency = typeof props.currency === "string" && props.currency ? props.currency : "KES";
  const hint = PRICE_FIELDS.includes(field) ? (currency === "KES" ? "In shillings (KSh)" : `In ${currency}`) : TIME_FIELDS.includes(field) ? "Nairobi time" : null;
  const label = `${props.add ? "Add" : "Edit"} ${inWords(FIELD_NAME, field)}`;
  if (props.words) {
    const now = props.add ? "" : editText(field, props.value);
    return (
      <select aria-label={label} name={`edit-${field}`} defaultValue={now} onChange={(e) => props.onText(e.target.value)}>
        {now === "" ? <option value="">—</option> : null}
        {now !== "" && !Object.hasOwn(props.words, now) ? <option value={now}>{inWords(props.words, now)}</option> : null}
        {Object.entries(props.words).map(([code, words]) => (
          <option key={code} value={code}>
            {words}
          </option>
        ))}
      </select>
    );
  }
  return (
    <>
      <input
        aria-label={label}
        aria-describedby={hint ? `hint-${field}` : undefined}
        name={`edit-${field}`}
        defaultValue={props.add ? undefined : editText(field, props.value)}
        placeholder={hint && TIME_FIELDS.includes(field) ? "2027-03-05T19:00" : undefined}
        onChange={(e) => props.onText(e.target.value)}
      />
      {hint ? <div className="small muted" id={`hint-${field}`}>{hint}</div> : null}
    </>
  );
}

export function QueueBench(props: { item: BenchItem; nextId: string | null; prevId: string | null; position: number; total: number; myId: string }) {
  const { item } = props;
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("view");
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const [mergeInto, setMergeInto] = useState(item.match_id ?? "");
  const [active, setActive] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const reasonRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const decided = item.state === "decided";

  const fields = useMemo(() => orderedFields(item.kind, item.fields), [item.kind, item.fields]);
  const editable = EDITABLE[item.kind ?? ""] ?? [];
  const segments = useMemo(() => (item.evidence.text ? highlightEvidence(item.evidence.text, item.evidence.fields) : []), [item.evidence]);
  const title = item.kind === "venue_change"
    ? `${item.fields.type ? inWords(VENUE_CHANGE, item.fields.type) : "Venue change"}: ${String(item.match?.name ?? "a place we list")}`
    : String(item.fields.title ?? item.fields.name ?? "Untitled");
  /** The facts whose values are codes, by the kind of item. */
  const CODES: Record<string, Readonly<Record<string, string>>> = {
    status: item.kind === "event" ? EVENT_STATUS : PLACE_STATUS,
    booking_method: BOOKING_METHOD,
    type: VENUE_CHANGE,
    category: CATEGORY,
    subcategory: {},
  };
  /** The words the editor offers as a list. An event may not be "Everyday". */
  const choices = (k: string) => {
    const words = CODES[k];
    if (!words || Object.keys(words).length === 0) return undefined;
    return k === "category" && item.kind === "event" ? Object.fromEntries(Object.entries(words).filter(([code]) => code !== "other")) : words;
  };
  const showValue = (k: string, v: unknown, currency: unknown = item.fields.currency) =>
    TIME_FIELDS.includes(k) ? formatTime(typeof v === "string" ? v : null)
    : PRICE_FIELDS.includes(k) ? money(v as number | string | null, String(currency ?? "KES"))
    : typeof v === "string" && v && CODES[k] ? inWords(CODES[k], v)
    : show(v);
  const setEdit = (k: string) => (text: string) => setEdits((x) => ({ ...x, [k]: text }));
  const alwaysHuman = item.reason_codes.filter((r) => ALWAYS_HUMAN.has(r));

  const go = useCallback(
    (id: string | null) => {
      window.dispatchEvent(new Event(LOADING_EVENT));
      router.push(id ? `/queue/${id}` : "/queue");
    },
    [router],
  );

  const decide = useCallback(
    (decision: "publish" | "edit_publish" | "merge" | "reject" | "hold") => {
      setMsg(null);
      const input: Record<string, unknown> = { itemId: item.id, decision };
      try {
        if (decision === "edit_publish") {
          const changes = changedEdits(item.fields, edits);
          if (Object.keys(changes).length === 0) {
            setMsg({ ok: false, text: "Change at least one field, or approve as it is." });
            return;
          }
          input.edits = changes;
        }
      } catch (e) {
        setMsg({ ok: false, text: (e as Error).message });
        return;
      }
      if (decision === "merge") input.mergeInto = mergeInto.trim();
      // A reason goes only with a reject or a hold (a cancelled reject never rides along with Approve).
      if ((decision === "reject" || decision === "hold") && reason.trim()) input.reason = reason.trim();
      start(async () => {
        const r = await runAdminAction("queue.decide", input);
        if (r.ok) go(props.nextId);
        else setMsg({ ok: false, text: r.error.message });
      });
    },
    [edits, go, item.fields, item.id, mergeInto, props.nextId, reason],
  );

  const take = useCallback(() => {
    start(async () => {
      const r = await runAdminAction("queue.take", { itemId: item.id });
      setMsg(r.ok ? { ok: true, text: "Taken: it is yours." } : { ok: false, text: r.error.message });
      if (r.ok) router.refresh();
    });
  }, [item.id, router]);

  const startEdit = useCallback(() => {
    setMode("edit");
    setTimeout(() => rootRef.current?.querySelector<HTMLElement>("table.fields input, table.fields select")?.focus(), 0);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT");
      if (e.key === "Escape") {
        setMode("view");
        setEdits({});
        setReason("");
        (document.activeElement as HTMLElement | null)?.blur();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        if (pending || decided) return;
        if (mode === "edit") decide("edit_publish");
        else if (mode === "reject") decide("reject");
        else if (mode === "merge") decide("merge");
        else if (mode === "hold") decide("hold");
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || pending) return;
      // In reject mode a digit picks a preset reason, while the reason box is still empty.
      if (mode === "reject" && /^[1-8]$/.test(e.key) && reason.trim() === "") {
        const preset = REJECT_REASONS[Number(e.key) - 1];
        if (preset) {
          e.preventDefault();
          setReason(preset);
        }
        return;
      }
      if (typing) return;
      // Every other key works only from the plain view, so a stray key never drops typed edits.
      if (mode !== "view") return;
      if (e.key === "j") go(props.nextId);
      else if (e.key === "k" && props.prevId) go(props.prevId);
      if (decided) return;
      if (e.key === "a") decide("publish");
      else if (e.key === "e") {
        e.preventDefault(); // or the letter would land in the box
        startEdit();
      }
      else if (e.key === "m") setMode("merge");
      else if (e.key === "h") {
        setMode("hold");
        setTimeout(() => reasonRef.current?.focus(), 0);
      } else if (e.key === "t") take();
      else if (e.key === "r") {
        setMode("reject");
        setTimeout(() => reasonRef.current?.focus(), 0);
      }
    }
    window.addEventListener("keydown", onKey);
    // Marks the keys as live (the page is interactive); tests and staff scripts wait for it.
    rootRef.current?.setAttribute("data-ready", "1");
    return () => window.removeEventListener("keydown", onKey);
  }, [decide, decided, go, mode, pending, props.nextId, props.prevId, reason, startEdit, take]);

  const warnings = item.evidence.notes.filter(isTakedownNote);
  const otherNotes = item.evidence.notes.filter((n) => !isTakedownNote(n));

  const askText = `Hello, this is Plansy. We found "${title}"${item.starts_at ? ` on ${formatTime(item.starts_at)}` : ""}. Before we list it, could you confirm the date, time, venue and price? Thank you.`;

  return (
    <div data-testid="queue-bench" data-item={item.id} ref={rootRef}>
      <div className="spread">
        <div>
          <h1>{title}</h1>
          <div className="row small">
            <span className="badge">{inWords(QUEUE_KIND, item.kind)}</span>
            {item.taker && !decided ? (
              <span className="badge warn" data-testid="taken">
                Taken by {item.taker}
                {item.taken_at ? `, ${formatTime(item.taken_at)}` : ""}
              </span>
            ) : null}
            {isUrgent(item) ? (
              <span className="badge bad" data-testid="urgent">Starts {relative(item.starts_at)}</span>
            ) : null}
            {item.reason_codes.map((r) => (
              <span key={r} className={`badge ${ALWAYS_HUMAN.has(r) ? "warn" : ""}`} data-reason={r}>
                {REASON_LABELS[r] ?? r}
              </span>
            ))}
            <span className="muted">Confidence {item.confidence?.toFixed(2) ?? "—"}</span>
            <span className="muted">Due {relative(item.due_by)}</span>
          </div>
        </div>
        <div className="row small muted">
          <span>
            {props.position > 0 ? `${props.position} of ${props.total}` : `${props.total} open`}
          </span>
          {props.prevId ? <Link href={`/queue/${props.prevId}`}>← Previous <kbd>k</kbd></Link> : null}
          <Link href={props.nextId ? `/queue/${props.nextId}` : "/queue"}>Next <kbd>j</kbd> →</Link>
        </div>
      </div>

      {warnings.length > 0 ? (
        <div className="msg bad" role="note" aria-label="Warning" data-testid="notes">
          <strong>Before you decide:</strong>
          <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
            {warnings.map((n, i) => <li key={i}>{n}</li>)}
          </ul>
        </div>
      ) : null}
      {otherNotes.length > 0 ? (
        <p className="small muted" data-testid="other-notes">Why a person is asked: {otherNotes.join("; ")}</p>
      ) : null}
      {alwaysHuman.length > 0 ? (
        <p className="msg bad small" data-testid="always-human">
          Always checked by a person: {alwaysHuman.map((r) => REASON_LABELS[r] ?? r).join(", ")}. Never published automatically.
        </p>
      ) : null}
      {item.source.stopped ? <p className="msg bad small">This source is paused or opted out. Publishing will be refused.</p> : null}

      <div className="bench">
        <section className="panel" aria-label="Source">
          <h3>Source</h3>
          <p>
            <strong>{item.source.name ?? "Unknown source"}</strong>{" "}
            {item.source.type ? <><span className="badge">{inWords(SOURCE_TYPE, item.source.type)}</span>{" "}</> : null}
            <span className="badge">risk: {RISK[Number(item.source.risk_tier)] ?? "—"}</span>{" "}
            <span className="badge">reliability {item.source.reliability?.toFixed(2) ?? "—"}</span>{" "}
            {item.source.human_only ? <span className="badge warn">a person checks everything from it</span> : null}
          </p>
          <p className="small muted">
            Read {formatTime(item.fetched_at)}
            {item.evidence.url ? (
              <>
                {" · "}
                <a href={item.evidence.url} target="_blank" rel="noreferrer noopener">
                  Open the original
                </a>
              </>
            ) : null}
            {item.evidence.poster_url ? (
              <>
                {" · "}
                <a href={item.evidence.poster_url} target="_blank" rel="noreferrer noopener">
                  Poster (link only)
                </a>
              </>
            ) : null}
          </p>
          {item.kind === "event" && !decided ? (
            <p className="small muted" data-testid="checked-note">
              If you approve this, the event says it was last checked when this find was read, not now. If you merge it, the event you pick keeps its own facts and its own time.
            </p>
          ) : null}
          {segments.length ? (
            <div className="source-text" data-testid="source-text">
              {segments.map((s, i) =>
                s.field ? (
                  <mark key={i} data-field={s.field} className={active === s.field ? "active" : undefined} title={inWords(FIELD_NAME, s.field)}>
                    {s.text}
                  </mark>
                ) : (
                  <span key={i}>{s.text}</span>
                ),
              )}
            </div>
          ) : (
            <p className="muted">The source sent no text to show. Open the original.</p>
          )}
          {item.stats ? (
            <p className="small muted" style={{ marginTop: 8 }}>
              This source, last 30 days: {String(item.stats.decided_30d ?? 0)} checked, {String(item.stats.corrected_30d ?? 0)} needed an edit or a reject.
              Spot checks this week: {String(item.stats.spot_wrong_7d ?? 0)} wrong of {String(item.stats.spot_samples_7d ?? 0)}.
            </p>
          ) : null}
        </section>

        <section className="panel" aria-label="Fields">
          <h3>What we read</h3>
          <table className="fields" data-testid="fields">
            <tbody>
              {fields.map((k) => {
                const hasEvidence = k in item.evidence.fields;
                const edited = mode === "edit" && edits[k] !== undefined && edits[k] !== editText(k, item.fields[k]);
                const matchVal = item.match && k !== "lat" && k !== "lng" ? item.match[k] : undefined;
                return (
                  <tr key={k} className={`${hasEvidence ? "has-evidence" : ""} ${edited ? "edited" : ""}`} onMouseEnter={() => setActive(k)} onMouseLeave={() => setActive(null)} data-field={k}>
                    <td>{inWords(FIELD_NAME, k)}</td>
                    <td>
                      {mode === "edit" && editable.includes(k) ? (
                        <FieldEditor field={k} value={item.fields[k]} currency={item.fields.currency} words={choices(k)} onText={setEdit(k)} />
                      ) : (
                        <span>{showValue(k, item.fields[k])}</span>
                      )}
                      {hasEvidence ? <div className="small muted">“{item.evidence.fields[k]}”</div> : null}
                      {item.match && matchVal !== undefined && showValue(k, matchVal, item.match.currency) !== showValue(k, item.fields[k]) ? (
                        <div className="small diff">We have: {showValue(k, matchVal, item.match.currency)}</div>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
              {mode === "edit"
                ? editable
                    .filter((k) => !fields.includes(k))
                    .map((k) => (
                      <tr key={k} className="edited">
                        <td>{inWords(FIELD_NAME, k)} (add)</td>
                        <td>
                          <FieldEditor field={k} currency={item.fields.currency} add words={choices(k)} onText={setEdit(k)} />
                        </td>
                      </tr>
                    ))
                : null}
            </tbody>
          </table>
          {item.kind === "venue_change" && item.match ? (
            <p className="small" style={{ marginTop: 8 }}>
              The place: <Link href={`/places/${String(item.match.id)}`}>{show(item.match.name)}</Link> (now {inWords(PLACE_STATUS, item.match.status)})
            </p>
          ) : null}
          {item.match && item.match_id ? (
            <p className="small" style={{ marginTop: 8 }}>
              Possible duplicate ({item.match_score?.toFixed(2) ?? "?"}):{" "}
              <Link href={`/${item.kind === "event" ? "events" : "places"}/${item.match_id}`}>
                {show(item.match.title ?? item.match.name)}
              </Link>
            </p>
          ) : null}
          {item.evidence.keep_id && item.evidence.hide_id ? (
            <p className="small" style={{ marginTop: 8 }}>
              The two places:{" "}
              <Link href={`/places/${item.evidence.keep_id}`}>the one to keep</Link> and{" "}
              <Link href={`/places/${item.evidence.hide_id}`}>the other</Link>.{" "}
              {item.evidence.next_step ?? "Merge joins them (the one you pick stays); reject keeps both."}
              {" "}Put either ID in the Merge box to choose which stays.
            </p>
          ) : null}
          {item.confidence_parts && Object.keys(item.confidence_parts).length ? (
            <p className="small muted">What the confidence is made of: {Object.entries(item.confidence_parts).map(([k, v]) => `${inWords(SCORE_PART, k)} ${show(v)}`).join(" · ")}</p>
          ) : null}
        </section>
      </div>

      {decided ? (
        <div className="actions">
          <span className="badge accent">Decided: {inWords(QUEUE_DECISION, item.decision)}</span>
          <span className="muted small">{formatTime(item.decided_at)}</span>
          <Link href={props.nextId ? `/queue/${props.nextId}` : "/queue"}>Next open item →</Link>
        </div>
      ) : (
        <div className="actions" data-testid="actions">
          {mode === "view" ? (
            <>
              <button className="primary" onClick={() => decide("publish")} disabled={pending} data-testid="approve">
                Approve <kbd>a</kbd>
              </button>
              <button onClick={startEdit} disabled={pending}>
                Edit <kbd>e</kbd>
              </button>
              <button onClick={() => setMode("merge")} disabled={pending}>
                Merge <kbd>m</kbd>
              </button>
              <button className="danger" onClick={() => { setMode("reject"); setTimeout(() => reasonRef.current?.focus(), 0); }} disabled={pending} data-testid="reject">
                Reject <kbd>r</kbd>
              </button>
              <button onClick={() => setMode("hold")} disabled={pending}>
                Hold <kbd>h</kbd>
              </button>
              {item.assigned_to !== props.myId ? (
                <button onClick={take} disabled={pending}>
                  Take <kbd>t</kbd>
                </button>
              ) : (
                <span className="badge ok">Yours</span>
              )}
              <button
                onClick={() => {
                  void navigator.clipboard?.writeText(askText);
                  setMsg({ ok: true, text: item.evidence.organiser_contact ? `Message copied. Send it to ${item.evidence.organiser_contact}, then hold the item.` : "Message copied. Find the organiser's public contact on the original page, then hold the item." });
                }}
              >
                Ask the organiser
              </button>
            </>
          ) : null}
          {mode === "edit" ? (
            <>
              <button className="primary" onClick={() => decide("edit_publish")} disabled={pending} data-testid="save-publish">
                Save and publish <kbd>Ctrl</kbd>+<kbd>Enter</kbd>
              </button>
              <button onClick={() => { setMode("view"); setEdits({}); }}>Cancel <kbd>Esc</kbd></button>
            </>
          ) : null}
          {mode === "merge" ? (
            <>
              <input aria-label="Merge into (ID)" placeholder="ID of the place or event we already have" value={mergeInto} onChange={(e) => setMergeInto(e.target.value)} style={{ maxWidth: 340 }} />
              <button className="primary" onClick={() => decide("merge")} disabled={pending || !mergeInto.trim()}>
                Merge <kbd>Ctrl</kbd>+<kbd>Enter</kbd>
              </button>
              <button onClick={() => { setMode("view"); setReason(""); }}>Cancel</button>
            </>
          ) : null}
          {mode === "reject" || mode === "hold" ? (
            <div style={{ width: "100%" }}>
              {mode === "reject" ? (
                <div className="reason-chips">
                  {REJECT_REASONS.map((r, i) => (
                    <button key={r} type="button" onClick={() => setReason(r)} className={reason === r ? "primary" : undefined}>
                      <kbd>{i + 1}</kbd> {r}
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="row">
                <input
                  ref={reasonRef}
                  aria-label="Reason"
                  placeholder={mode === "reject" ? "Reason (required)" : "Why hold it? (for example: asked the organiser)"}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  style={{ maxWidth: 520 }}
                  data-testid="reason"
                />
                <button className={mode === "reject" ? "danger" : "primary"} onClick={() => decide(mode)} disabled={pending || (mode === "reject" && reason.trim().length < 3)} data-testid="confirm-decision">
                  {mode === "reject" ? "Reject" : "Hold"} <kbd>Ctrl</kbd>+<kbd>Enter</kbd>
                </button>
                <button onClick={() => { setMode("view"); setReason(""); }}>Cancel</button>
              </div>
            </div>
          ) : null}
          {msg ? (
            <div className={`msg ${msg.ok ? "ok" : "bad"}`} role={msg.ok ? "status" : "alert"} style={{ width: "100%" }}>
              {msg.text}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
