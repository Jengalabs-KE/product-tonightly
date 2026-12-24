import { backend } from "../../_lib/guest/backend";
import { getPlanPreview } from "../../_lib/server";
import { formatWhen, planTitle } from "../../_lib/format";
import { OG_SIZE, linkCard, renderCard } from "../../_og/card";
import { iDecideCard } from "../../_og/i-decide-card";
import { inviteLine, inviteOverline } from "../../_og/text";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "A Plansy plan invite";

/** The picture WhatsApp shows under the plan link. */
export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  // plan/25: an "I decide" link asks its own question, as the plan stands now. Read without a guest
  // token: the picture is for whoever sees the chat.
  const card = await (await backend()).card(code, null);
  if (card.ok && card.value.iDecide) return iDecideCard(card.value.iDecide, card.value.organiser);
  if (card.ok && card.value.status === "cancelled") return renderCard({ title: "A plan on Plansy", pill: "This plan was called off", noFooter: true });
  const r = await getPlanPreview(code);
  // An outage must not stamp "expired" on a WhatsApp message for good: the neutral card says nothing.
  // The title is neutral: "Everyone's in." above "This link has expired" would contradict itself.
  if (!r.ok) return renderCard({ title: "A plan on Plansy", pill: r.reason === "expired" ? "This link has expired" : "Open the plan" });
  const p = r.preview;
  return linkCard({
    overline: inviteOverline(),
    title: planTitle(p.title, p.occasion),
    when: inviteLine(formatWhen(p.planDate, p.proposedWindow), p.memberCount),
    cta: "Vote in your browser. No app needed.",
  });
}
