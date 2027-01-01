import Link from "next/link";
import { eventList } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { formatTime, isStaleEvent, relative } from "@/src/lib/format.ts";
import { EVENT_STATUS, LISTING_STATUS, inWords } from "@/src/lib/words.ts";

export const metadata = { title: "Events" };

/** The joined tag is one row or none; the client may hand it over as a list. */
const hasVenueTag = (e: Record<string, unknown>) => (Array.isArray(e.event_venue_tags) ? e.event_venue_tags.length > 0 : !!e.event_venue_tags);

const STATUS = ["scheduled", "sold_out", "cancelled", "postponed", "moved", "expected"];

export default async function Events({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; listing?: string; past?: string; venue?: string }> }) {
  const staff = await requireStaff("events");
  const sp = await searchParams;
  const list = await eventList(staff, { q: sp.q, status: sp.status || undefined, listing: sp.listing || undefined, past: sp.past === "1", venue: sp.venue === "1" });
  return (
    <>
      <div className="spread">
        <h1>Events</h1>
        <Link href="/events/series">Recurring table →</Link>
      </div>
      <p className="muted">Upcoming first. An event in the next 3 days that nobody re-checked for 48 hours is marked.</p>
      <form className="inline-form" style={{ margin: "12px 0" }}>
        <div className="field">
          <label htmlFor="q">Title</label>
          <input id="q" name="q" defaultValue={sp.q ?? ""} />
        </div>
        <div className="field">
          <label htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={sp.status ?? ""}>
            <option value="">Any</option>
            {STATUS.map((s) => (
              <option key={s} value={s}>{inWords(EVENT_STATUS, s)}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="listing">Listing</label>
          <select id="listing" name="listing" defaultValue={sp.listing ?? ""}>
            <option value="">Any</option>
            <option value="live">Live</option>
            <option value="candidate">Not published yet</option>
            <option value="hidden">Hidden</option>
            <option value="removed">Removed</option>
          </select>
        </div>
        <div className="field" style={{ minWidth: 0, flex: 0 }}>
          <label htmlFor="past">Past</label>
          <input id="past" type="checkbox" name="past" value="1" defaultChecked={sp.past === "1"} />
        </div>
        <div className="field" style={{ minWidth: 0, flex: 0 }}>
          <label htmlFor="venue">Venue taken down</label>
          <input id="venue" type="checkbox" name="venue" value="1" defaultChecked={sp.venue === "1"} />
        </div>
        <button type="submit">Filter</button>
      </form>
      <table>
        <thead>
          <tr>
            <th>Starts</th>
            <th>Title</th>
            <th>Status</th>
            <th>Label</th>
            <th>Listing</th>
            <th>Re-checked</th>
          </tr>
        </thead>
        <tbody>
          {list.length === 0 ? (
            <tr>
              <td colSpan={6} className="muted">No events match.</td>
            </tr>
          ) : (
            list.map((e) => {
              const stale = isStaleEvent(e);
              return (
                <tr key={String(e.id)}>
                  <td>{formatTime(e.starts_at as string)}</td>
                  <td>
                    <Link href={`/events/${String(e.id)}`}>{String(e.title)}</Link> {e.series_id ? <span className="badge">series</span> : null}{" "}
                    {hasVenueTag(e) ? <span className="badge warn">venue taken down</span> : null}
                  </td>
                  <td>{inWords(EVENT_STATUS, e.status)}</td>
                  <td>{String(e.label)}</td>
                  <td>{inWords(LISTING_STATUS, e.listing_status)}</td>
                  <td>{stale ? <span className="badge warn">not re-checked</span> : relative(e.last_checked as string | null)}</td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
      {list.length >= 200 ? <p className="small muted">These are the first {list.length}. Type more of the title, or choose a status or listing, to find others.</p> : null}
    </>
  );
}
