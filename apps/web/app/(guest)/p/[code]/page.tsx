import type { Metadata } from "next";
import { getPlanPreview, siteUrl } from "../../_lib/server";
import { formatWhen, people, planTitle } from "../../_lib/format";
import { isEndedStatus } from "../../_lib/guest/contract";
import { loadCard } from "../../_lib/guest/session";
import { heroTitle } from "../../_lib/guest/present";
import { PlanApp } from "../../_components/plan/PlanApp";
import { GuestApp } from "../../_components/guest/GuestApp";
import { Message } from "../../_components/guest/Message";

type Props = { params: Promise<{ code: string }> };

/**
 * The share link a guest taps in WhatsApp: /p/<code>. A guest needs no account: the first tap joins
 * them with a browser token. A wrong or ended token, or an expired link, shows one message and no
 * plan data. Where the API has no guest-token routes yet, the page falls back to the earlier
 * phone-and-code page (PlanApp), so the link never stops working.
 */
export default async function GuestPlanPage({ params }: Props) {
  const { code } = await params;
  const r = await loadCard(code);
  if (r.ok) {
    if (isEndedStatus(r.value.status)) return <Message kind={r.value.status === "cancelled" ? "called_off" : "ended"} code={code} />;
    return <GuestApp code={code} initial={r.value} />;
  }
  if (r.reason === "gone") return <Message kind="gone" code={code} />;
  if (r.reason === "bad_token") return <Message kind="bad_token" code={code} />;
  if (r.reason === "unavailable") return <Message kind="unavailable" code={code} />;
  // "unsupported": no guest-token routes on this API yet. The earlier page still works.
  const p = await getPlanPreview(code);
  return p.ok ? <PlanApp code={code} preview={p.preview} /> : <PlanApp code={code} preview={null} gone={p.reason} />;
}

/** The WhatsApp link card: who invited you, what, when. Nothing private, and nothing at all for a wrong token. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const base = siteUrl();
  const r = await loadCard(code);
  if (r.ok && !isEndedStatus(r.value.status)) {
    const c = r.value;
    const who = c.organiser ?? "A friend";
    const title = `${who} invited you: ${heroTitle(c)}`;
    const description = `${c.inCount} in so far. Say if you’re in. No app needed.`;
    return {
      metadataBase: base, title: { absolute: title }, description,
      openGraph: { type: "website", siteName: "Plansy", title, description, url: `/p/${code}`, locale: "en_KE" },
      twitter: { card: "summary_large_image", title, description },
    };
  }
  if (!r.ok && r.reason === "unsupported") {
    const p = await getPlanPreview(code);
    if (p.ok) {
      const pv = p.preview;
      const title = `${pv.organiserFirstName ?? "A friend"} invited you: ${planTitle(pv.title, pv.occasion)}`;
      const description = `${formatWhen(pv.planDate, pv.proposedWindow)} · ${people(pv.memberCount)}. Say if you're in and vote. No app needed.`;
      return {
        metadataBase: base, title: { absolute: title }, description,
        openGraph: { type: "website", siteName: "Plansy", title, description, url: `/p/${code}`, locale: "en_KE" },
        twitter: { card: "summary_large_image", title, description },
      };
    }
  }
  return { metadataBase: base, title: { absolute: "Plansy" }, description: "A plan on Plansy." };
}
