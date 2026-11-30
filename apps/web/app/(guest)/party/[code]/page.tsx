import type { Metadata } from "next";
import { siteUrl } from "../../_lib/server";
import { formatWhen } from "../../_lib/format";
import { loadPartyMock, partyMockOn } from "../../_lib/party-mock-gate";
import { LinkGone } from "../../_components/LinkGone";
import { PartyApp } from "../../_components/party/PartyApp";

type Props = { params: Promise<{ code: string }> };

/**
 * The party invite link: tonightly.app/party/<code>. Until B31 adds the party routes to the API,
 * this runs only on the local mock (GUEST_PARTY_MOCK=1); otherwise it says invites are not open yet.
 */
async function preview(code: string) {
  if (!/^[A-Za-z0-9_-]{6,16}$/.test(code)) return null;
  return partyMockOn() ? (await loadPartyMock()).mockPreview(code) : null;
}

export default async function GuestPartyPage({ params }: Props) {
  const { code } = await params;
  if (!partyMockOn()) return <LinkGone reason="not-open" what="party" />;
  const p = await preview(code);
  if (!p) return <LinkGone reason="expired" what="party" />;
  return <PartyApp code={code} preview={p} />;
}

/** The WhatsApp link card: host, party name, date. Never the address. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const p = await preview(code);
  const base = siteUrl();
  if (!p) return { metadataBase: base, title: "Tonightly", description: "Party invite." };
  const title = `${p.hostFirstName ?? "A friend"} invited you: ${p.title}`;
  const description = `${formatWhen(p.planDate, p.window)}${p.areaName ? ` · ${p.areaName}` : ""}. RSVP in your browser. No app needed.`;
  return {
    metadataBase: base,
    title,
    description,
    openGraph: { type: "website", siteName: "Tonightly", title, description, url: `/party/${code}`, locale: "en_KE" },
    twitter: { card: "summary_large_image", title, description },
  };
}
