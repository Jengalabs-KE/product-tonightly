import type { Metadata } from "next";
import { getPlanPreview, siteUrl } from "../../_lib/server";
import { formatWhen, people, planTitle } from "../../_lib/format";
import { LinkGone } from "../../_components/LinkGone";
import { PlanApp } from "../../_components/plan/PlanApp";

type Props = { params: Promise<{ code: string }> };

/** The share link a guest taps in WhatsApp: tonightly.app/p/<code>. */
export default async function GuestPlanPage({ params }: Props) {
  const { code } = await params;
  const r = await getPlanPreview(code);
  if (!r.ok) return <LinkGone reason={r.reason} />;
  return <PlanApp code={code} preview={r.preview} />;
}

/** The WhatsApp link card: who invited you, what, when. Nothing private. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const r = await getPlanPreview(code);
  const base = siteUrl();
  if (!r.ok) {
    return { metadataBase: base, title: "Tonightly", description: "This link has expired. Ask for a new one." };
  }
  const p = r.preview;
  const who = p.organiserFirstName ?? "A friend";
  const title = `${who} invited you: ${planTitle(p.title, p.occasion)}`;
  const description = `${formatWhen(p.planDate, p.proposedWindow)} · ${people(p.memberCount)}. Say if you're in and vote. No app needed.`;
  return {
    metadataBase: base,
    title,
    description,
    openGraph: { type: "website", siteName: "Tonightly", title, description, url: `/p/${code}`, locale: "en_KE" },
    twitter: { card: "summary_large_image", title, description },
  };
}
