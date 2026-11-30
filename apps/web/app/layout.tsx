import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Plus_Jakarta_Sans } from "next/font/google";
// Shadows and motion come from @tonightly/tokens; colours, type and components from the kit, which wins where both name a value.
import "@tonightly/tokens/tokens.css";
import "@tonightly/ui-web/styles.css";
import "./globals.css";
import { SITE_URL } from "@/src/consumer/lib/config";

// next/font names its own families; globals.css maps them onto the tokens' --font-display and --font-body.
const display = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["700", "800"],
  variable: "--nf-display",
  display: "swap",
});
const body = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--nf-body",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Tonightly: tonight, sorted", template: "%s · Tonightly" },
  description: "Find what's on in Nairobi tonight, then decide with your crew: suggest, vote, go.",
  applicationName: "Tonightly",
  openGraph: { siteName: "Tonightly", type: "website", locale: "en_KE", images: [{ url: "/cards/site", width: 1200, height: 630, alt: "Tonightly" }] },
  twitter: { card: "summary_large_image", images: ["/cards/site"] },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF7F2" },
    { media: "(prefers-color-scheme: dark)", color: "#1C1A21" },
  ],
};

// Sets the saved theme before the first paint, so a dark-mode choice never flashes light.
const THEME_SCRIPT = `try{var t=localStorage.getItem("tn.theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="tn-root">{children}</body>
    </html>
  );
}
