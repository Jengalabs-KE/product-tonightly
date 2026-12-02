import type { Metadata } from "next";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";
import { DidYouGo } from "../_components/DidYouGo";

export const metadata: Metadata = { title: "Did you go?", robots: { index: false } };

export default function DidYouGoPage() {
  return (
    <RequireSignIn title="Sign in to tell us how it went" body="We ask once after a plan. It takes a phone number and a code.">
      <DidYouGo />
    </RequireSignIn>
  );
}
