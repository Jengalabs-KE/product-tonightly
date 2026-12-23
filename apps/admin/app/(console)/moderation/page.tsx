import Link from "next/link";
import { ActionForm } from "@/src/components/ActionForm.tsx";
import { reportList } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { formatTime, show } from "@/src/lib/format.ts";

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
          Take · {show(row.status)} {row.is_safety_report ? "· safety report" : ""} · {formatTime(row.created_at as string)}
        </div>
      </div>
    );
  if (t === "take_comments")
    return (
      <div>
        “{show(row.body)}” <span className="small muted">comment · {show(row.status)}</span>
      </div>
    );
  if (t === "users")
    return (
      <div>
        {show(row.first_name)} <span className="small muted">account · {show(row.kind)} · {show(row.status)}</span>
      </div>
    );
  if (t === "plan_guest_words")
    return (
      <div>
        <div style={{ overflowWrap: "anywhere" }} dir="auto">{show(row.text)}</div>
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

export default async function Moderation() {
  const staff = await requireStaff("moderation");
  const { open, openTotal, appeals, targets } = await reportList(staff);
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
                    {show(r.reason)}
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
                  <td>Decision: {show(r.decision)}</td>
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
    </>
  );
}
