/** Says a line out loud once, at the moment it becomes true (as features/night/ui/spoken.ts does). On the web its live region speaks. */
import { AccessibilityInfo, Platform } from "react-native";

export { liveOnWeb } from "@/src/features/night/ui/spoken";

/** What the tap on "They said yes" or "They said no" is doing. */
export const SAVING = "Saving what they said…";

export function say(line: string): void {
  if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibility?.(line);
}
