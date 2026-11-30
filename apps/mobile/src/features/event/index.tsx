// Stubs from B12 (plan/05: every flow has a stub from day one). B13 owns this folder and
// replaces them with the real screens; the route files in app/ stay as they are.
import { StubScreen } from "@/src/shell/StubScreen";

export function EventScreen() {
  return <StubScreen title="Event" owner="B13" back />;
}

