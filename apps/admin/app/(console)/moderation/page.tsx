import Link from "next/link";
import { ActionForm } from "@/src/components/ActionForm.tsx";
import { CLOSED_WORDS_PAGE, closedWords, reportList } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { formatTime, show } from "@/src/lib/format.ts";
import { ACCOUNT_STATUS, AUTO_HOLD, POST_STATUS, REPORT_DECISION, REPORT_REASON, inWords } from "@/src/lib/words.ts";

type Row = Record<string, unknown>;

export const metadata = { title: "Moderation" };

/** Which actions fit a report on each kind of thing (the database refuses the rest). */
const ACTIONS: Record<string, { value: string; label: string }[]> = {
  takes: [
    { value: "dismiss", label: "Dismiss (keep it)" },
    { value: "hide", label: "Hide while checking" },
    { value: "remove", label: "Remove" },
    { value: "restore", label: "Restore" },
    { value: "warn", label: "Warn the author" },
  ],
  take_comments: [
    { value: "dismiss", label: "Dismiss (keep it)" },
    { value: "hide", label: "Hide while checking" },
    { value: "remove", label: "Remove" },
    { value: "restore", label: "Restore" },
  ],
  users: [
    { value: "dismiss", label: "Dismiss" },
    { value: "warn", label: "Warn" },
    { value: "suspend", label: "Suspend the account" },
    { value: "restore", label: "Restore the account" },
  ],
  places: [
    { value: "dismiss", label: "Dismiss" },
    { value: "hide", label: "Hide for the curator to fix" },
    { value: "restore", label: "Restore" },
  ],
  events: [
    { value: "dismiss", label: "Dismiss" },
    { value: "hide", label: "Hide for the curator to fix" },
    { value: "restore", label: "Restore" },
  ],
  // It left the plan when it was reported, so there is nothing to hide or put back, and the guest has no account to warn.
  plan_guest_words: [
    { value: "dismiss", label: "Close: nothing wrong with it" },
    { value: "warn", label: "Close: it broke the rules" },
    { value: "remove", label: "Close and take the words out: phone number or private details" },
  ],
  party_details: [
    { value: "dismiss", label: "Dismiss" },
    { value: "warn", label: "Warn the host" },
  ],
};

function Target({ t, row }: { t: string; row: Record<string, unknown> | undefined }) {
  if (!row) return <span className="muted">Gone (deleted or purged)</span>;
  if (t === "takes")
    return (
      <div>
        <div>
          <strong>{show(row.overall)}★</strong> “{show(row.body)}”
        </div>
        <div className="small muted">
          Take · {inWords(POST_STATUS, row.status)} {row.is_safety_report ? "· safety report" : ""} · {formatTime(row.created_at as string)}
        </div>
      </div>
    );
  if (t === "take_comments")
    return (
      <div>
        “{show(row.body)}” <span className="small muted">comment · {inWords(POST_STATUS, row.status)}</span>
      </div>
    );
  if (t === "users")
    return (
      <div>
        {show(row.first_name)} <span className="small muted">account · {show(row.kind)} · {inWords(ACCOUNT_STATUS, row.status)}</span>
      </div>
    );
  if (t === "plan_guest_words")
    return (
      <div>
        {row.text_removed_at ? (
          <div className="muted">Words taken out · {formatTime(row.text_removed_at as string)}</div>
        ) : (
          <div style={{ overflowWrap: "anywhere" }} dir="auto">{show(row.text)}</div>
        )}
        <div className="small muted">Typed by a guest on a plan · {formatTime(row.written_at as string)} · already off the plan</div>
      </div>
    );
  if (t === "places") return <Link href={`/places/${String(row.id)}`}>{show(row.name)}</Link>;
  if (t === "events") return <Link href={`/events/${String(row.id)}`}>{show(row.title)}</Link>;
  return (
    <div>
      Party · {show(row.type)} · {show(row.visibility)} {row.adults_only ? "· 18+" : ""}
    </div>
  );
}

/** Why the decision under appeal was made, as far as the records say. */
function appealReason(r: Row, reasons: Record<string, string>, unsure: string[]): string {
  const id = String(r.id);
  if (reasons[id]) return `Reason given: “${reasons[id]}”`;
  if (unsure.includes(id)) return "The reason is not certain: more than one decision on record fits this one.";
  // An automatic hold has no note of its own: the report itself says why.
  if (!r.moderation_action_id && Object.hasOwn(AUTO_HOLD, String(r.reason))) return inWords(AUTO_HOLD, r.reason);
  return "No reason is on record for it.";
}

/** The reason goes in the log for years, so a number must not move there. The database refuses the obvious cases. */
const REASON_HINT = "Do not write the number or the details in the reason: it is kept for years.";

export default async function Moderation({ searchParams }: { searchParams?: Promise<{ closed?: string }> }) {
  const staff = await requireStaff("moderation");
  const asked = (await searchParams)?.closed ?? "";
  const page = /^[1-9]\d{0,4}$/.test(asked) ? Number(asked) : 1;
  const [{ open, openTotal, appeals, targets, reasons, unsure = [] }, closed] = await Promise.all([reportList(staff), closedWords(staff, page)]);
  return (
    <>
      <h1>Moderation</h1>
      <p className="muted">
        Reports on Takes, comments, accounts, parties, listings and guests&apos; suggestions. A true negative Take is not removed because a venue dislikes it. Every decision needs a reason and is logged.
      </p>
      <h2>Reports ({openTotal})</h2>
      <p className="muted small">Harm, legal and safety reports are first, then the rest by when they are due.</p>
      {open.length === 0 ? (
        <p className="muted">No reports waiting.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Reported</th>
              <th>Reason</th>
              <th>Reported at</th>
              <th>Due</th>
              <th>Decide</th>
            </tr>
          </thead>
          <tbody>
            {open.map((r) => {
              const t = String(r.target_table);
              return (
                <tr key={String(r.id)} data-testid="report-row">
                  <td style={{ maxWidth: 420 }}>
                    <Target t={t} row={targets[`${t}:${String(r.target_id)}`]} />
                  </td>
                  <td>
                    {inWords(REPORT_REASON, r.reason)}
                    {r.target_field ? <div className="small muted">field: {show(r.target_field)}</div> : null}
                    {r.note ? <div className="small" style={{ maxWidth: 320, overflowWrap: "anywhere" }}>“{show(r.note)}”</div> : null}
                  </td>
                  <td className="small">{formatTime(r.created_at as string)}</td>
                  <td className="small">
                    {r.due_by ? formatTime(r.due_by as string) : "—"}
                    {r.first_look_by ? <div className="muted">first look {formatTime(r.first_look_by as string)}</div> : null}
                    {r.category === "safety" || r.category === "harm" || r.category === "legal" ? <strong>{show(r.category)}</strong> : null}
                  </td>
                  <td>
                    <ActionForm action="report.decide" fixed={{ reportId: r.id, seen: r.updated_at }} submit="Decide" inline>
                      <div className="field">
                        <select name="action" aria-label="Action" defaultValue="dismiss">
                          {(ACTIONS[t] ?? ACTIONS.party_details!).map((a) => (
                            <option key={a.value} value={a.value}>
                              {a.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="field">
                        <input name="reason" placeholder="Reason (required)" aria-label="Reason" required minLength={3} />
                      </div>
                      {t === "plan_guest_words" ? (
                        <div className="small muted">
                          {r.reason === "personal_data" ? "Closing this report takes the words out of our copy for good. " : ""}
                          {REASON_HINT}
                        </div>
                      ) : null}
                    </ActionForm>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {openTotal > open.length ? (
        <p className="small muted" data-testid="reports-limit">
          showing the first {open.length} of {openTotal}
        </p>
      ) : null}
      <h2>Appeals ({appeals.length})</h2>
      <p className="muted small">The person who made the decision does not judge its appeal.</p>
      {appeals.length === 0 ? (
        <p className="muted">No appeals.</p>
      ) : (
        <table>
          <tbody>
            {appeals.map((r) => {
              const t = String(r.target_table);
              return (
                <tr key={String(r.id)}>
                  <td>
                    <Target t={t} row={targets[`${t}:${String(r.target_id)}`]} />
                  </td>
                  <td>
                    Decision: {inWords(REPORT_DECISION, r.decision)}
                    <div className="small" style={{ maxWidth: 320, overflowWrap: "anywhere" }}>
                      {appealReason(r, reasons, unsure)}
                    </div>
                  </td>
                  <td>
                    <ActionForm action="report.appeal" fixed={{ reportId: r.id }} submit="Judge" inline>
                      <div className="field">
                        <select name="outcome" aria-label="Outcome" defaultValue="upheld">
                          <option value="upheld">Uphold the decision</option>
                          <option value="overturned">Overturn (put it back)</option>
                        </select>
                      </div>
                      <div className="field">
                        <input name="reason" placeholder="Reason (required)" aria-label="Reason" required minLength={3} />
                      </div>
                    </ActionForm>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <h2>Closed reports that still hold a guest&apos;s words ({closed.total})</h2>
      <p className="muted small">
        If the words hold a phone number or private details, or the person they are about asks, take them out. The rest of the report stays. {REASON_HINT}
      </p>
      {closed.rows.length === 0 ? (
        <p className="muted">None{page > 1 ? " on this page" : ""}.</p>
      ) : (
        <table>
          <tbody>
            {closed.rows.map((c) => {
              const report = c.reports as Row;
              return (
                <tr key={String(c.report_id)} data-testid="closed-words-row">
                  <td style={{ maxWidth: 420 }}>
                    <Target t="plan_guest_words" row={c} />
                  </td>
                  <td>
                    {inWords(REPORT_REASON, report.reason)}
                    <div className="small muted">
                      Decision: {inWords(REPORT_DECISION, report.decision)} · {formatTime(report.decided_at as string)}
                    </div>
                  </td>
                  <td>
                    <ActionForm
                      action="report.removeWords"
                      fixed={{ reportId: c.report_id }}
                      submit="Take the words out"
                      variant="danger"
                      confirm="Take the words out of this report for good? This cannot be undone."
                      inline
                    >
                      <div className="field">
                        <input name="reason" placeholder="Reason (required)" aria-label="Reason" required minLength={3} />
                      </div>
                    </ActionForm>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {page > 1 || closed.total > CLOSED_WORDS_PAGE ? (
        <p className="small" data-testid="closed-words-pages">
          {page > 1 ? <Link href={`/moderation?closed=${page - 1}`}>Newer</Link> : null} Page {page}{" "}
          {closed.total > page * CLOSED_WORDS_PAGE ? <Link href={`/moderation?closed=${page + 1}`}>Older</Link> : null}
        </p>
      ) : null}
    </>
  );
}
