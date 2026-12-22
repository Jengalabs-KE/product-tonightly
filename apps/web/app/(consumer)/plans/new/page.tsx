import type { Metadata } from "next";
import { Suspense } from "react";
import { NewPlan } from "@/src/consumer/plan/NewPlan";
import { NewPlanSignedOut } from "@/src/consumer/plan/NewPlanSignedOut";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";

export const metadata: Metadata = { title: "New plan", robots: { index: false } };

export default function NewPlanPage() {
  return (
    <RequireSignIn signedOut={<NewPlanSignedOut />}>
      <Suspense><NewPlan /></Suspense>
    </RequireSignIn>
  );
}
