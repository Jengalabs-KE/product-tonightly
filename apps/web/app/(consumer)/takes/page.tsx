// pb7: the Takes feed (v3). The v3 kit styles are scoped under .p2, so they load here inside the plan theme root.
import "@tonightly/ui-web/v2.css";
import "@/src/consumer/plan/plan.css";
import type { Metadata } from "next";
import { PlanTheme } from "@/src/consumer/plan/kit";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";
import { TakesFeed } from "./_components/TakesFeed";

export const metadata: Metadata = { title: "Takes", robots: { index: false } };

export default function TakesPage() {
  return (
    <RequireSignIn title="Sign in to see Takes" body="Takes come from your friends after a night out. Sign in to see theirs and leave your own.">
      <PlanTheme><TakesFeed /></PlanTheme>
    </RequireSignIn>
  );
}
