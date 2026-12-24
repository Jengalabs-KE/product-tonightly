import type { Metadata } from "next";
import { siteUrl } from "../../_lib/server";
import { formatWhen } from "../../_lib/format";
import { inviteTitle } from "../../_og/text";
import { LinkGone } from "../../_components/LinkGone";
import { PartyGone } from "../_components/PartyGone";
import { GuestParty } from "../_components/GuestParty";
import { notFoundWhenPartiesOff } from "../_lib/off";
import { getPartyPreview } from "../_lib/server";

type Props = { params: Promise<{ code: string }> };

/** The party invite link: <site>/party/<code>. Reads B31's `partyPreview`; the address never comes with it. */
export default async function GuestPartyPage({ params }: Props) {
  notFoundWhenPartiesOff();
  const { code } = await params;
  const r = await getPartyPreview(code);
  if (!r.ok) return r.reason === "expired" ? <PartyGone /> : <LinkGone reason={r.reason} what="party" />;
  return <GuestParty code={code} preview={r.preview} />;
}

/** The WhatsApp link card: "A friend invited you", party name, date, area. No host name, never the address. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  notFoundWhenPartiesOff();
  const { code } = await params;
  const r = await getPartyPreview(code);
  const base = await siteUrl();
  if (!r.ok) return { metadataBase: base, title: "Plansy", description: r.reason === "expired" ? "This link has expired. Ask whoever sent it for a new one." : "Party invite." };
  const p = r.preview;
  const title = inviteTitle(p.title);
  const description = `${formatWhen(p.planDate, p.window)}${p.areaName ? ` · ${p.areaName}` : ""}. RSVP in your browser. No app needed.`;
  return {
    metadataBase: base,
    title,
    description,
    openGraph: { type: "website", siteName: "Plansy", title, description, url: `/party/${code}`, locale: "en_KE" },
    twitter: { card: "summary_large_image", title, description },
  };
}
