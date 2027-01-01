import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/src/components/ActionForm.tsx";
import { eventDetail, staffNames } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { formatTime, money, show } from "@/src/lib/format.ts";
import { brandWords } from "@/src/lib/brandWords.ts";
import { CATEGORY, EVENT_STATUS, FIELD_NAME, LISTING_STATUS, inWords } from "@/src/lib/words.ts";
import { changeWords, changesOf } from "@/src/lib/history.ts";

export const metadata = { title: "Event" };

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff("events");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [d, names] = await Promise.all([eventDetail(staff, id), staffNames(staff)]);
  if (!d) notFound();
  const e = d.event;
  const who = (uid: unknown) => (typeof uid === "string" ? (names[uid] ?? `staff ${uid.slice(0, 8)}`) : "system");
  const series = d.series.find((s) => s.id === e.series_id);
  const changes = changesOf(d.history, e);
  const fact = (k: string): React.ReactNode => {
    const v = e[k];
    if (k.endsWith("_at") || k === "last_checked") return formatTime(v as string | null);
    if (k === "category") return inWords(CATEGORY, v);
    if (k === "series_id") return series ? <Link href="/events/series">{String(series.title)}</Link> : v ? "in a series" : "—";
    if (k === "performers" && Array.isArray(v)) return v.length ? v.join(", ") : "—";
    return show(v);
  };
  return (
    <>
      <div className="spread">
        <h1>{String(e.title)}</h1>
        <div className="row">
          <span className={`badge ${e.listing_status === "live" ? "ok" : "warn"}`}>{inWords(LISTING_STATUS, e.listing_status)}</span>
          <span className={`badge ${e.status === "scheduled" ? "" : "bad"}`}>{inWords(EVENT_STATUS, e.status)}</span>
          <span className="badge">{String(e.label)}</span>
          {d.tag ? <span className="badge warn">venue taken down</span> : null}
        </div>
      </div>
      {d.tag ? (
        <p className="small" data-testid="venue-tag">
          The venue of this event is removed, or hidden by an open takedown request. The event stays listed with the venue&apos;s name. If the name must go too, edit the event or take it down.
        </p>
      ) : null}
      <p className="muted small">
        {formatTime(e.starts_at as string)} · {d.place ? <Link href={`/places/${String(d.place.id)}`}>{String(d.place.name)}</Link> : String(e.venue_text ?? "no venue")} ·{" "}
        {e.price_from_minor === 0 || e.price_from_minor === "0" ? "Free" : `from ${money(e.price_from_minor as number, String(e.currency ?? "KES"))}`} · ID <code>{String(e.id)}</code>
      </p>
      {series ? (
        <p className="small" data-testid="in-series">
          Part of the series <Link href="/events/series">{String(series.title)}</Link>. Changes on this page are for this date only.
        </p>
      ) : null}
      <div className="grid2">
        <section>
          <h2>Seen on</h2>
          <table className="small">
            <thead>
              <tr>
                <th>Source</th>
                <th>Link</th>
                <th>Last checked</th>
              </tr>
            </thead>
            <tbody>
              {d.sightings.length === 0 ? (
                <tr>
                  <td colSpan={3} className="muted">No source sightings.</td>
                </tr>
              ) : (
                d.sightings.map((s) => {
                  const src = (Array.isArray(s.sources) ? s.sources[0] : s.sources) as { name?: string } | null;
                  return (
                    <tr key={String(s.id)}>
                      <td>{src?.name ? brandWords(src.name) : null}</td>
                      <td>
                        {/^https?:\/\//.test(String(s.url)) ? (
                          <a href={String(s.url)} target="_blank" rel="noreferrer noopener">
                            {String(s.url).slice(0, 60)}
                          </a>
                        ) : (
                          String(s.url)
                        )}
                      </td>
                      <td>{formatTime(s.last_checked as string)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          <h2>Details</h2>
          <table className="small">
            <tbody>
              {["category", "starts_at", "ends_at", "venue_text", "organiser_name", "ticket_url", "age_limit", "dress_code", "performers", "description", "series_id", "last_checked"].map((k) => (
                <tr key={k}>
                  <td className="muted">{inWords(FIELD_NAME, k)}</td>
                  <td>{fact(k)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small muted" data-testid="checked-note">
            Last checked is the time when the facts shown here were read. Approving a find, merging one from the queue or saving a correction on this page does not set it to now. A price, start or end that staff typed keeps that older time until a page says the same. A changed label or status does not hold it back. A changed title holds it back only when it is really different: words just added or just left out do not.
          </p>
          <h2>History</h2>
          <table className="small">
            <tbody>
              {changes.length === 0 ? (
                <tr>
                  <td className="muted">No changes yet.</td>
                </tr>
              ) : (
                changes.map((c) => (
                  <tr key={c.key}>
                    <td>{formatTime(c.at)}</td>
                    <td>{changeWords(c, { status: (v) => inWords(EVENT_STATUS, v) })}</td>
                    <td>{who(c.changed_by)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
        <section className="stack">
          <div className="panel">
            <h3>Status</h3>
            <p className="small muted">Cancelled: hidden from feeds, page kept 7 days, and it needs a reason. Sold out: shown with the same Last checked time.</p>
            <ActionForm action="event.edit" fixed={{ eventId: id }} submit="Set status" inline
              confirmWhen={e.status === "cancelled" ? undefined : { field: "changes.status", is: "cancelled", ask: `Call off “${String(e.title)}”? The website will say it is cancelled by the organiser.` }}>
              <div className="field">
                <select name="changes.status" aria-label="Status" defaultValue={String(e.status)}>
                  {["scheduled", "sold_out", "cancelled", "postponed", "moved", "expected"].map((s) => (
                    <option key={s} value={s}>{inWords(EVENT_STATUS, s)}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <input name="reason" placeholder="How we know" aria-label="How we know" />
              </div>
            </ActionForm>
          </div>
          <div className="panel">
            <h3>Correct details</h3>
            <ActionForm action="event.edit" fixed={{ eventId: id }} submit="Save corrections">
              <div className="field">
                <label htmlFor="e-title">Title</label>
                <input id="e-title" name="changes.title" placeholder={String(e.title)} />
              </div>
              <div className="field">
                <label htmlFor="e-start">Starts (Nairobi time)</label>
                <input id="e-start" name="changes.starts_at" type="datetime-local" data-type="datetime" />
              </div>
              <div className="field">
                <label htmlFor="e-end">Ends (Nairobi time)</label>
                <input id="e-end" name="changes.ends_at" type="datetime-local" data-type="datetime" />
              </div>
              <div className="field">
                <label htmlFor="e-venue">Venue text</label>
                <input id="e-venue" name="changes.venue_text" placeholder={show(e.venue_text)} />
              </div>
              <div className="field">
                <label htmlFor="e-place">Venue place ID</label>
                <input id="e-place" name="changes.place_id" placeholder={show(e.place_id)} pattern="[0-9a-fA-F\-]{36}" />
              </div>
              <div className="field">
                <label htmlFor="e-price">Price from (KSh)</label>
                <input id="e-price" name="changes.price_from_minor" data-type="minor" />
              </div>
              <div className="field">
                <label htmlFor="e-ticket">Ticket link</label>
                <input id="e-ticket" name="changes.ticket_url" type="url" />
              </div>
              <div className="field">
                <label htmlFor="e-label">Label</label>
                <select id="e-label" name="changes.label" defaultValue="">
                  <option value="">Keep ({String(e.label)})</option>
                  <option value="verified">Verified</option>
                  <option value="found">Found</option>
                  <option value="unconfirmed">Unconfirmed</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="e-series">Series</label>
                <select id="e-series" name="changes.series_id" defaultValue="">
                  <option value="">Keep</option>
                  {d.series.map((s) => (
                    <option key={String(s.id)} value={String(s.id)}>
                      {String(s.title)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="e-reason">Why (optional)</label>
                <input id="e-reason" name="reason" />
              </div>
            </ActionForm>
          </div>
          <div className="panel">
            <h3>Merge a duplicate into this event</h3>
            <ActionForm action="merge.create" fixed={{ kind: "event", keptId: id }} submit="Merge into this one" confirm="Merge the other event into this one? It will be hidden.">
              <div className="field">
                <label htmlFor="em-id">ID of the duplicate</label>
                <input id="em-id" name="mergedId" required pattern="[0-9a-fA-F\-]{36}" />
              </div>
              <div className="field">
                <label htmlFor="em-reason">Why</label>
                <input id="em-reason" name="reason" required minLength={3} />
              </div>
            </ActionForm>
          </div>
          <div className="panel">
            <h3>Listing</h3>
            <ActionForm action="listing.status" fixed={{ table: "events", id }} submit="Change listing" inline
              confirmWhen={{ field: "status", is: "removed", ask: "Remove this event? Only the founder can bring it back." }}>
              <div className="field">
                <select name="status" aria-label="Listing" defaultValue={e.listing_status === "live" ? "hidden" : "live"}>
                  <option value="live">Live</option>
                  <option value="hidden">Hidden</option>
                  <option value="removed">Removed</option>
                </select>
              </div>
              <div className="field">
                <input name="reason" placeholder="Why (required)" aria-label="Why" required minLength={3} />
              </div>
            </ActionForm>
          </div>
        </section>
      </div>
    </>
  );
}
