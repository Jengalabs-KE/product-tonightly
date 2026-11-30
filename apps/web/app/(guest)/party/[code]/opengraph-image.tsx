import { formatWhen } from "../../_lib/format";
import { loadPartyMock, partyMockOn } from "../../_lib/party-mock-gate";
import { OG_SIZE, linkCard } from "../../_og/card";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "A Tonightly party invite";

/** The picture WhatsApp shows under the party link. Area only, never the address. */
export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const p = partyMockOn() ? (await loadPartyMock()).mockPreview(code) : null;
  if (!p) return linkCard({ overline: "Tonightly", title: "Tonight, sorted.", when: "Suggest. Vote. Go.", cta: "Party invite" });
  return linkCard({
    overline: `${p.hostFirstName ?? "A friend"} invited you to`,
    title: p.title,
    when: `${formatWhen(p.planDate, p.window)}${p.areaName ? ` · ${p.areaName}` : ""}${p.adultsOnly ? " · 18+" : ""}`,
    cta: "RSVP in your browser. No app needed.",
  });
}
