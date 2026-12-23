import type { Metadata } from "next";
import { Suspense } from "react";
import { iDecideOn } from "@tonightly/contracts";
import { NewPlan } from "@/src/consumer/plan/NewPlan";
import { NewPlanSignedOut } from "@/src/consumer/plan/NewPlanSignedOut";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";

export const metadata: Metadata = { title: "New plan", robots: { index: false } };

// The "Ask the group" switch (I_DECIDE) is read on each request, not when the site is built.
export const dynamic = "force-dynamic";

export default function NewPlanPage() {
  return (
    <RequireSignIn signedOut={<NewPlanSignedOut />}>
      <Suspense><NewPlan askOn={iDecideOn(process.env)} /></Suspense>
    </RequireSignIn>
  );
}
