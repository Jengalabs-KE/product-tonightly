import { formatWhen } from "../../_lib/format";
import { OG_SIZE, linkCard, siteCard } from "../../_og/card";
import { inviteOverline, readableWhen } from "../../_og/text";
import { notFoundWhenPartiesOff } from "../_lib/off";
import { getPartyPreview } from "../_lib/server";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "A Plansy party invite";

/** The picture WhatsApp shows under the party link. Area only, never the address. */
export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  notFoundWhenPartiesOff();
  const { code } = await params;
  const r = await getPartyPreview(code);
  if (!r.ok) return siteCard("Party invite");
  const p = r.preview;
  return linkCard({
    overline: inviteOverline(),
    title: p.title,
    when: `${readableWhen(formatWhen(p.planDate, p.window))}${p.areaName ? ` · ${p.areaName}` : ""}${p.adultsOnly ? " · 18+, bring ID" : ""}`,
    cta: "RSVP in your browser. No app needed.",
  });
}
