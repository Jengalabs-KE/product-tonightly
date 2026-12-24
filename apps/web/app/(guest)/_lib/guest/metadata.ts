import type { Metadata } from "next";
import { shareText } from "../../_og/i-decide-text";
import { inviteTitle } from "../../_og/text";
import { formatWhen, people, planTitle } from "../format";
import { getPlanPreview, siteUrl } from "../server";
import { isEndedStatus } from "./contract";
import { heroTitle } from "./present";
import { loadCard } from "./session";

/** A phone browser makes links of numbers, dates and addresses it finds in text. What a guest types stays plain text. */
const PLAIN_TEXT = { telephone: false, date: false, address: false, email: false, url: false } as const;

/** The WhatsApp link card: "A friend invited you", what, when. No first name, nothing private, and nothing at all for a wrong token. */
export async function guestPlanMetadata(code: string, path: string): Promise<Metadata> {
  const base = await siteUrl();
  const r = await loadCard(code);
  if (r.ok && r.value.iDecide && r.value.status !== "expired") {
    // plan/25: the question itself. The organiser's name is on the picture only, and only if they agreed.
    const { title, description } = shareText(r.value.iDecide);
    return {
      metadataBase: base, title: { absolute: title }, description, formatDetection: PLAIN_TEXT,
      openGraph: { type: "website", siteName: "Plansy", title, description, url: path, locale: "en_KE" },
      twitter: { card: "summary_large_image", title, description },
    };
  }
  if (r.ok && !isEndedStatus(r.value.status)) {
    const c = r.value;
    const title = inviteTitle(heroTitle(c));
    const description = `${c.inCount} in so far. Say if you’re in. No app needed.`;
    return {
      metadataBase: base, title: { absolute: title }, description,
      openGraph: { type: "website", siteName: "Plansy", title, description, url: path, locale: "en_KE" },
      twitter: { card: "summary_large_image", title, description },
    };
  }
  if (!r.ok && r.reason === "unsupported") {
    const p = await getPlanPreview(code);
    if (p.ok) {
      const pv = p.preview;
      const title = inviteTitle(planTitle(pv.title, pv.occasion));
      const description = `${formatWhen(pv.planDate, pv.proposedWindow)} · ${people(pv.memberCount)}. Say if you're in and vote. No app needed.`;
      return {
        metadataBase: base, title: { absolute: title }, description,
        openGraph: { type: "website", siteName: "Plansy", title, description, url: path, locale: "en_KE" },
        twitter: { card: "summary_large_image", title, description },
      };
    }
  }
  const off = r.ok && r.value.status === "cancelled";
  return { metadataBase: base, title: { absolute: "Plansy" }, description: off ? "This plan was called off." : "A plan on Plansy." };
}
