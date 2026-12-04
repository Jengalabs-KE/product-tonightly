import { EMPTY, EmptyRow } from "@/src/components/Empty.tsx";
import { activity, staffNames } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { formatTime } from "@/src/lib/format.ts";

export const metadata = { title: "Activity log" };

/** Detail keys worth showing in one line. Reasons, decisions and states; never contacts. */
const SHOW = ["decision", "action", "outcome", "from", "to", "reason", "scope", "target", "kind", "role", "key", "pattern", "listings_changed", "staff_role"];

export default async function Activity({ searchParams }: { searchParams: Promise<{ action?: string; actor?: string; target?: string }> }) {
  const staff = await requireStaff("activity");
  const sp = await searchParams;
  const uuid = /^[0-9a-f-]{36}$/i;
  const [list, names] = await Promise.all([
    activity(staff, { action: sp.action || undefined, actor: sp.actor && uuid.test(sp.actor) ? sp.actor : undefined, target: sp.target || undefined }),
    staffNames(staff),
  ]);
  return (
    <>
      <h1>Activity log</h1>
      <p className="muted">
        Every staff action, role change, purge and sweep, newest first. Append-only and hash-chained: nobody can edit or delete a row.
      </p>
      <form className="inline-form" style={{ margin: "12px 0" }}>
        <div className="admin-field">
          <label htmlFor="action">Action starts with</label>
          <input id="action" name="action" defaultValue={sp.action ?? ""} placeholder="admin.queue" />
        </div>
        <div className="admin-field">
          <label htmlFor="actor">Staff ID</label>
          <input id="actor" name="actor" defaultValue={sp.actor ?? ""} />
        </div>
        <div className="admin-field">
          <label htmlFor="target">Target ID</label>
          <input id="target" name="target" defaultValue={sp.target ?? ""} />
        </div>
        <button type="submit">Filter</button>
      </form>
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
            <EmptyRow colSpan={6} text={EMPTY.activity} />
          ) : list.map((r) => {
            const d = (r.detail ?? {}) as Record<string, unknown>;
            const line = SHOW.filter((k) => d[k] !== undefined && d[k] !== null)
              .map((k) => `${k}: ${typeof d[k] === "object" ? JSON.stringify(d[k]) : String(d[k])}`)
              .join(" · ");
            return (
              <tr key={String(r.seq)}>
                <td className="mono">{String(r.seq)}</td>
                <td>{formatTime(r.created_at as string)}</td>
                <td>{typeof r.actor === "string" ? (names[r.actor] ?? r.actor.slice(0, 8)) : String(r.actor_role)}</td>
                <td>{String(r.action)}</td>
                <td className="mono">
                  {String(r.target_table ?? "")} {String(r.target_id ?? "").slice(0, 13)}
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
