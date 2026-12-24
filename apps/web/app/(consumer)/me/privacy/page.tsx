import type { Metadata } from "next";
import { partiesOn } from "@tonightly/contracts";
import { PrivacyScreen } from "./_parts/PrivacyScreen";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";

export const metadata: Metadata = { title: "Privacy", robots: { index: false } };

// PARTIES is read on each request, not when the site is built (the delete words name a party only when on).
export const dynamic = "force-dynamic";

export default function PrivacyPage() {
  return <RequireSignIn title="Sign in to manage your privacy" body="Your privacy settings are tied to your account."><PrivacyScreen parties={partiesOn(process.env)} /></RequireSignIn>;
}
