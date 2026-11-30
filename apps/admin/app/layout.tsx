import type { Metadata, Viewport } from "next";
import "@tonightly/tokens/tokens.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Tonightly admin", template: "%s · Tonightly admin" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF7F2" },
    { media: "(prefers-color-scheme: dark)", color: "#1C1A21" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-KE">
      <body>{children}</body>
    </html>
  );
}
