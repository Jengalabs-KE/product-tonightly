// Me and Me > Privacy (pb6) draw with the v3 kit parts (ListGroup, ListRow, IconTile). Every v2 and v3 rule is
// scoped under .p2, so the kit styles are loaded here and the pages sit inside the plan theme root, as /plans does.
// The theme follows <html data-theme>, which the root layout sets before the first paint.
import "@tonightly/ui-web/v2.css";
import "@/src/consumer/plan/plan.css";
import { PlanTheme } from "@/src/consumer/plan/kit";

export default function MeLayout({ children }: { children: React.ReactNode }) {
  return <PlanTheme>{children}</PlanTheme>;
}
