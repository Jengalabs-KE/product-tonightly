import type { Metadata } from "next";
import { PruneKeptPlans } from "@/src/consumer/kept/pruneKept";
import { NoAccountPlans } from "@/src/consumer/plan/KeptPlans";
import { PlansList } from "@/src/consumer/plan/PlansList";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";

export const metadata: Metadata = { title: "Plans", robots: { index: false } };

export default function PlansPage() {
  return <RequireSignIn askAge signedOut={<><PruneKeptPlans /><NoAccountPlans /></>}><PlansList /></RequireSignIn>;
}
