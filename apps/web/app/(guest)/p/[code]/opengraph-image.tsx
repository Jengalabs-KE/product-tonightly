import { getPlanPreview } from "../../_lib/server";
import { formatWhen, planTitle } from "../../_lib/format";
import { OG_SIZE, linkCard, renderCard } from "../../_og/card";
import { inviteLine, inviteOverline } from "../../_og/text";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "A Plansy plan invite";

/** The picture WhatsApp shows under the plan link. */
export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const r = await getPlanPreview(code);
  // An outage must not stamp "expired" on a WhatsApp message for good: the neutral card says nothing.
  // The title is neutral: "Everyone's in." above "This link has expired" would contradict itself.
  if (!r.ok) return renderCard({ title: "A plan on Plansy", pill: r.reason === "expired" ? "This link has expired" : "Open the plan" });
  const p = r.preview;
  return linkCard({
    overline: inviteOverline(p.organiserFirstName),
    title: planTitle(p.title, p.occasion),
    when: inviteLine(formatWhen(p.planDate, p.proposedWindow), p.memberCount),
    cta: "Vote in your browser. No app needed.",
  });
}
