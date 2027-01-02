import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/src/server/session.ts";
import { formatTime } from "@/src/lib/format.ts";
import { claimDetail } from "../data.ts";
import { DecisionForm } from "../DecisionForm.tsx";
import { CLAIM_DECISION, CLAIM_STATUS, inWords } from "@/src/lib/words.ts";

export const metadata = { title: "Venue claim" };

const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export default async function ClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff("claims");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const found = await claimDetail(staff, id);
  if (!found) notFound();
  const { claim: c, siteWords, decisions } = found;
  return (
    <>
      <p className="small">
        <Link href="/claims">← All claims</Link>
      </p>
      <h1>{c.place?.name ?? c.venueName ?? "Venue claim"}</h1>
      <p className="muted">
        Status: <strong data-testid="claim-status">{inWords(CLAIM_STATUS, c.status)}</strong> · received {formatTime(c.createdAt)}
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
            <dd>
              {c.place.website}
              {siteWords ? <div className="small muted" data-testid="claim-site">{siteWords}</div> : null}
            </dd>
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
        <dt>Kind of proof</dt>
        <dd>{c.needsCheck ? <strong>{c.proofNote}</strong> : c.proofNote}</dd>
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
            <>
              <ul>
                {c.documents.map((d, i) => (
                  <li key={`${d}-${i}`}>{d}</li>
                ))}
              </ul>
              <p className="small">
                These files cannot be opened here, and a file name proves nothing. Check the venue another way before you approve, for example by phoning the number on its own website. If you cannot, reject the claim and
                give that as the reason.
              </p>
            </>
          )}
        </dd>
      </dl>

      <h2>Decision</h2>
      <DecisionForm claimId={c.id} needsPlace={!c.place} needsCheck={c.needsCheck} status={c.status} />

      <h2>Audit trail</h2>
      {decisions.length === 0 ? (
        <p className="muted">No decision yet.</p>
      ) : (
        <table className="small" data-testid="claim-audit">
          <tbody>
            {decisions.map((d, i) => (
              <tr key={i}>
                <td>{formatTime(d.created_at)}</td>
                <td>{inWords(CLAIM_DECISION, d.action.replace(/^admin\./, ""))}</td>
                <td>{d.actor_role ?? "—"}</td>
                <td>
                  {d.checkedAnotherWay ? "Checked another way: " : ""}
                  {d.reason ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
