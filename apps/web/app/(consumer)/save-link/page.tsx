// Save from a link (prototype v3 `paste-link`, T27). A TikTok or Instagram link becomes a place in Want to go.
// The installed web app can take a share into this page (see app/manifest.ts). Nothing here opens the link.
import type { Metadata } from "next";
import { SaveLink } from "./SaveLink";
import { sharedFrom } from "./model";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Save from a link", robots: { index: false, follow: false } };

export default async function SaveLinkPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <SaveLink initial={sharedFrom(await searchParams)} />;
}
