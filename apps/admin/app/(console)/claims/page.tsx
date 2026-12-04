import Link from "next/link";
import { ActionForm } from "@/src/components/ActionForm.tsx";
import { EMPTY, EmptyLine } from "@/src/components/Empty.tsx";
import { claimList } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { formatTime, show } from "@/src/lib/format.ts";

export const metadata = { title: "Venue claims" };

const METHOD: Record<string, string> = {
  code: "Code sent to the listed number",
  site_link: "Link from the venue's own website",
  documents: "Documents",
};

export default async function Claims() {
  const staff = await requireStaff("claims");
  const { pending, recent } = await claimList(staff);
  return (
    <>
      <h1>Venue claims</h1>
      <p className="muted">
        A claim is verified by a code to the listed number, a link from the venue&apos;s own site, or documents. Verifying makes an app claimant the venue&apos;s owner on Plansy. The claimant&apos;s
        contact stays sealed; it is never shown here.
      </p>
      {pending.length === 0 ? (
        <EmptyLine text={EMPTY.claims} testId="no-claims" />
      ) : (
        <table>
          <thead>
            <tr>
              <th>Venue</th>
              <th>Claimant</th>
              <th>How</th>
              <th>Received</th>
              <th>Decide</th>
            </tr>
          </thead>
          <tbody>
            {pending.map((c) => {
              const place = (Array.isArray(c.places) ? c.places[0] : c.places) as { id: string; name: string; address: string | null } | null;
              return (
                <tr key={String(c.id)} data-testid="claim-row">
                  <td>
                    {place ? <Link href={`/places/${place.id}`}>{place.name}</Link> : <strong>{show(c.venue_name)}</strong>}
                    <div className="small muted">{place?.address ?? show(c.area)}</div>
                    {c.venue_link ? (
                      <a className="small" href={String(c.venue_link)} target="_blank" rel="noreferrer noopener">
                        Venue link
                      </a>
                    ) : null}
                  </td>
                  <td>
                    {c.channel === "site" ? `${show(c.claimant_name)} (${show(c.role)})` : "Signed-in app user"}
                    <div className="small muted">
                      contact by {show(c.contact_type ?? "app")}
                      {c.whatsapp_bookings ? " · wants WhatsApp bookings" : ""}
                    </div>
                  </td>
                  <td className="small">{METHOD[String(c.method)] ?? show(c.method)}</td>
                  <td className="small">{formatTime(c.created_at as string)}</td>
                  <td>
                    <div className="stack">
                      <ActionForm action="claim.decide" fixed={{ claimId: c.id, decision: "verify" }} submit="Verify" inline>
                        {!place ? (
                          <div className="admin-field">
                            <input name="placeId" placeholder="Place ID this claim is for" aria-label="Place ID" required pattern="[0-9a-fA-F-]{36}" />
                          </div>
                        ) : null}
                      </ActionForm>
                      <ActionForm action="claim.decide" fixed={{ claimId: c.id, decision: "reject" }} submit="Reject" variant="danger" inline>
                        <div className="admin-field">
                          <input name="reason" placeholder="Why (required)" aria-label="Why" required minLength={3} />
                        </div>
                      </ActionForm>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <h2>Recently decided</h2>
      <table className="small">
        <tbody>
          {recent.map((c) => {
            const place = (Array.isArray(c.places) ? c.places[0] : c.places) as { name: string } | null;
            return (
              <tr key={String(c.id)}>
                <td>{place?.name ?? show(c.venue_name)}</td>
                <td>{String(c.status)}</td>
                <td>{formatTime((c.verified_at ?? c.ended_at ?? c.created_at) as string)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
