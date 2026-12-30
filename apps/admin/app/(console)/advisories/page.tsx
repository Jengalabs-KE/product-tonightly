import { ActionForm } from "@/src/components/ActionForm.tsx";
import { advisoryOverview } from "@/src/advisory/data.ts";
import { overlapping, type AdvisoryRow } from "@/src/advisory/rules.ts";
import { staffNames } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { formatDay, formatTime } from "@/src/lib/format.ts";

export const metadata = { title: "Area advisories" };

function days(r: AdvisoryRow) {
  return r.first_day === r.last_day ? formatDay(r.first_day) : `${formatDay(r.first_day)} to ${formatDay(r.last_day)}`;
}

function List({ rows, live, names, empty, testId }: { rows: AdvisoryRow[]; live: AdvisoryRow[]; names: Record<string, string>; empty: string; testId: string }) {
  return (
    <table data-testid={testId}>
      <thead>
        <tr>
          <th>Area</th>
          <th>Days (Nairobi)</th>
          <th>Message</th>
          <th>Lift</th>
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td colSpan={4} className="muted">{empty}</td>
          </tr>
        ) : (
          rows.map((r) => (
            <tr key={r.id}>
              <td>
                <span className={`badge ${r.level === "hide" ? "bad" : "warn"}`}>{r.level}</span> {r.area}
              </td>
              <td className="small">{days(r)}</td>
              <td className="small">
                {r.message}
                <div className="muted">
                  raised {formatTime(r.raised_at)}
                  {r.raised_by ? ` by ${names[r.raised_by] ?? `staff ${r.raised_by.slice(0, 8)}`}` : ""}
                </div>
                {overlapping(r, live).length ? <div className="muted">Another advisory covers this area on some of these days: people can see both messages.</div> : null}
              </td>
              <td>
                <ActionForm action="advisory.lift" fixed={{ advisoryId: r.id }} submit="Lift" variant="plain" inline>
                  <div className="field">
                    <input name="reason" placeholder="Why (required)" aria-label="Why lift" required minLength={3} />
                  </div>
                </ActionForm>
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}

export default async function Advisories() {
  const staff = await requireStaff("advisories");
  const [d, names] = await Promise.all([advisoryOverview(staff), staffNames(staff)]);
  const live = [...d.active, ...d.coming];
  return (
    <>
      <h1>Area advisories</h1>
      <p className="muted">
        Flag an area for a day or a few (14 at most) when going there is unsafe or blocked, such as a protest day.
        &quot;Hide&quot; leaves the area&apos;s places and events out of suggestions, feeds and Tilly&apos;s picks on those days;
        &quot;warn&quot; keeps them with your message. Your message is shown to people exactly as you write it. The plain list on
        Explore and its search by name still show a hidden area&apos;s places, with no message. Plans, pitches, bookings and place
        pages are never changed. A lift counts at once.
      </p>
      <h2>On today</h2>
      <List rows={d.active} live={live} names={names} empty="No advisory is on today." testId="advisories-active" />
      <h2>Coming</h2>
      <List rows={d.coming} live={live} names={names} empty="Nothing coming." testId="advisories-coming" />

      <div className="panel">
        <h3>Raise an advisory</h3>
        <ActionForm action="advisory.raise" submit="Raise" variant="danger" testId="advisory-raise"
          confirm="Raise this advisory? It changes what people are shown on those days.">
          <div className="field">
            <label htmlFor="a-area">Area</label>
            <select id="a-area" name="areaId" required defaultValue="">
              <option value="" disabled>Pick an area</option>
              {d.areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                  {a.city ? ` (${a.city})` : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="a-level">Level</label>
            <select id="a-level" name="level" defaultValue="warn">
              <option value="warn">Warn: keep results, show the message</option>
              <option value="hide">Hide: leave the area out</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="a-first">First day (Nairobi)</label>
            <input id="a-first" name="firstDay" type="date" required min={d.today} />
          </div>
          <div className="field">
            <label htmlFor="a-last">Last day (Nairobi)</label>
            <input id="a-last" name="lastDay" type="date" required min={d.today} />
          </div>
          <div className="field">
            <label htmlFor="a-message">Message people will see (10 to 200 characters)</label>
            <textarea id="a-message" name="message" required minLength={10} maxLength={200} rows={3} />
            <p className="small muted">Name the area in it: the message can show without the area&apos;s name, also to people looking at the area next door.</p>
          </div>
        </ActionForm>
      </div>

      <h2>Lifted lately</h2>
      <table className="small" data-testid="advisories-lifted">
        <tbody>
          {d.lifted.length === 0 ? (
            <tr>
              <td className="muted">Nothing lifted lately.</td>
            </tr>
          ) : (
            d.lifted.map((r) => (
              <tr key={r.id}>
                <td>
                  {r.level} · {r.area} · {days(r)} · lifted {formatTime(r.lifted_at)}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </>
  );
}
