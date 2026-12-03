import type { Metadata } from "next";
import { InvitePage } from "../../_components/SeenPages";

// An invite link is personal: never indexed, never in a referrer.
export const metadata: Metadata = { title: "Invite", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <InvitePage token={token} />;
}
