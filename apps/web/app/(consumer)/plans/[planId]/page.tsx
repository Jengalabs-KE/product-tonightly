import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PlanHome } from "@/src/consumer/plan/PlanHome";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";

export const metadata: Metadata = { title: "Plan", robots: { index: false } };

export default async function PlanPage({ params }: { params: Promise<{ planId: string }> }) {
  const { planId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(planId)) notFound();
  return (
    <RequireSignIn askAge title="Sign in to see this plan" body="Plans are private to the people in them.">
      <Suspense><PlanHome planId={planId} /></Suspense>
    </RequireSignIn>
  );
}
