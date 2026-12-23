/**
 * Says a line out loud for VoiceOver and TalkBack. Neither reads a live region that has only just
 * appeared, so on a phone the line is announced; on the web the line's own live region speaks.
 */
import { useEffect, useRef } from "react";
import { AccessibilityInfo, Platform } from "react-native";

/** `aria-live` for a line that `useSpoken` also announces, so it is said once. */
export const liveOnWeb = () => (Platform.OS === "web" ? ("polite" as const) : undefined);

/**
 * Announces `line` each time it changes, from the first time `acted` is true (the person has done
 * something). Until then the line was only there when the screen opened, and stays quiet.
 */
export function useSpoken(line: string | null, acted: boolean) {
  const said = useRef<string | null>(null);
  const on = useRef(false);
  useEffect(() => {
    if (acted) on.current = true;
    if (on.current && line && line !== said.current && Platform.OS !== "web") AccessibilityInfo.announceForAccessibility?.(line);
    said.current = line;
  }, [line, acted]);
}
