import Link from "next/link";
import { Countdown } from "@/src/components/Countdown.tsx";
import { takedownList } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { parseTakedownRule, takedownState } from "@/src/lib/countdown.ts";
import { formatTime, show } from "@/src/lib/format.ts";
import { TAKEDOWN_ASK, TAKEDOWN_CHANNEL, TAKEDOWN_STATE, inWords } from "@/src/lib/words.ts";

export const metadata = { title: "Takedowns" };

export default async function Takedowns() {
  const staff = await requireStaff("takedowns");
  const { open, closed, rule } = await takedownList(staff);
  const r = parseTakedownRule(rule);
  return (
    <>
      <h1>Takedowns</h1>
      <p className="muted">
        Every request is done within 24 hours. Hide first when the requester is verified or it is a legal notice; otherwise read it within 4 hours. The clock is marked from {Math.min(...r.alerts_h)} hours. The app sends no alert: at{" "}
        {r.founder_alert_h} hours, tell the founder yourself. Tell them about legal notices and platform requests the same day.
      </p>
      <table data-testid="takedown-table">
        <thead>
          <tr>
            <th>Time left</th>
            <th>Request</th>
            <th>Type</th>
            <th>State</th>
            <th>Received</th>
          </tr>
        </thead>
        <tbody>
          {open.length === 0 ? (
            <tr>
              <td colSpan={5} className="muted">No open requests.</td>
            </tr>
          ) : (
            open.map((t) => (
              <tr key={String(t.id)} data-testid="takedown-row">
                <td>
                  <Countdown receivedAt={String(t.received_at)} dueAt={String(t.due_at)} state={String(t.state)} rule={r} />
                </td>
                <td>
                  <Link href={`/takedowns/${String(t.id)}`}>{show(t.subject ?? t.link ?? "Takedown request")}</Link>{" "}
                  {t.legal_notice ? <span className="badge bad">legal notice</span> : null}
                  {t.requester_verified ? <span className="badge ok">verified requester</span> : null}
                </td>
                <td className="small">
                  {inWords(TAKEDOWN_ASK, t.request_type ?? t.scope)} · via {inWords(TAKEDOWN_CHANNEL, t.channel)}
                </td>
                <td>{inWords(TAKEDOWN_STATE, takedownState(t))}</td>
                <td className="small">{formatTime(t.received_at as string)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <h2>Recently closed</h2>
      <table className="small">
        <tbody>
          {closed.length === 0 ? (
            <tr>
              <td className="muted">No closed requests yet.</td>
            </tr>
          ) : null}
          {closed.map((t) => (
            <tr key={String(t.id)}>
              <td>
                <Link href={`/takedowns/${String(t.id)}`}>{show(t.subject ?? t.link ?? "Takedown request")}</Link>
              </td>
              <td>{inWords(TAKEDOWN_STATE, t.state)}</td>
              <td>{t.reply_sent ? "reply sent" : <span className="badge warn">reply not sent</span>}</td>
              <td>{formatTime(t.received_at as string)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
