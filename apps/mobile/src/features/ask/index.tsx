// Stubs from B12 (plan/05: every flow has a stub from day one). B15 owns this folder and
// replaces them with the real screens; the route files in app/ stay as they are.
import { StubScreen } from "@/src/shell/StubScreen";

export function AskScreen() {
  return <StubScreen title="Ask Tilly" owner="B15" back />;
}

