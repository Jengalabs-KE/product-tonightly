import type { Metadata } from "next";
import { Privacy } from "@/src/consumer/me/Privacy";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";

export const metadata: Metadata = { title: "Privacy", robots: { index: false } };

export default function PrivacyPage() {
  return <RequireSignIn title="Sign in to manage your privacy" body="Your privacy settings are tied to your account."><Privacy /></RequireSignIn>;
}
