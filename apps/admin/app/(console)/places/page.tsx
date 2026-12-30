import Link from "next/link";
import { placeSearch } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { formatDay } from "@/src/lib/format.ts";
import { CATEGORY, LISTING_STATUS, PLACE_STATUS, inWords } from "@/src/lib/words.ts";

export const metadata = { title: "Places" };

export default async function Places({ searchParams }: { searchParams: Promise<{ q?: string; listing?: string }> }) {
  const staff = await requireStaff("places");
  const sp = await searchParams;
  const list = sp.q || sp.listing ? await placeSearch(staff, sp.q ?? "", sp.listing || undefined) : [];
  return (
    <>
      <h1>Places</h1>
      <p className="muted">Find a place to correct a field, see where each value came from, merge two records or split a wrong merge.</p>
      <form className="inline-form" style={{ margin: "12px 0" }}>
        <div className="field">
          <label htmlFor="q">Name</label>
          <input id="q" name="q" defaultValue={sp.q ?? ""} placeholder="Type part of the name" autoFocus />
        </div>
        <div className="field">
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
                <td>{inWords(CATEGORY, p.category)}</td>
                <td className="small">{String(p.address ?? "—")}</td>
                <td>{inWords(PLACE_STATUS, p.status)}</td>
                <td>{inWords(LISTING_STATUS, p.listing_status)}</td>
                <td className="small">{formatDay(p.last_verified as string | null)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : sp.q || sp.listing ? (
        <p className="muted">No place matches.</p>
      ) : null}
      {list.length >= 50 ? <p className="small muted">These are the first {list.length} by name. Type more of the name to find others.</p> : null}
    </>
  );
}
