import Link from "next/link";
import { Countdown } from "@/src/components/Countdown.tsx";
import { TodayGroups } from "@/src/components/TodayGroups.tsx";
import { homeCounts } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { canOpen } from "@/src/lib/roles.ts";

export const metadata = { title: "Today" };

export default async function Home() {
  const staff = await requireStaff("home");
  const c = await homeCounts(staff);
  return (
    <>
      <h1>Today</h1>
      <p className="muted">What needs a person now. Each screen shows only what your role may see.</p>
      <TodayGroups counts={c} />
      {canOpen("takedowns", staff.roles) && c.takedownsOpen && c.takedownsOpen.length > 0 ? (
        <>
          <h2>Takedown clocks</h2>
          <table>
            <thead>
              <tr>
                <th>Request</th>
                <th>State</th>
                <th>Time left</th>
              </tr>
            </thead>
            <tbody>
              {c.takedownsOpen.slice(0, 10).map((t) => (
                <tr key={t.id}>
                  <td>
                    <Link href={`/takedowns/${t.id}`}>{t.subject ?? "Takedown request"}</Link> {t.legal_notice ? <span className="badge bad">legal notice</span> : null}
                  </td>
                  <td>{t.state}</td>
                  <td>
                    <Countdown receivedAt={t.received_at} dueAt={t.due_at} state={t.state} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
    </>
  );
}
