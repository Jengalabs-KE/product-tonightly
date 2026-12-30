import { ACTIVITY_LIMIT, activity, areaNames, staffNames } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { formatTime } from "@/src/lib/format.ts";

export const metadata = { title: "Activity log" };

/** Detail keys worth showing in one line. Reasons, decisions and states; never contacts. */
const SHOW = ["decision", "action", "outcome", "from", "to", "reason", "scope", "target", "kind", "role", "key", "pattern", "listings_changed", "staff_role"];

/** More of the same, for the actions whose row is unreadable without them. */
const ALSO: [prefix: string, keys: string[]][] = [
  ["admin.advisory.", ["level", "first_day", "last_day", "message"]],
  ["admin.booking.", ["state", "slot", "note"]],
];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Activity({ searchParams }: { searchParams: Promise<{ action?: string; actor?: string; target?: string }> }) {
  const staff = await requireStaff("activity");
  const sp = await searchParams;
  const names = await staffNames(staff);
  // "Who" takes a first name as well as an ID; a name nobody has finds nothing, and says so.
  const who = sp.actor?.trim() ?? "";
  const actors = !who ? undefined : UUID.test(who) ? [who] : Object.keys(names).filter((id) => names[id]!.toLowerCase() === who.toLowerCase());
  const [list, areas] = await Promise.all([
    activity(staff, { action: sp.action || undefined, actors, target: sp.target || undefined }),
    areaNames(staff),
  ]);
  return (
    <>
      <h1>Activity log</h1>
      <p className="muted">
        Every staff action, role change, purge and sweep, newest first. Append-only and hash-chained: nobody can edit or delete a row.
      </p>
      <form className="inline-form" style={{ margin: "12px 0" }}>
        <div className="field">
          <label htmlFor="action">Action contains</label>
          <input id="action" name="action" defaultValue={sp.action ?? ""} placeholder="queue" />
        </div>
        <div className="field">
          <label htmlFor="actor">Who (first name or staff ID)</label>
          <input id="actor" name="actor" defaultValue={sp.actor ?? ""} />
        </div>
        <div className="field">
          <label htmlFor="target">Target ID, or its start</label>
          <input id="target" name="target" defaultValue={sp.target ?? ""} />
        </div>
        <button type="submit">Filter</button>
      </form>
      {actors && actors.length === 0 ? (
        <p className="msg bad" role="alert">
          No member of staff is called “{who}”. Give a first name as it shows below, or the whole staff ID.
        </p>
      ) : null}
      {list.length === ACTIVITY_LIMIT ? <p className="small muted">Showing the newest {ACTIVITY_LIMIT} rows. Filter to reach older ones.</p> : null}
      <table className="small" data-testid="activity">
        <thead>
          <tr>
            <th>#</th>
            <th>When</th>
            <th>Who</th>
            <th>Action</th>
            <th>Target</th>
            <th>Detail</th>
          </tr>
        </thead>
        <tbody>
          {list.length === 0 ? (
            <tr>
              <td colSpan={6} className="muted">No rows match.</td>
            </tr>
          ) : null}
          {list.map((r) => {
            const d = (r.detail ?? {}) as Record<string, unknown>;
            const keys = [...SHOW, ...(ALSO.find(([p]) => String(r.action).startsWith(p))?.[1] ?? [])];
            const area = typeof d.area_id === "string" ? (areas[d.area_id] ?? d.area_id.slice(0, 8)) : null;
            const line = [
              ...(area ? [`area: ${area}`] : []),
              ...keys.filter((k) => d[k] !== undefined && d[k] !== null).map((k) => `${k}: ${typeof d[k] === "object" ? JSON.stringify(d[k]) : String(d[k])}`),
            ].join(" · ");
            // A role change is about a person: their first name, not only their ID.
            const person = r.target_table === "staff_roles" ? names[String(r.target_id)] : undefined;
            return (
              <tr key={String(r.seq)}>
                <td className="mono">{String(r.seq)}</td>
                <td>{formatTime(r.created_at as string)}</td>
                <td>{typeof r.actor === "string" ? (names[r.actor] ?? r.actor.slice(0, 8)) : String(r.actor_role)}</td>
                <td>{String(r.action)}</td>
                <td className="mono">
                  {String(r.target_table ?? "")} {String(r.target_id ?? "").slice(0, 13)}
                  {person ? <div>{person}</div> : null}
                </td>
                <td>{line}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
