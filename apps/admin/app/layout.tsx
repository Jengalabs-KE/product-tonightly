import type { Metadata, Viewport } from "next";
import { themes } from "@tonightly/tokens/v2";
import "@tonightly/ui-web/v2.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Plansy admin", template: "%s · Plansy admin" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: themes.light.bg },
    { media: "(prefers-color-scheme: dark)", color: themes.dark.bg },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-KE">
      {/* p2 p2-system: the brand v2 tokens, following the OS light or dark setting. */}
      <body className="p2 p2-system">{children}</body>
    </html>
  );
}
