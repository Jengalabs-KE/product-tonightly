import Link from "next/link";
import { placeSearch } from "@/src/server/data.ts";
import { EMPTY, EmptyLine } from "@/src/components/Empty.tsx";
import { requireStaff } from "@/src/server/session.ts";
import { formatDay } from "@/src/lib/format.ts";

export const metadata = { title: "Places" };

export default async function Places({ searchParams }: { searchParams: Promise<{ q?: string; listing?: string }> }) {
  const staff = await requireStaff("places");
  const sp = await searchParams;
  const searching = Boolean(sp.q || sp.listing);
  const list = await placeSearch(staff, sp.q ?? "", sp.listing || undefined);
  return (
    <>
      <h1>Places</h1>
      <p className="muted">Find a place to correct a field, see where each value came from, merge two records or split a wrong merge.</p>
      <form className="inline-form" style={{ margin: "12px 0" }}>
        <div className="admin-field">
          <label htmlFor="q">Name</label>
          <input id="q" name="q" defaultValue={sp.q ?? ""} placeholder="Type part of the name" autoFocus />
        </div>
        <div className="admin-field">
          <label htmlFor="listing">Listing</label>
          <select id="listing" name="listing" defaultValue={sp.listing ?? ""}>
            <option value="">Any</option>
            <option value="live">Live</option>
            <option value="hidden">Hidden</option>
            <option value="removed">Removed</option>
          </select>
        </div>
        <button type="submit">Search</button>
      </form>
      {list.length && !searching ? <p className="muted small" data-testid="places-recent">The 50 places edited most recently. Search by name to find others.</p> : null}
      {list.length ? (
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Category</th>
              <th>Address</th>
              <th>Status</th>
              <th>Listing</th>
              <th>Checked</th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={String(p.id)}>
                <td>
                  <Link href={`/places/${String(p.id)}`}>{String(p.name)}</Link> {p.is_claimed ? <span className="badge ok">claimed</span> : null}
                </td>
                <td>{String(p.category)}</td>
                <td className="small">{String(p.address ?? "—")}</td>
                <td>{String(p.status)}</td>
                <td>{String(p.listing_status)}</td>
                <td className="small">{formatDay(p.last_verified as string | null)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : searching ? (
        <EmptyLine text={EMPTY.placesNoMatch} testId="places-no-match" />
      ) : (
        <EmptyLine text={EMPTY.placesBeforeSearch} testId="places-search-first" />
      )}
    </>
  );
}
