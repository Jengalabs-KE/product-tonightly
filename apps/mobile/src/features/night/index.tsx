// Stubs from B12 (plan/05: every flow has a stub from day one). B16 owns this folder and
// replaces them with the real screens; the route files in app/ stay as they are.
import { StubScreen } from "@/src/shell/StubScreen";

export function PlanDirectionsScreen() {
  return <StubScreen title="Directions" owner="B16" back />;
}

export function SquareUpScreen() {
  return <StubScreen title="Square up" owner="B16" back />;
}

export function HomeSafeScreen() {
  return <StubScreen title="Home safe?" owner="B16" back />;
}

