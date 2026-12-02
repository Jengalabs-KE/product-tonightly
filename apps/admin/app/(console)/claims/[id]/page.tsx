import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/src/server/session.ts";
import { formatTime } from "@/src/lib/format.ts";
import { claimDetail } from "../data.ts";
import { DecisionForm } from "../DecisionForm.tsx";
import { DocumentOpen } from "../DocumentOpen.tsx";

export const metadata = { title: "Venue claim" };

const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export default async function ClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff("claims");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const found = await claimDetail(staff, id);
  if (!found) notFound();
  const { claim: c, decisions } = found;
  return (
    <>
      <p className="small">
        <Link href="/claims">← All claims</Link>
      </p>
      <h1>{c.place?.name ?? c.venueName ?? "Venue claim"}</h1>
      <p className="muted">
        Status: <strong data-testid="claim-status">{c.status}</strong> · received {formatTime(c.createdAt)}
        {c.decidedAt ? ` · decided ${formatTime(c.decidedAt)}` : ""}
      </p>

      <h2>Who is claiming</h2>
      <dl data-testid="claim-who">
        <dt>Claimant</dt>
        <dd>{c.claimant}</dd>
        <dt>Came from</dt>
        <dd>{c.channel === "site" ? "The Plansy website" : "The app (signed in)"}</dd>
        <dt>Contact</dt>
        <dd className="muted">Sealed. It is never shown here{c.contactType ? ` (they gave a ${c.contactType})` : ""}.</dd>
        {c.whatsappBookings ? (
          <>
            <dt>WhatsApp bookings</dt>
            <dd>Wants them</dd>
          </>
        ) : null}
      </dl>

      <h2>The venue</h2>
      <dl>
        <dt>Listing</dt>
        <dd>
          {c.place ? <Link href={`/places/${c.place.id}`}>{c.place.name}</Link> : <span>Not linked to a place yet{c.venueName ? `: they typed “${c.venueName}”` : ""}</span>}
        </dd>
        <dt>Address</dt>
        <dd>{c.place?.address ?? c.area ?? "—"}</dd>
        {c.place?.website ? (
          <>
            <dt>Listed website</dt>
            <dd>{c.place.website}</dd>
          </>
        ) : null}
        {c.place?.isClaimed ? (
          <>
            <dt>Already claimed</dt>
            <dd>This place already has an owner. Approving may be refused until that claim is ended.</dd>
          </>
        ) : null}
      </dl>

      <h2>Proof</h2>
      <dl data-testid="claim-proof">
        <dt>How they proved it</dt>
        <dd>{c.methodLabel}</dd>
        <dt>Venue link</dt>
        <dd>
          {c.venueLink ? (
            <a href={c.venueLink} target="_blank" rel="noreferrer noopener">
              {c.venueLink}
            </a>
          ) : (
            "None"
          )}
        </dd>
        <dt>Documents</dt>
        <dd>
          {c.documents.length === 0 ? (
            "None"
          ) : (
            <ul>
              {c.documents.map((d, i) => (
                <li key={`${d}-${i}`}>
                  <DocumentOpen claimId={c.id} index={i} name={d} />
                </li>
              ))}
            </ul>
          )}
        </dd>
      </dl>

      <h2>Decision</h2>
      {c.status === "pending" ? <DecisionForm claimId={c.id} needsPlace={!c.place} /> : <p>This claim is {c.status}. It cannot be decided again.</p>}

      <h2>Audit trail</h2>
      {decisions.length === 0 ? (
        <p className="muted">No decision yet.</p>
      ) : (
        <table className="small" data-testid="claim-audit">
          <tbody>
            {decisions.map((d, i) => (
              <tr key={i}>
                <td>{formatTime(d.created_at)}</td>
                <td>{d.action}</td>
                <td>{d.actor_role ?? "—"}</td>
                <td>{d.reason ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
