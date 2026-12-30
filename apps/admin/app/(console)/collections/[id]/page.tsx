import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/src/server/session.ts";
import { formatDay } from "@/src/lib/format.ts";
import { CollectionForm } from "@/src/collections/CollectionForm.tsx";
import { canUseCollections } from "@/src/collections/contract.ts";
import { collectionById, loadedDefs, memberIds, searchVenues, venuesByIds } from "@/src/collections/data.ts";
import { EventsCollection } from "@/src/collections/EventsCollection.tsx";
import { manualRules, readiness, venueProblems, type VenueFacts } from "@/src/collections/rules.ts";
import { plainRule } from "@/src/collections/plain.ts";

export const metadata = { title: "Collection" };

const DAY_MS = 86_400_000;

function checkedLabel(v: VenueFacts, now: Date): string {
  if (!v.last_verified) return "never checked";
  const days = Math.floor((now.getTime() - new Date(v.last_verified).getTime()) / DAY_MS);
  return `${formatDay(v.last_verified)} (${days === 0 ? "today" : `${days} day${days === 1 ? "" : "s"} ago`})`;
}

export default async function CollectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const staff = await requireStaff();
  if (!canUseCollections(staff.roles)) notFound();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 60);

  const [row, { defs }] = await Promise.all([collectionById(staff, id), loadedDefs(staff)]);
  if (!row || !row.slug) notFound();
  const def = defs.find((d) => d.slug === row.slug);
  const now = new Date();

  if (!def) {
    return (
      <>
        <h1>{row.title}</h1>
        <div className="msg bad" role="alert">
          The rules for this collection are not loaded, so nothing can be added or published. The founder loads them from collections.toml on the Collections page.
        </div>
        <p>
          <Link href="/collections">← Collections</Link>
        </p>
      </>
    );
  }

  // Called, not mounted: the page and its reads render as one server component.
  if (def.kind === "events") return EventsCollection({ staff, row, def, q, offline: sp.offline === "1" });

  const ids = memberIds(row.items);
  const members = await venuesByIds(staff, ids);
  const missing = ids.length - members.length;
  const r = readiness(def, members, row.city_id, now);
  const manual = manualRules(def);
  const full = ids.length >= def.max_items;
  // One more removal would leave a live collection below its minimum, so the database takes it down.
  const offlineWarning = row.published && ids.length <= def.min_items ? `Removing a venue takes this collection offline: it needs ${def.min_items} venues.` : null;
  const candidates = full ? [] : await searchVenues(staff, { cityId: row.city_id, q, exclude: ids });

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
        {row.published ? (
          <span className="badge ok" data-testid="state">
            Live since {formatDay(row.published_at)}
          </span>
        ) : (
          <span className="badge warn" data-testid="state">
            Not published
          </span>
        )}
        <span className="muted" data-testid="count">
          {ids.length} of {def.min_items}–{def.max_items} venues
        </span>
        {def.publish_by ? <span className="muted">Live by {formatDay(def.publish_by)}</span> : null}
      </div>

      {sp.offline === "1" && !row.published && ids.length < def.min_items ? (
        <div className="msg bad" role="alert" data-testid="went-offline">
          This collection is now offline: it needs {def.min_items} venues. Add venues, then publish it again.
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
              <p className="muted small">Every venue is checked inside {def.recheck_days} days and keeps the never rules. Publishing writes today&apos;s date.</p>
            )}
            <CollectionForm action="collection.publish" fixed={{ collectionId: row.id }} submit="Publish" disabled={!r.canPublish} testId="publish" />
          </>
        )}
        {missing > 0 ? <div className="msg bad">{missing} venue(s) in the list could not be read; they may have been removed from the hub.</div> : null}
        {row.published && r.failing.length > 0 ? (
          <div className="msg bad" role="alert" data-testid="failing">
            Take these out today: {r.failing.map((f) => `${f.name} (${f.problems.map(plainRule).join(", ")})`).join("; ")}
          </div>
        ) : null}
        {r.dueSoon.length > 0 ? (
          <div className="msg" style={{ background: "var(--warn-bg)", color: "var(--warn)" }}>
            Re-check soon: {r.dueSoon.map((d) => `${d.name} (${d.days} day${d.days === 1 ? "" : "s"} left)`).join(", ")}
          </div>
        ) : null}
      </div>

      <h2>Rules</h2>
      <div className="panel" data-testid="rules">
        <p className="small">
          <strong>Must (every venue):</strong>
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
              {plainRule(n.text)} {n.check ? <span className="badge ok">the console checks it</span> : <span className="badge">you confirm it</span>}
            </li>
          ))}
        </ul>
        {def.prefer.length > 0 ? (
          <p className="small">
            <strong>Prefer, in this order:</strong> {def.prefer.map(plainRule).join("; ")}
          </p>
        ) : null}
        {def.spread ? (
          <p className="small">
            <strong>Spread:</strong> {def.spread}
          </p>
        ) : null}
        <p className="small muted">Each venue must have been checked by a person within {def.recheck_days} days.</p>
      </div>

      <h2>Venues ({ids.length})</h2>
      {offlineWarning ? (
        <div className="msg bad" data-testid="offline-warning">
          {offlineWarning}
        </div>
      ) : null}
      <table data-testid="members">
        <thead>
          <tr>
            <th>#</th>
            <th>Venue</th>
            <th>Last checked</th>
            <th>Now</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {members.length === 0 ? (
            <tr>
              <td colSpan={5} className="muted">
                No venues yet. Add checked venues below.
              </td>
            </tr>
          ) : (
            members.map((m, i) => {
              const problems = venueProblems(def, m, row.city_id, now);
              return (
                <tr key={m.id} data-testid="member" data-place={m.id}>
                  <td className="num">{i + 1}</td>
                  <td>
                    <Link href={`/places/${m.id}`}>{m.name}</Link> <span className="muted small">{m.locality ?? ""}</span>
                  </td>
                  <td>{checkedLabel(m, now)}</td>
                  <td>{problems.length === 0 ? <span className="badge ok">ok</span> : <span className="badge bad" title={problems.map(plainRule).join("; ")}>{plainRule(problems[0]!)}</span>}</td>
                  <td>
                    <CollectionForm
                      action="collection.remove"
                      fixed={{ collectionId: row.id, placeId: m.id }}
                      submit="Remove"
                      variant="danger"
                      inline
                      confirm={offlineWarning ? `${offlineWarning} Remove it anyway?` : undefined}
                      offlineTo={`/collections/${row.id}?offline=1`}
                    >
                      <div className="field">
                        <input name="reason" required minLength={3} maxLength={500} placeholder="Why it leaves" aria-label={`Reason to remove ${m.name}`} />
                      </div>
                    </CollectionForm>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>

      <h2>Add a venue</h2>
      {full ? (
        <p className="muted">The collection is full ({def.max_items} venues). Remove one to add another.</p>
      ) : (
        <>
          <form className="inline-form" style={{ margin: "8px 0" }}>
            <div className="field">
              <label htmlFor="q">Search by name</label>
              <input id="q" name="q" defaultValue={q} placeholder="Leave empty for the most recently checked" />
            </div>
            <button type="submit">Search</button>
          </form>
          <table data-testid="candidates">
            <thead>
              <tr>
                <th>Venue</th>
                <th>Last checked</th>
                <th>Can it join?</th>
              </tr>
            </thead>
            <tbody>
              {candidates.length === 0 ? (
                <tr>
                  <td colSpan={3} className="muted">
                    No live venues found{q ? ` for “${q}”` : ""}.
                  </td>
                </tr>
              ) : (
                candidates.map((v) => {
                  const problems = venueProblems(def, v, row.city_id, now);
                  return (
                    <tr key={v.id} data-testid="candidate" data-place={v.id} data-eligible={problems.length === 0 ? "1" : "0"}>
                      <td>
                        <Link href={`/places/${v.id}`}>{v.name}</Link> <span className="muted small">{v.locality ?? ""}</span>
                      </td>
                      <td>{checkedLabel(v, now)}</td>
                      <td>
                        {problems.length > 0 ? (
                          <span className="small" data-testid="refusal">
                            Not yet: {problems.map(plainRule).join("; ")}.
                          </span>
                        ) : (
                          <details>
                            <summary>Add to this collection…</summary>
                            <CollectionForm action="collection.add" fixed={{ collectionId: row.id, placeId: v.id }} submit="Add" testId="add">
                              <p className="small muted">Tick each rule you checked yourself (asked in the check call, or seen on the venue&apos;s own page).</p>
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
          <p className="muted small">
            The console already refuses an unchecked or stale venue, a closed or hidden one and any &ldquo;never&rdquo; rule it can read; the database checks
            again when you add, and also refuses a venue that opted out (it said STOP, paused messages or is on an opt-out list) and one a takedown request covers.
          </p>
        </>
      )}

      <h2>Preview</h2>
      <p className="muted small">What the app and the website show: the title and these venues, in this order. The line under the title above and the check dates are for the team; they are not shown there. Venue ratings never decide membership.</p>
      <div className="panel" data-testid="preview" aria-label="Preview">
        <div className="small muted">{row.published ? "Live" : "Draft: not shown to anyone yet"}</div>
        <h3 style={{ margin: "4px 0" }}>{def.title}</h3>
        {members.length === 0 ? (
          <p className="muted">No venues yet.</p>
        ) : (
          <ol>
            {members.map((m) => (
              <li key={m.id}>
                {m.name}
                {m.locality ? <span className="muted"> · {m.locality}</span> : null}
              </li>
            ))}
          </ol>
        )}
      </div>
    </>
  );
}
