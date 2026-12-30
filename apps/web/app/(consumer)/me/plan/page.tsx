import type { Metadata } from "next";
import { MePlan } from "@/src/consumer/plus/Plus";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";

export const metadata: Metadata = { title: "Plansy plan", robots: { index: false } };

export default function MePlanPage() {
  return (
    <RequireSignIn title="Sign in to see your plan" body="Your plan and today's Tilly asks show once you're signed in. It takes a phone number and a code.">
      <MePlan />
    </RequireSignIn>
  );
}
