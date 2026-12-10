import { PlansScreen } from "@/src/features/plan";

/**
 * The Plans tab. The party buttons that sat above the tab bar are gone (FIX-SPEC pdes03); the way into parties
 * moves inside the Plans screen with pdes08. Until then the tab has no party entry.
 */
export default function PlansTab() {
  return <PlansScreen />;
}
