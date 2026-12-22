import type { Metadata } from "next";
import { Suspense } from "react";
import { iDecideOn } from "@tonightly/contracts";
import { NewPlan } from "@/src/consumer/plan/NewPlan";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";

export const metadata: Metadata = { title: "New plan", robots: { index: false } };

// The "Ask the group" switch (I_DECIDE) is read on each request, not when the site is built.
export const dynamic = "force-dynamic";

export default function NewPlanPage() {
  return (
    <RequireSignIn title="Sign in to start a plan" body="Your crew joins by a link, no app needed. You just need a phone number to start one.">
      <Suspense><NewPlan askOn={iDecideOn(process.env)} /></Suspense>
    </RequireSignIn>
  );
}
