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
      <h2>Add someone</h2>
      <div className="panel" style={{ maxWidth: 520 }}>
        <p className="small muted">
          They can then sign in here with this email and the code we send to it. Check the address: whoever reads that inbox gets in. No email is sent now, so tell
          them yourself. To give someone here another role, use the same email; their name stays as it is.
        </p>
        <ActionForm action="staff.add" submit="Add to staff" confirm="Is the address right? This person will be able to use the console."
          confirmWhen={{ field: "role", is: "founder", ask: "Give the founder role? A founder can add and remove staff, move spending caps and delete a source's data." }}>
          <div className="field">
            <label htmlFor="s-email">Work email</label>
            <input id="s-email" name="email" type="email" required maxLength={200} autoComplete="off" />
          </div>
          <div className="field">
            <label htmlFor="s-name">First name</label>
            <input id="s-name" name="firstName" required maxLength={40} autoComplete="off" />
          </div>
          <div className="field">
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
