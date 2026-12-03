import { formatWhen } from "../../_lib/format";
import { OG_SIZE, linkCard } from "../../_og/card";
import { getPartyPreview } from "../_lib/server";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "A Plansy party invite";

/** The picture WhatsApp shows under the party link. Area only, never the address. */
export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const r = await getPartyPreview(code);
  if (!r.ok) return linkCard({ overline: "Plansy", title: "Tonight, sorted.", when: "Suggest. Vote. Go.", cta: "Party invite" });
  const p = r.preview;
  return linkCard({
    overline: `${p.hostFirstName ?? "A friend"} invited you to`,
    title: p.title,
    when: `${formatWhen(p.planDate, p.window)}${p.areaName ? ` · ${p.areaName}` : ""}${p.adultsOnly ? " · 18+" : ""}`,
    cta: "RSVP in your browser. No app needed.",
  });
}
