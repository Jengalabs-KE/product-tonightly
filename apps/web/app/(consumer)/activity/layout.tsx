// Activity draws with the v3 kit parts (ListGroup, ListRow, IconTile), as Plans and Me do.
import "@tonightly/ui-web/v2.css";
import "@/src/consumer/plan/plan.css";
import { PlanTheme } from "@/src/consumer/plan/kit";

export default function ActivityLayout({ children }: { children: React.ReactNode }) {
  return <PlanTheme>{children}</PlanTheme>;
}
