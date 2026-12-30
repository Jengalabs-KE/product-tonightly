import { ACTIVITY_LIMIT, activity, areaNames, bookingVenues, staffNames } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { formatTime } from "@/src/lib/format.ts";
import { AGENT, BOOKING_CAUSE, DETAIL_KEY, LOG_ACTOR, detailWords, inWords } from "@/src/lib/words.ts";

export const metadata = { title: "Activity log" };

/** Detail keys worth showing in one line. Reasons, decisions and states; never contacts. */
const SHOW = ["decision", "action", "outcome", "from", "to", "reason", "scope", "target", "kind", "role", "key", "pattern", "listings_changed", "staff_role"];

/** More of the same, for the actions whose row is unreadable without them. */
const ALSO: [prefix: string, keys: string[]][] = [
  ["admin.advisory.", ["level", "first_day", "last_day", "message"]],
  ["admin.booking.", ["state", "slot", "note"]],
];

/** The keys whose value is a state, decision or outcome kept as a code. */
const CODED = ["decision", "action", "outcome", "from", "to", "state", "scope", "kind", "staff_role", "role"];

/** One detail value, in words. */
function said(action: string, key: string, value: unknown): string {
  if (typeof value === "object") return JSON.stringify(value);
  if (key === "slot") return formatTime(String(value));
  if (CODED.includes(key)) return detailWords(action, String(value));
  return String(value);
}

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
  const booking = (r: Record<string, unknown>) => String(r.action).startsWith("admin.booking.") && typeof r.target_id === "string";
  const venues = await bookingVenues(staff, list.filter(booking).map((r) => String(r.target_id)));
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
          No member of staff is called “{who}”. Give a first name as it shows in the full list, or the whole staff ID.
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
            const at = booking(r) ? venues[String(r.target_id)] : undefined;
            const areaId = typeof d.area_id === "string" ? d.area_id : (at?.areaId ?? null);
            const area = areaId ? (areas[areaId] ?? areaId.slice(0, 8)) : null;
            const line = [
              ...(at ? [`venue: ${at.venue}`] : []),
              ...(area ? [`area: ${area}`] : []),
              ...(typeof d.cause === "string" ? [`by: ${inWords(BOOKING_CAUSE, d.cause)}`] : []),
              ...keys.filter((k) => d[k] !== undefined && d[k] !== null).map((k) => `${inWords(DETAIL_KEY, k)}: ${said(String(r.action), k, d[k])}`),
            ].join(" · ");
            // A role change is about a person: their first name, not only their ID.
            const person = r.target_table === "staff_roles" ? names[String(r.target_id)] : undefined;
            return (
              <tr key={String(r.seq)}>
                <td className="mono">{String(r.seq)}</td>
                <td>{formatTime(r.created_at as string)}</td>
                <td>{typeof r.actor === "string" ? (names[r.actor] ?? (Object.hasOwn(AGENT, r.actor) ? inWords(AGENT, r.actor) : r.actor.slice(0, 8))) : inWords(LOG_ACTOR, r.actor_role)}</td>
                <td>{String(r.action)}</td>
                <td className="mono">
                  {String(r.target_table ?? "").replaceAll("_", " ")} {String(r.target_id ?? "").slice(0, 13)}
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
