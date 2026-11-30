import type { Metadata } from "next";
import { Suspense } from "react";
import { NewPlan } from "@/src/consumer/plan/NewPlan";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";

export const metadata: Metadata = { title: "New plan", robots: { index: false } };

export default function NewPlanPage() {
  return (
    <RequireSignIn title="Sign in to start a plan" body="Your crew joins by a link, no app needed. You just need a phone number to start one.">
      <Suspense><NewPlan /></Suspense>
    </RequireSignIn>
  );
}
