import type { Metadata } from "next";
import "@tonightly/ui-web/styles.css";
import "./_styles/venue.css";
import { claimsOpen } from "./_lib/server";
import { VenueSessionProvider } from "./_lib/session";
import { venueMockOn } from "./_mock/gate";

/**
 * The light venue page (K0, screens V1 to V8). Private tools for a venue's team, so search engines
 * are asked not to index them. Fonts come from the root layout.
 */
export const metadata: Metadata = {
  title: { default: "Plansy for venues", template: "%s · Plansy for venues" },
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

// Asked on every visit, never at build time: the API's WhatsApp setting decides what these pages show.
export const dynamic = "force-dynamic";

export default async function VenueLayout({ children }: { children: React.ReactNode }) {
  return <VenueSessionProvider mockOn={venueMockOn()} claimsOpen={await claimsOpen()}>{children}</VenueSessionProvider>;
}
