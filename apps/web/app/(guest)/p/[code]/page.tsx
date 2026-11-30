import type { Metadata } from "next";
import { getPlanPreview, siteUrl } from "../../_lib/server";
import { formatWhen, people, planTitle } from "../../_lib/format";
import { PlanApp } from "../../_components/plan/PlanApp";

type Props = { params: Promise<{ code: string }> };

/** The share link a guest taps in WhatsApp: tonightly.app/p/<code>. */
export default async function GuestPlanPage({ params }: Props) {
  const { code } = await params;
  const r = await getPlanPreview(code);
  // Without a preview the link is closed to newcomers, but people already in the Plan (signed in
  // in this browser) still get in: the page tries for them, and shows "expired" to everyone else.
  return r.ok ? <PlanApp code={code} preview={r.preview} /> : <PlanApp code={code} preview={null} gone={r.reason} />;
}

/** The WhatsApp link card: who invited you, what, when. Nothing private. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const r = await getPlanPreview(code);
  const base = siteUrl();
  if (!r.ok) {
    return { metadataBase: base, title: "Tonightly", description: r.reason === "expired" ? "This link has expired. Ask for a new one." : "A plan on Tonightly." };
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
