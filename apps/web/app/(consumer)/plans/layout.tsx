// The plan routes (/plans and below) draw with the v2 kit (Cobalt). The kit's styles are scoped
// under .p2 and loaded here only, so no page outside /plans changes. The theme follows the page:
// plan.css reads <html data-theme>, which the root layout sets before the first paint.
import "@tonightly/ui-web/v2.css";
import "@/src/consumer/plan/plan.css";
import "@/src/consumer/plan/plan-feel.css";
import { PlanTheme } from "@/src/consumer/plan/kit";

export default function PlansLayout({ children }: { children: React.ReactNode }) {
  return <PlanTheme>{children}</PlanTheme>;
}
