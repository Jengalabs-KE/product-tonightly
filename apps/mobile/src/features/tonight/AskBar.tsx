import { SearchField } from "@tonightly/ui-native/v2";
import { useRouter } from "expo-router";

/** What the Tilly bar says before you type (UI plan 2.1). */
export const ASK_PLACEHOLDER = "Ask Tilly: rooftop for 6 on Friday…";

/**
 * The Tilly bar at the top of Today: the v2 kit's search field. A tap opens Ask; the mic opens Ask
 * with the voice sheet. The kit names the mic "Ask by voice" for screen readers.
 */
export function AskBar() {
  const router = useRouter();
  return <SearchField placeholder={ASK_PLACEHOLDER} onPress={() => router.push("/ask")} onMic={() => router.push("/ask?voice=1" as never)} />;
}
