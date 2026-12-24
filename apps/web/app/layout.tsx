import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Plus_Jakarta_Sans } from "next/font/google";
// Shadows and motion come from @tonightly/tokens; colours, type and components from the kit, which wins where both name a value.
import "@tonightly/tokens/tokens.css";
import "@tonightly/ui-web/styles.css";
import "./globals.css";
import { siteOrigin } from "@/src/site-origin";
import { LOW_DATA_SCRIPT } from "@/src/consumer/lib/lowData";
import { PageFade } from "@/src/consumer/lib/PageFade";

// next/font names its own families; globals.css maps them onto the tokens' --font-display and --font-body.
const display = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["700", "800"],
  variable: "--nf-display",
  display: "swap",
  // Not preloaded (T50): a preload puts the file on the first screen's critical path. Text shows in the fallback font, then swaps.
  preload: false,
  adjustFontFallback: false, // globals.css has fallbacks that fit each weight, and Android
});
const body = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--nf-body",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
});

const METADATA: Metadata = {
  title: { default: "Plansy: plans with your people", template: "%s · Plansy" },
  description: "Find what's on in Nairobi tonight, then decide with your crew: suggest, vote, go.",
  applicationName: "Plansy",
  openGraph: { siteName: "Plansy", type: "website", locale: "en_KE", images: [{ url: "/cards/site", width: 1200, height: 630, alt: "Plansy" }] },
  twitter: { card: "summary_large_image", images: ["/cards/site"] },
};

export async function generateMetadata(): Promise<Metadata> {
  return { ...METADATA, metadataBase: new URL(await siteOrigin()) };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F5F6F8" },
    { media: "(prefers-color-scheme: dark)", color: "#17181C" },
  ],
};

// Sets the saved theme before the first paint, so a dark-mode choice never flashes light.
const THEME_SCRIPT = `try{var t=localStorage.getItem("tn.theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-scroll-behavior: links inside a page glide (globals.css), but a new page still opens at its top at once.
    <html lang="en" data-scroll-behavior="smooth" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: LOW_DATA_SCRIPT }} />
      </head>
      <body className="tn-root">{children}<PageFade /></body>
    </html>
  );
}
