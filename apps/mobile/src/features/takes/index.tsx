// Stubs from B12 (plan/05: every flow has a stub from day one). B17 owns this folder and
// replaces them with the real screens; the route files in app/ stay as they are.
import { StubScreen } from "@/src/shell/StubScreen";

export function NewTakeScreen() {
  return <StubScreen title="Write a Take" owner="B17" back />;
}

