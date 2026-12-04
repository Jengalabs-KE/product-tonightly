import { ActionForm } from "@/src/components/ActionForm.tsx";
import { staffList } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { STAFF_ROLES } from "@/src/contract/admin.ts";
import { formatTime } from "@/src/lib/format.ts";
import { SCREENS } from "@/src/lib/roles.ts";

export const metadata = { title: "Staff" };

export default async function Staff() {
  const staff = await requireStaff("staff");
  const list = await staffList(staff);
  return (
    <>
      <h1>Staff</h1>
      <p className="muted">Who can use the console, and with which role. Every change is logged. The last founder cannot be removed.</p>
      <table>
        <thead>
          <tr>
            <th>Person</th>
            <th>Role</th>
            <th>Since</th>
            <th>Remove</th>
          </tr>
        </thead>
        <tbody>
          {list.map((r) => {
            const u = (Array.isArray(r.users) ? r.users[0] : r.users) as { first_name: string; status: string } | null;
            return (
              <tr key={`${String(r.user_id)}:${String(r.role)}`}>
                <td>
                  {u?.first_name ?? "—"} {u?.status !== "active" ? <span className="badge bad">{u?.status}</span> : null}
                  <div className="small muted mono">{String(r.user_id)}</div>
                </td>
                <td>{String(r.role)}</td>
                <td className="small">{formatTime(r.created_at as string)}</td>
                <td>
                  <ActionForm action="staff.set" fixed={{ userId: r.user_id, role: r.role, grant: false }} submit="Remove role" variant="danger" confirm="Remove this role?" />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <h2>Give a role</h2>
      <div className="panel" style={{ maxWidth: 520 }}>
        <p className="small muted">The person must already have a Plansy account (they sign in once with their work email). Paste their account ID.</p>
        <ActionForm action="staff.set" fixed={{ grant: true }} submit="Give the role">
          <div className="admin-field">
            <label htmlFor="s-user">Account ID</label>
            <input id="s-user" name="userId" required pattern="[0-9a-fA-F-]{36}" />
          </div>
          <div className="admin-field">
            <label htmlFor="s-role">Role</label>
            <select id="s-role" name="role" defaultValue="curator">
              {STAFF_ROLES.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </div>
        </ActionForm>
      </div>
      <h2>What each role opens</h2>
      <table className="small">
        <thead>
          <tr>
            <th>Screen</th>
            {STAFF_ROLES.map((r) => (
              <th key={r}>{r}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Object.values(SCREENS).map((s) => (
            <tr key={s.path}>
              <td>{s.title}</td>
              {STAFF_ROLES.map((r) => (
                <td key={r}>{(s.roles as readonly string[]).includes(r) ? "✓" : ""}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
