import type { Metadata } from "next";
import "@tonightly/ui-web/styles.css";
import "./_styles/guest.css";
import "./_styles/guest-v2.css";

/**
 * Guest pages: the Plan and party links people open from WhatsApp, with nothing to install.
 * Private by nature, so search engines are asked not to index them.
 *
 * Fonts: the root layout loads Bricolage Grotesque and Plus Jakarta Sans with next/font under
 * their real family names, which are the names the kit's tokens use. Nothing to load here.
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function GuestLayout({ children }: { children: React.ReactNode }) {
  return children;
}
