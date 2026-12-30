import Link from "next/link";
import { formatDay } from "../lib/format.ts";
import type { Staff } from "../server/session.ts";
import { CollectionForm } from "./CollectionForm.tsx";
import { eventMemberIds, eventsByIds, searchEvents, type CollectionRow } from "./data.ts";
import type { CollectionDef } from "./defs.ts";
import { eventProblems, eventReadiness, manualRules, type EventFacts } from "./rules.ts";
import { plainRule } from "./plain.ts";

/** The screen of a collection that holds events: the same steps as for venues, with events to pick. */
const when = (e: EventFacts) => formatDay(e.starts_at);

export async function EventsCollection({ staff, row, def, q, offline }: { staff: Staff; row: CollectionRow; def: CollectionDef; q: string; offline: boolean }) {
  const now = new Date();
  const ids = eventMemberIds(row.items);
  const members = await eventsByIds(staff, ids);
  const missing = ids.length - members.length;
  const r = eventReadiness(def, members, row.city_id, now);
  const manual = manualRules(def);
  const full = ids.length >= def.max_items;
  // One more removal would leave a live collection below its minimum, so the database takes it down.
  const offlineWarning = row.published && ids.length <= def.min_items ? `Removing an event takes this collection offline: it needs ${def.min_items} events.` : null;
  const candidates = full ? [] : await searchEvents(staff, { cityId: row.city_id, q, exclude: ids });

  return (
    <>
      <div className="spread">
        <h1 data-testid="collection-title">{row.title}</h1>
        <Link className="button" href="/collections">
          ← Collections
        </Link>
      </div>
      <p className="muted">{def.promise}</p>
      <div className="row" style={{ margin: "8px 0 16px" }}>
        <span className={`badge ${row.published ? "ok" : "warn"}`} data-testid="state">
          {row.published ? `Live since ${formatDay(row.published_at)}` : "Not published"}
        </span>
        <span className="muted" data-testid="count">
          {ids.length} of {def.min_items}–{def.max_items} events
        </span>
        {def.publish_by ? <span className="muted">Live by {formatDay(def.publish_by)}</span> : null}
      </div>

      {offline && !row.published && ids.length < def.min_items ? (
        <div className="msg bad" role="alert" data-testid="went-offline">
          This collection is now offline: it needs {def.min_items} events. Add events, then publish it again.
        </div>
      ) : null}

      <div className="panel" aria-label="Publish" data-testid="publish-panel">
        {row.published ? (
          <>
            <strong>This collection is live in the app.</strong>
            <p className="muted small">Taking it down hides it from the feed at once. Say why; the reason goes in the activity log.</p>
            <CollectionForm action="collection.unpublish" fixed={{ collectionId: row.id }} submit="Unpublish" variant="danger" inline testId="unpublish">
              <div className="field">
                <label htmlFor="unpublish-reason">Reason</label>
                <input id="unpublish-reason" name="reason" required minLength={3} maxLength={500} placeholder="Why it comes down" />
              </div>
            </CollectionForm>
          </>
        ) : (
          <>
            <strong>{r.canPublish ? "Ready to publish." : "Not ready to publish."}</strong>
            {r.blockers.length > 0 ? (
              <ul data-testid="blockers" className="small">
                {r.blockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            ) : (
              <p className="muted small">Every event is live and still to come. Publishing writes today&apos;s date.</p>
            )}
            <CollectionForm action="collection.publish" fixed={{ collectionId: row.id }} submit="Publish" disabled={!r.canPublish} testId="publish" />
          </>
        )}
        {missing > 0 ? <div className="msg bad">{missing} event(s) in the list could not be read; they may have been removed from the hub.</div> : null}
        {row.published && r.failing.length > 0 ? (
          <div className="msg bad" role="alert" data-testid="failing">
            The app no longer shows these; take them out: {r.failing.map((f) => `${f.name} (${f.problems.join(", ")})`).join("; ")}
          </div>
        ) : null}
      </div>

      <h2>Rules</h2>
      <div className="panel" data-testid="rules">
        <p className="small">
          <strong>Must (every event):</strong>
        </p>
        <ul className="small">
          {def.must.map((m) => (
            <li key={m}>{plainRule(m)}</li>
          ))}
        </ul>
        <p className="small">
          <strong>Never:</strong>
        </p>
        <ul className="small">
          {def.never.map((n) => (
            <li key={n.text}>
              {plainRule(n.text)} <span className="badge">you confirm it</span>
            </li>
          ))}
        </ul>
      </div>

      <h2>Events ({ids.length})</h2>
      {offlineWarning ? (
        <div className="msg bad" data-testid="offline-warning">
          {offlineWarning}
        </div>
      ) : null}
      <table data-testid="members">
        <thead>
          <tr>
            <th>#</th>
            <th>Event</th>
            <th>Day</th>
            <th>Now</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {members.length === 0 ? (
            <tr>
              <td colSpan={5} className="muted">
                No events yet. Add them below.
              </td>
            </tr>
          ) : (
            members.map((m, i) => {
              const problems = eventProblems(m, row.city_id, now);
              return (
                <tr key={m.id} data-testid="member" data-event={m.id}>
                  <td className="num">{i + 1}</td>
                  <td>
                    {m.title} <span className="muted small">{m.venue_text ?? ""}</span>
                  </td>
                  <td>{when(m)}</td>
                  <td>{problems.length === 0 ? <span className="badge ok">ok</span> : <span className="badge bad">{problems[0]}</span>}</td>
                  <td>
                    <CollectionForm
                      action="collection.removeEvent"
                      fixed={{ collectionId: row.id, eventId: m.id }}
                      submit="Remove"
                      variant="danger"
                      inline
                      confirm={offlineWarning ? `${offlineWarning} Remove it anyway?` : undefined}
                      offlineTo={`/collections/${row.id}?offline=1`}
                    >
                      <div className="field">
                        <input name="reason" required minLength={3} maxLength={500} placeholder="Why it leaves" aria-label={`Reason to remove ${m.title}`} />
                      </div>
                    </CollectionForm>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>

      <h2>Add an event</h2>
      {full ? (
        <p className="muted">The collection is full ({def.max_items} events). Remove one to add another.</p>
      ) : (
        <>
          <form className="inline-form" style={{ margin: "8px 0" }}>
            <div className="field">
              <label htmlFor="q">Search by title</label>
              <input id="q" name="q" defaultValue={q} placeholder="Leave empty for the soonest" />
            </div>
            <button type="submit">Search</button>
          </form>
          <table data-testid="candidates">
            <thead>
              <tr>
                <th>Event</th>
                <th>Day</th>
                <th>Can it join?</th>
              </tr>
            </thead>
            <tbody>
              {candidates.length === 0 ? (
                <tr>
                  <td colSpan={3} className="muted">
                    No upcoming events found{q ? ` for “${q}”` : ""}.
                  </td>
                </tr>
              ) : (
                candidates.map((e) => {
                  const problems = eventProblems(e, row.city_id, now);
                  return (
                    <tr key={e.id} data-testid="candidate" data-event={e.id} data-eligible={problems.length === 0 ? "1" : "0"}>
                      <td>
                        {e.title} <span className="muted small">{e.venue_text ?? ""}</span>
                      </td>
                      <td>{when(e)}</td>
                      <td>
                        {problems.length > 0 ? (
                          <span className="small" data-testid="refusal">
                            Not yet: {problems.join("; ")}.
                          </span>
                        ) : (
                          <details>
                            <summary>Add to this collection…</summary>
                            <CollectionForm action="collection.addEvent" fixed={{ collectionId: row.id, eventId: e.id }} submit="Add" testId="add">
                              <p className="small muted">Tick each rule you checked yourself.</p>
                              {manual.map((m) => (
                                <label key={m.key} className="small" style={{ display: "block", margin: "4px 0" }}>
                                  <input type="checkbox" name="confirmed" value={m.key} /> {m.kind === "must" ? "Must: " : "Never: "}
                                  {plainRule(m.text)}
                                </label>
                              ))}
                            </CollectionForm>
                          </details>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}
