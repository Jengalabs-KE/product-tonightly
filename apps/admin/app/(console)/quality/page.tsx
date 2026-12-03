import { EMPTY, EmptyRow } from "@/src/components/Empty.tsx";
import { qualityByArea } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { pct } from "@/src/lib/format.ts";

export const metadata = { title: "Data quality" };

export default async function Quality() {
  const staff = await requireStaff("quality");
  const rows = await qualityByArea(staff);
  const n = (v: unknown) => Number(v ?? 0);
  const tot = rows.reduce<{ live: number; hours: number; checked: number; stale: number; dup: number }>(
    (a, r) => ({ live: a.live + n(r.live_places), hours: a.hours + n(r.with_hours), checked: a.checked + n(r.checked_90d), stale: a.stale + n(r.stale_60d), dup: a.dup + n(r.possible_duplicates) }),
    { live: 0, hours: 0, checked: 0, stale: 0, dup: 0 },
  );
  return (
    <>
      <h1>Data quality</h1>
      <p className="muted">Coverage, freshness and duplicates by area. Hours older than 30 days, status older than 60 and menus older than 90 show &ldquo;may be out of date&rdquo; in the app.</p>
      <div className="tiles">
        <div className="tile">
          <div className="n">{tot.live.toLocaleString("en-KE")}</div>
          <div className="l">Live places</div>
        </div>
        <div className="tile">
          <div className="n">{pct(tot.hours, tot.live)}</div>
          <div className="l">With opening hours</div>
        </div>
        <div className="tile">
          <div className="n">{pct(tot.checked, tot.live)}</div>
          <div className="l">Checked by a person in 90 days</div>
        </div>
        <div className={`tile ${tot.stale ? "alert" : ""}`}>
          <div className="n">{tot.stale.toLocaleString("en-KE")}</div>
          <div className="l">Not seen by any source in 60 days</div>
        </div>
        <div className="tile">
          <div className="n">{tot.dup}</div>
          <div className="l">Possible duplicates waiting</div>
        </div>
      </div>
      <table data-testid="quality-table">
        <thead>
          <tr>
            <th>Area</th>
            <th className="num">Live</th>
            <th className="num">Hours</th>
            <th className="num">Contact</th>
            <th className="num">Price</th>
            <th className="num">Checked 90d</th>
            <th className="num">Stale 60d</th>
            <th className="num">Status unknown</th>
            <th className="num">Categories</th>
            <th className="num">Reports 30d</th>
            <th className="num">Duplicates</th>
            <th className="num">Events not re-checked</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <EmptyRow colSpan={12} text={EMPTY.quality} />
          ) : rows.map((r) => (
            <tr key={String(r.area_id)}>
              <td>{String(r.area_name)}</td>
              <td className="num">{n(r.live_places).toLocaleString("en-KE")}</td>
              <td className="num">{pct(n(r.with_hours), n(r.live_places))}</td>
              <td className="num">{pct(n(r.with_contact), n(r.live_places))}</td>
              <td className="num">{pct(n(r.with_price), n(r.live_places))}</td>
              <td className="num">{pct(n(r.checked_90d), n(r.live_places))}</td>
              <td className="num">{n(r.stale_60d)}</td>
              <td className="num">{n(r.status_unverified)}</td>
              <td className="num">{n(r.categories_covered)}</td>
              <td className="num">{n(r.reports_30d)}</td>
              <td className="num">{n(r.possible_duplicates)}</td>
              <td className="num">{n(r.events_not_rechecked)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small muted">Areas: ward shapes from B11 (CC BY 4.0, Omare &amp; Omare via geoBoundaries); the nine launch areas are drafts until the founder checks them.</p>
    </>
  );
}
