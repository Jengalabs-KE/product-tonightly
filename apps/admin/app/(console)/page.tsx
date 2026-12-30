import Link from "next/link";
import { Countdown } from "@/src/components/Countdown.tsx";
import { homeCounts } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { canOpen } from "@/src/lib/roles.ts";
import { TAKEDOWN_STATE, inWords } from "@/src/lib/words.ts";

export const metadata = { title: "Today" };

export default async function Home() {
  const staff = await requireStaff("home");
  const c = await homeCounts(staff);
  const tile = (href: string, n: number | undefined, label: string, alert = false) =>
    n === undefined ? null : (
      <Link href={href} className={`tile ${alert && n > 0 ? "alert" : ""}`}>
        <div className="n">{n}</div>
        <div className="l">{label}</div>
      </Link>
    );
  return (
    <>
      <h1>Today</h1>
      <p className="muted">What needs a person now. Each screen shows only what your role may see.</p>
      <div className="tiles">
        {tile("/queue", c.queueUrgent, "Queue items starting within 48 hours", true)}
        {tile("/queue", c.queueOpen, "Queue items open")}
        {tile("/takedowns", c.takedownsOpen?.length, "Takedowns open (24-hour clock)", true)}
        {tile("/moderation", c.reportsOpen, "Reports to decide")}
        {tile("/moderation", c.appealsOpen, "Appeals")}
        {tile("/claims", c.claimsPending, "Venue claims waiting")}
        {tile("/bookings", c.bookingsStuck, "Bookings needing the desk", true)}
        {tile("/cost", c.breakersTripped, "Cost breakers not OK today", true)}
        {tile("/agents", c.pausesActive, "Pause switches on")}
      </div>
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
                  <td>{inWords(TAKEDOWN_STATE, t.state)}</td>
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
