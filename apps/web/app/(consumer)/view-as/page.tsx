// Staging "View as" (plan/19 item 1.6): open each demo plan as the organiser, a friend or a guest.
// The gate is here on the server, read per request: anywhere but staging this page is a 404.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadDemoPlans } from "@/src/consumer/viewas/demoPlans.server";
import { ViewAsPanel } from "@/src/consumer/viewas/ViewAsPanel";
import { VIEW_AS_CLOSED, viewAsAllowed, type DemoPlan } from "@/src/consumer/viewas/viewas";

// Never built into a static page: a build without TONIGHTLY_ENV must not bake in either answer.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "View as (staging)", robots: { index: false, follow: false } };

export default async function ViewAsPage() {
  if (!viewAsAllowed(process.env)) notFound();
  let plans: DemoPlan[] = [];
  let loadError: string | null = null;
  try {
    plans = await loadDemoPlans();
  } catch (e) {
    loadError = e instanceof Error && e.message === VIEW_AS_CLOSED ? VIEW_AS_CLOSED : "Could not load the demo plans from the API. Check the API is up and the demo plans script has run.";
  }
  return (
    <div className="c-narrow c-stack-lg">
      <h1 className="c-title">View as</h1>
      <ViewAsPanel plans={plans} loadError={loadError} />
    </div>
  );
}
