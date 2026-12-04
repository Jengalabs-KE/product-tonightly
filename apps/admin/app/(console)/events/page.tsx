import Link from "next/link";
import { eventList } from "@/src/server/data.ts";
import { EMPTY, EmptyRow } from "@/src/components/Empty.tsx";
import { requireStaff } from "@/src/server/session.ts";
import { formatTime, isStaleEvent, relative } from "@/src/lib/format.ts";

export const metadata = { title: "Events" };

const STATUS = ["scheduled", "sold_out", "cancelled", "postponed", "moved", "expected"];

export default async function Events({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; listing?: string; past?: string }> }) {
  const staff = await requireStaff("events");
  const sp = await searchParams;
  const list = await eventList(staff, { q: sp.q, status: sp.status || undefined, listing: sp.listing || undefined, past: sp.past === "1" });
  return (
    <>
      <div className="spread">
        <h1>Events</h1>
        <Link href="/events/series">Recurring table →</Link>
      </div>
      <p className="muted">Upcoming first. An event in the next 3 days that nobody re-checked for 48 hours is marked.</p>
      <form className="inline-form" style={{ margin: "12px 0" }}>
        <div className="admin-field">
          <label htmlFor="q">Title</label>
          <input id="q" name="q" defaultValue={sp.q ?? ""} />
        </div>
        <div className="admin-field">
          <label htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={sp.status ?? ""}>
            <option value="">Any</option>
            {STATUS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <div className="admin-field">
          <label htmlFor="listing">Listing</label>
          <select id="listing" name="listing" defaultValue={sp.listing ?? ""}>
            <option value="">Any</option>
            <option value="live">Live</option>
            <option value="candidate">Candidate</option>
            <option value="hidden">Hidden</option>
            <option value="removed">Removed</option>
          </select>
        </div>
        <div className="admin-field check">
          <input id="past" type="checkbox" name="past" value="1" defaultChecked={sp.past === "1"} />
          <label htmlFor="past">Past</label>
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
            <EmptyRow colSpan={6} text={EMPTY.events} />
          ) : (
            list.map((e) => {
              const stale = isStaleEvent(e);
              return (
                <tr key={String(e.id)}>
                  <td>{formatTime(e.starts_at as string)}</td>
                  <td>
                    <Link href={`/events/${String(e.id)}`}>{String(e.title)}</Link> {e.series_id ? <span className="badge">series</span> : null}
                  </td>
                  <td>{String(e.status)}</td>
                  <td>{String(e.label)}</td>
                  <td>{String(e.listing_status)}</td>
                  <td>{stale ? <span className="badge warn">not re-checked</span> : relative(e.last_checked as string | null)}</td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </>
  );
}
