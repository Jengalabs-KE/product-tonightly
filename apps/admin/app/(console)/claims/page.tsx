import Link from "next/link";
import { requireStaff } from "@/src/server/session.ts";
import { formatTime } from "@/src/lib/format.ts";
import { claimQueue } from "./data.ts";
import { CLAIM_STATUS, inWords } from "@/src/lib/words.ts";

export const metadata = { title: "Venue claims" };

export default async function Claims() {
  const staff = await requireStaff("claims");
  const { pending, pendingTotal, recent } = await claimQueue(staff);
  return (
    <>
      <h1>Venue claims</h1>
      <p className="muted">
        The oldest claim is first. Open a claim to see its proof, then approve or reject it with a reason. Approving makes an app claimant the venue&apos;s owner or manager on Plansy, as they asked. The claimant&apos;s contact
        stays sealed; it is never shown here.
      </p>
      {pending.length === 0 ? (
        <p className="muted">No claims waiting.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Received</th>
              <th>Venue</th>
              <th>Claimant</th>
              <th>Proof</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {pending.map((c) => (
              <tr key={c.id} data-testid="claim-row">
                <td className="small">{formatTime(c.createdAt)}</td>
                <td>
                  <strong>{c.place?.name ?? c.venueName ?? "—"}</strong>
                  <div className="small muted">{c.place?.address ?? c.area ?? "—"}</div>
                </td>
                <td>
                  {c.claimant}
                  <div className="small muted">{c.channel === "site" ? "from the website" : "from the app"}</div>
                </td>
                <td className="small">
                  {c.methodLabel}
                  <div className="muted">{c.proofSummary}</div>
                </td>
                <td>
                  <Link href={`/claims/${c.id}`}>Review</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {pendingTotal > pending.length ? (
        <p className="small muted" data-testid="claims-limit">
          showing the oldest {pending.length} of {pendingTotal}
        </p>
      ) : null}
      <h2>Recently decided</h2>
      <table className="small">
        <tbody>
          {recent.map((c) => (
            <tr key={c.id}>
              <td>
                <Link href={`/claims/${c.id}`}>{c.place?.name ?? c.venueName ?? "—"}</Link>
              </td>
              <td>{inWords(CLAIM_STATUS, c.status)}</td>
              <td>{formatTime(c.decidedAt ?? c.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
