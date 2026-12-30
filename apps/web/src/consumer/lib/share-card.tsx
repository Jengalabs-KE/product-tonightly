// Share cards (Open Graph images) for place and event pages and the site: the one Plansy card layout
// (see app/(guest)/_og/card.tsx), what WhatsApp and other apps show when a link is shared.
import { renderCard, siteCard } from "@/app/(guest)/_og/card";

export const SHARE_SIZE = { width: 1200, height: 630 };

/** over: one short line above the title (the area for a place). photo only when the page has one. */
export function shareCard({ over, title, line, photo, noFooter }: { over?: string; title: string; line?: string; photo?: string | null; noFooter?: boolean }) {
  // A place or event is named by its title, so it gets three lines and smaller letters before it is cut.
  return renderCard({ overline: over, title, line, photo, noFooter, longTitle: true });
}

/** The site line, for the home card and for any page that cannot be read. */
export function siteShareCard() {
  return siteCard();
}
