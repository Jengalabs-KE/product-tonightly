import { getPlanPreview } from "../../_lib/server";
import { formatWhen, people, planTitle } from "../../_lib/format";
import { OG_SIZE, linkCard } from "../../_og/card";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "A Tonightly plan invite";

/** The picture WhatsApp shows under the plan link. */
export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const r = await getPlanPreview(code);
  if (!r.ok) return linkCard({ overline: "Tonightly", title: "Tonight, sorted.", when: "Suggest. Vote. Go.", cta: "This link has expired" });
  const p = r.preview;
  return linkCard({
    overline: `${p.organiserFirstName ?? "A friend"} invited you to`,
    title: planTitle(p.title, p.occasion),
    when: `${formatWhen(p.planDate, p.proposedWindow)} · ${people(p.memberCount)}`,
    cta: "Vote in your browser. No app needed.",
  });
}
